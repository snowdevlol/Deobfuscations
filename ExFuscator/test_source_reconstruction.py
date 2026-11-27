"""Static-only decoded instruction reconstruction regressions; never execute Lua."""
import json
import os
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from dataclasses import replace

from cleanup import _checked_parse, validate_control_flow
from decompiler import main, reconstruct
from source_reconstruction import Branch, Call, Local, _join, reconstruct_program
from vm_constants import PoolRef
from vm_instructions import OP_NAMES, DecodedPrototype, Instruction, decode


def I(pc, op, a=0, b=0, c=0, s=0, k=0, target=None):
    return Instruction(pc, op, op + 1, a, b, c, s, k, target)


def P(code, constants=(), flat=(), params=0, children=(), upvalues=(), regbase=0):
    return DecodedPrototype((params, 1, regbase, 0, 32, len(constants), len(upvalues), len(code), len(flat)),
                            upvalues, constants, children, tuple(code), tuple(flat))


def program(code, constants=(), pool=(), flat=(), **kwargs):
    return SimpleNamespace(prototypes=(P(code, constants, flat, **kwargs),), pool=tuple(pool), decoy_writes=())


def multi_program(prototypes, pool=()):
    return SimpleNamespace(prototypes=tuple(prototypes), pool=tuple(pool), decoy_writes=())


def branch_program():
    # Explicitly model a side-effectful environment lookup and call before
    # branching on its first result. Neither unknown call is evaluated here.
    return program([I(1, 5, a=1, k=1), I(2, 0, a=2, b=1),
                    I(3, 6, a=3, k=2), I(4, 0, a=4, b=2),
                    I(5, 93, a=3, b=2), I(6, 43, a=3, k=3, target=11),
                    I(7, 6, a=3, k=2), I(8, 5, a=4, k=5), I(9, 93, a=3, b=1),
                    I(10, 33, target=14), I(11, 6, a=3, k=2), I(12, 5, a=4, k=4),
                    I(13, 93, a=3, b=1), I(14, 6, a=3, k=2),
                    I(15, 0, a=4, b=2), I(16, 93, a=3, b=1), I(17, 96),
                    I(18, 171), I(19, 96)],
                   constants=tuple(PoolRef(i) for i in range(1, 6)),
                   pool=(b'hi', b'print', b'helo', b'hello did u got the branchss', b'hhmmhmhm'))


class SourceReconstructionTests(unittest.TestCase):
    def test_decoded_branch_and_call_effect_order(self):
        expected = '''return function(environment)
    local text_value = "hi"
    local call_result = environment.print(text_value)
    if call_result ~= "helo" then
        local environment_value_13 = environment.print
        environment_value_13("hello did u got the branchss")
        local environment_value_16 = environment.print
        environment_value_16(text_value)
        return
    else
        local environment_value_9 = environment.print
        environment_value_9("hhmmhmhm")
        local environment_value_16 = environment.print
        environment_value_16(text_value)
        return
    end
end
'''
        for target in ('lua51', 'lua52', 'lua53', 'lua54', 'luau'):
            with self.subTest(target=target):
                output, report = reconstruct_program(branch_program(), target)
                self.assertEqual(output, expected)
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertIn(18, report['excluded_instructions'])
                unknown = report['decoded_cfg']['unresolved_instructions']
                self.assertTrue(any(x['instruction'] == 18 and x['classification'] == 'UNREACHABLE' for x in unknown))
                self.assertNotIn('r1', output)
                self.assertNotIn('prototype_', output)
                self.assertNotIn('UNRESOLVED', output)
                self.assertNotIn('goto', output)
                validate_control_flow(_checked_parse(output), target)

    def test_reachable_unknown_and_open_control_never_silently_disappear(self):
        for code in ([I(1, 171), I(2, 96)], [I(1, 111, s=1), I(2, 96)],
                     [I(1, 33, target=1)], [I(1, 97, a=0)]):
            with self.subTest(code=code):
                out, report = reconstruct_program(program(code))
                self.assertIsNone(out)
                self.assertEqual(report['status'], 'unavailable')
                self.assertIsNotNone(report['failure'])

    def test_hypothesis_preview_remains_guarded_and_strict_reconstruction_fails(self):
        code = [I(1, 4, a=1, s=5), I(2, 164, a=2, b=3, c=2), I(3, 0, a=3, b=2),
                I(4, 4, a=4, s=8), I(5, 194)]
        p = program(code)
        observation = {'conditional_candidate':'same-register copy', 'register':2, 'guard_left':1, 'guard_right':2}
        p.guarded_handler_evidence = {'nop_checks':[{'prototype':0, 'instruction':2, 'opid':165,
                                                     'conditional_copy_observation':observation}]}
        out, strict = reconstruct_program(p, 'lua52', cfg={})
        self.assertIsNone(out); self.assertEqual(strict['failure']['instruction'], 2)
        out, trial = reconstruct_program(p, 'lua52', cfg={}, hypothesis_pc=2)
        self.assertIsNone(out); self.assertEqual(trial['status'], 'unavailable')
        self.assertEqual(trial['failure']['instruction'], 5)
        prefix = trial['partial_prefix']['source']
        self.assertIn('HYPOTHESIS ONLY: pc 2 opcode 164', prefix)
        self.assertIn('r2 assumed initially nil', prefix)
        self.assertIn('error("UNRESOLVED: incomplete source prefix; do not execute")', prefix)
        self.assertTrue(trial['handler_hypotheses'][0]['assumed_initial_nil'])
        p.guarded_handler_evidence['nop_checks'][0]['conditional_copy_observation']['guard_right'] = 1
        out, rejected = reconstruct_program(p, 'lua52', cfg={}, hypothesis_pc=2)
        self.assertIsNone(out); self.assertEqual(rejected['failure']['instruction'], 2)
        self.assertNotIn('handler_hypotheses', rejected)
        self.assertNotIn('HYPOTHESIS ONLY:', rejected.get('partial_prefix', {}).get('source', ''))

    def test_hypothesis_reaching_return_is_never_promoted_to_source(self):
        p = program([I(1, 4, a=1, s=5), I(2, 164, a=1, b=1, c=1), I(3, 97, a=1)])
        p.guarded_handler_evidence = {'nop_checks':[{'prototype':0, 'instruction':2, 'opid':165,
            'conditional_copy_observation':{'conditional_candidate':'same-register copy', 'register':1,
                                             'guard_left':1, 'guard_right':2}}]}
        output, result = reconstruct_program(p, 'lua52', cfg={}, hypothesis_pc=2)
        self.assertIsNone(output); self.assertEqual(result['status'], 'unavailable')
        self.assertIn('HYPOTHESIS ONLY', result['partial_prefix']['source'])
        self.assertIn('not recovered', result['failure']['reason'])

    def test_fused_table_access_keeps_both_lookups_in_vm_order(self):
        # GETTK reads table[constant][register]; GETTRK reads
        # table[register][constant]. The intermediate read stays visible because
        # either step may run a metamethod or throw, and the two steps are not
        # reordered.
        for op, first, second in ((98, '"inner"', '"key"'), (99, '"key"', '"inner"')):
            with self.subTest(op=OP_NAMES[op]):
                code = [I(1, 14, a=1), I(2, 5, a=3, k=3), I(3, op, a=2, b=1, c=3, k=2), I(4, 97, a=2)]
                out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 4)),
                                                          (b'name', b'inner', b'key')))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertEqual(out, 'return function(environment)\n'
                                      '    local table_1 = {}\n'
                                      '    local field_3_first = (table_1)[%s]\n'
                                      '    local field_3_second = (field_3_first)[%s]\n'
                                      '    return field_3_second\nend\n' % (first, second))
                validate_control_flow(_checked_parse(out), 'luau')

    def test_fused_constant_table_write_keeps_write_in_order(self):
        code = [I(1, 14, a=1), I(2, 5, a=2, k=1), I(3, 100, b=1, c=2, k=2), I(4, 96)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'x', b'key')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out, 'return function(environment)\n'
                              '    local table_1 = {}\n'
                              '    ;(table_1)["x"] = "key"\nend\n')
        validate_control_flow(_checked_parse(out), 'luau')

    def test_literal_table_allocation_keeps_single_identity(self):
        # The table exists before its elements are copied, so the returned value
        # is the allocation local rather than a re-created table literal.
        code = [I(1, 5, a=2, k=1), I(2, 5, a=3, k=2), I(3, 101, a=1, b=2), I(4, 97, a=1)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'a', b'b')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out, 'return function(environment)\n'
                              '    local table_3 = {"a", "b"}\n'
                              '    return table_3\nend\n')
        self.assertNotIn('UNRESOLVED', out)

    def test_paired_writes_keep_sequential_order(self):
        # LOAD2K/ MOVE2 write two registers in a fixed order. With a == b + 1 the
        # second write would be clobbered by a parallel assignment, so both
        # instructions must produce two dependent writes.
        for op in (102, 103):
            with self.subTest(op=OP_NAMES[op]):
                code = ([I(1, 102, a=2, b=2, k=1), I(2, 97, a=2)] if op == 102 else
                        [I(1, 5, a=1, k=1), I(2, 5, a=2, k=2), I(3, 103, a=3, b=1), I(4, 97, a=3)])
                out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'p', b'q')))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertNotIn('UNRESOLVED', out)
                validate_control_flow(_checked_parse(out), 'luau')

    def test_fixed_arity_call_keeps_lookup_and_argument_order(self):
        # CALL with fixed argument and result counts needs no dynamic top. The
        # target lookup must run exactly once, before the call, and arguments
        # must stay in register order.
        code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 4, a=3, s=7),
                I(4, 0, a=4, b=2), I(5, 50, a=1, b=4, c=1), I(6, 50, a=1, b=1, c=1), I(7, 96)]
        out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 4)),
                                                  (b'print', b'hi', b'done')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out.count('environment.print'), 1)
        lines = [line.strip() for line in out.splitlines() if 'environment_value' in line]
        self.assertTrue(lines[0].startswith('local environment_value_5 = environment.print'), out)
        self.assertEqual(lines[1], 'environment_value_5("hi", 7, text_value)')
        self.assertLess(out.index('environment_value_5("hi"'), out.index('environment_value_5()'))
        validate_control_flow(_checked_parse(out), 'lua51')

    def test_call_with_packed_arguments_or_results_is_refused(self):
        # b == 0 takes arguments from the dynamic top and c != 1 takes results
        # from it too, so neither can be written with fixed registers.
        for b, c in ((0, 1), (2, 0), (2, 2), (2, 3)):
            with self.subTest(b=b, c=c):
                code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 50, a=1, b=b, c=c), I(4, 96)]
                out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)),
                                                          (b'print', b'hi')))
                self.assertIsNone(out)
                self.assertEqual(report['failure']['reason'], 'unsupported reachable operation 50')

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_fixed_arity_call_agrees_with_the_lifter_model_at_runtime(self):
        # The same synthetic program is rendered by the reference lifter and run
        # under a fixed script. The call the lifter makes must match the call the
        # source path renders: same callee, same arguments, same order.
        import re
        import subprocess
        from decompile import lift
        code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 4, a=3, s=7),
                I(4, 0, a=4, b=2), I(5, 50, a=1, b=4, c=1), I(6, 96)]
        constants, pool = (PoolRef(1), PoolRef(2)), (b'print', b'hi')
        out, report = reconstruct_program(program(code, constants, pool))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        emitted = [line.strip() for line in out.splitlines()
                   if line.strip().startswith('environment_value_5(')][-1]
        literals = dict(re.findall(r'local (\w+) = ("[^"]*")', out))
        args = [literals.get(a.strip(), a.strip())
                for a in emitted[emitted.index('(') + 1:emitted.rindex(')')].split(', ')]
        lifted, _ = lift(SimpleNamespace(prototypes=program(code, constants, pool).prototypes, pool=pool))
        self.assertIn('r1(r2, r3, r4)', lifted)
        driver = """
local seen = {}
local EXF_ENV = setmetatable({}, {__index = function(_, key) seen[#seen + 1] = key
  return function(...) local n = select('#', ...)
    local args = {} for i = 1, n do args[i] = tostring((select(i, ...))) end
    seen[#seen + 1] = n .. ':' .. table.concat(args, ',') end end})
%ENTRY%
local entry = prototype_0
entry()
io.write(table.concat(seen, '|'))
"""
        patched = lifted.replace(
            'error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
        patched = patched.replace('local UNRESOLVED_ENV = nil', 'local UNRESOLVED_ENV = EXF_ENV')
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'call.lua'
            file.write_text(driver.replace('%ENTRY%', patched), encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)],
                                 capture_output=True, text=True, timeout=5)
        self.assertEqual(run.returncode, 0, run.stderr)
        callee, executed = run.stdout.strip().split('|')
        count, executed_args = executed.split(':', 1)
        self.assertEqual(callee, 'print')
        self.assertEqual(int(count), len(args))
        self.assertEqual(executed_args.split(','), [a.strip('"') for a in args])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_setlist_agrees_with_the_lifter_model_at_runtime(self):
        # The count is not taken on faith: the trusted lifter's own SETLIST
        # lowering is executed under a fixed synthetic script and its writes are
        # compared with the source-reconstruction output for the same operands.
        import subprocess
        from decompile import lift
        constants = tuple(PoolRef(i) for i in range(1, 4))
        pool = (b'a', b'b', b'c')
        for b, c in ((3, 1), (3, 2), (2, 1)):
            with self.subTest(b=b, c=c):
                # RET1 returns the table so the script can inspect where the
                # SETLIST writes actually landed in the trusted model.
                code = [I(1, 14, a=1), I(2, 5, a=2, k=1), I(3, 5, a=3, k=2),
                        I(4, 15, a=1, b=b, c=c), I(5, 97, a=1)]
                out, report = reconstruct_program(program(code, constants, pool))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                keys = [int(line.split(']')[0].rsplit('[', 1)[1]) for line in out.splitlines() if '] =' in line]
                lifted, _ = lift(SimpleNamespace(prototypes=program(code, constants, pool).prototypes, pool=pool))
                # The lifter names the root prototype_0 and returns register 1;
                # with a table in A the script gets the same table back.
                script = lifted.replace(
                    'error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1) + '''
local t = prototype_0()
local seen = {}
for k = 1, 60 do if t[k] ~= nil then seen[#seen + 1] = k end end
io.write(table.concat(seen, ","))
'''
                with tempfile.TemporaryDirectory() as directory:
                    file = Path(directory) / 'setlist.lua'
                    file.write_text(script, encoding='utf8')
                    run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, text=True, timeout=5)
                self.assertEqual(run.returncode, 0, run.stderr)
                self.assertEqual([int(k) for k in run.stdout.strip().split(',')], keys)

    def test_setlist_writes_b_minus_one_elements_in_order(self):
        # The count is b-1 registers after A, not b, and each write is separate
        # so a __newindex metamethod can observe or reject it. A trusted
        # synthetic run of the lifter model confirms b=3 writes one element.
        def code_for(b, c):
            code, pc = [I(1, 14, a=1)], 2
            for i in range(b - 1):
                code.append(I(pc, 5, a=2 + i, k=1 + i)); pc += 1
            return code + [I(pc, 15, a=1, b=b, c=c), I(pc + 1, 96)]
        constants = tuple(PoolRef(i) for i in range(1, 5))
        for (b, c), expected in (((2, 1), ['1']), ((3, 1), ['1', '2']),
                                 ((3, 2), ['25', '26']), ((4, 2), ['25', '26', '27'])):
            with self.subTest(b=b, c=c):
                out, report = reconstruct_program(program(code_for(b, c), constants, (b'a', b'b', b'c', b'd')))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                writes = [line.strip() for line in out.splitlines() if '] =' in line]
                self.assertEqual(len(writes), len(expected))
                for line, key in zip(writes, expected):
                    self.assertIn('(table_1)[' + key + '] =', line)
                validate_control_flow(_checked_parse(out), 'luau')
        # b == 0 would take the count from the dynamic top, and b == 1 writes
        # nothing; both are refused rather than guessed.
        for b in (0, 1):
            with self.subTest(b=b):
                code = [I(1, 14, a=1), I(2, 5, a=2, k=1), I(3, 15, a=1, b=b, c=1), I(4, 96)]
                out, report = reconstruct_program(program(code, constants, (b'a', b'b', b'c', b'd')))
                self.assertIsNone(out)
                self.assertEqual(report['failure']['instruction'], 3)
                self.assertIn('SETLIST range', report['failure']['reason'])

    def test_self_keeps_receiver_write_before_method_lookup(self):
        # SELF stores the receiver in A+1 first, then looks the method up in A.
        # Reading the base again makes that order hold even when A+1 equals B.
        code = [I(1, 14, a=2), I(2, 16, a=1, b=2, k=1), I(3, 97, a=2)]
        out, report = reconstruct_program(program(code, (PoolRef(1),), (b'x',)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out, 'return function(environment)\n'
                              '    local table_1 = {}\n'
                              '    local method_2 = (table_1)["x"]\n'
                              '    return table_1\nend\n')

    @staticmethod
    def _numeric_for_program(start, limit, step):
        # 1..3 load start/limit/step, 4 FORPREP, body records the counter,
        # 8 FORLOOP, 9 RET0. PCs are contiguous so the CFG accepts the block.
        code = [I(1, 4, a=1, s=start), I(2, 4, a=2, s=limit), I(3, 4, a=3, s=step),
                I(4, 60, a=1, target=8), I(5, 0, a=7, b=4), I(6, 6, a=6, k=1),
                I(7, 50, a=6, b=2, c=1), I(8, 61, a=1, target=9), I(9, 96)]
        return program(code, (PoolRef(1),), (b'record',))

    def test_numeric_for_emits_a_loop_with_the_step_bound_once(self):
        out, report = reconstruct_program(self._numeric_for_program(1, 10, 2))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        lines = [line.strip() for line in out.splitlines() if line.strip()]
        self.assertIn('local step_4 = 2', lines)
        self.assertIn('for counter_4 = 1, 10, step_4 do', lines)
        # The start and limit are read before the loop starts; the step is read
        # once into a local because the VM evaluates it once, before the header.
        self.assertEqual(sum(1 for line in lines if line.startswith('for ')), 1)
        self.assertEqual(out.count('= 2'), 1)
        validate_control_flow(_checked_parse(out), 'lua51')

    def test_numeric_for_refuses_single_entry_violations(self):
        # A second edge into the body, an empty body, an exit that is not the
        # next instruction, and a missing FORLOOP are all refused rather than
        # rendered as a loop that would not match the decoded control flow.
        cases = {
            'numeric for has no matching FORLOOP': [
                I(1, 4, a=1, s=1), I(2, 4, a=2, s=10), I(3, 4, a=3, s=2),
                I(4, 60, a=1, target=7), I(5, 0, a=4, b=4), I(6, 0, a=5, b=4),
                I(7, 0, a=6, b=4), I(8, 96)],
            'numeric for body is empty': [
                I(1, 4, a=1, s=1), I(2, 4, a=2, s=10), I(3, 4, a=3, s=2),
                I(4, 60, a=1, target=5), I(5, 61, a=1, target=6), I(6, 96)],
        }
        for reason, code in cases.items():
            with self.subTest(reason=reason):
                out, report = reconstruct_program(program(code))
                self.assertIsNone(out)
                self.assertEqual(report['failure']['reason'], reason)

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_numeric_for_agrees_with_the_lifter_lowering_at_runtime(self):
        # decompile.py documents FORPREP as a pre-decrement plus a zero-step
        # error, and FORLOOP as an increment followed by a direction-dependent
        # comparison. Those two rules are transcribed literally below and run
        # next to the reconstructed source for the same operands, including a
        # step of the wrong sign and a single-iteration loop.
        import subprocess
        template = """
local seen = {}
local ENV = setmetatable({}, {__index = function(_, k)
  return function(v) seen[#seen + 1] = tostring(v) end end})
local record = ENV.record
%s
io.write(table.concat(seen, ","))
"""
        reference = """
local a = {[1] = %d, [2] = %d, [3] = %d}
if a[3] == 0 then error("for step is zero") end
a[1] = a[1] - a[3]
while true do
  local step = a[3]; a[1] = a[1] + step
  local go = false
  if step > 0 then if a[1] <= a[2] then a[4] = a[1]; go = true end
  elseif step < 0 then if a[1] >= a[2] then a[4] = a[1]; go = true end end
  if not go then break end
  record(a[4])
end
"""
        for start, limit, step in ((1, 5, 2), (5, 1, -2), (1, 1, 1), (5, 1, 2), (1, 5, -1), (-3, 3, 2)):
            with self.subTest(start=start, limit=limit, step=step):
                out, report = reconstruct_program(self._numeric_for_program(start, limit, step))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                with tempfile.TemporaryDirectory() as directory:
                    emitted = Path(directory) / 'emitted.lua'
                    emitted.write_text(out, encoding='utf8')
                    script = Path(directory) / 'for.lua'
                    script.write_text(template % (
                        'local fn = assert(loadfile(%r))()\nfn(ENV)' % str(emitted)), encoding='utf8')
                    mine = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(script)],
                                          capture_output=True, text=True, timeout=20)
                    script.write_text(template % (reference % (start, limit, step)), encoding='utf8')
                    expected = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(script)],
                                              capture_output=True, text=True, timeout=20)
                self.assertEqual(mine.returncode, 0, mine.stderr)
                self.assertEqual(expected.returncode, 0, expected.stderr)
                self.assertEqual(mine.stdout, expected.stdout)

    def test_constant_return_and_constant_key_writes(self):
        self.assertEqual(reconstruct_program(program([I(1, 66, k=1)], (PoolRef(1),), (b'x',)))[0],
                         'return function(environment)\n    return "x"\nend\n')
        # KRET returns a field of a table, not a constant: R(b)[K(k)]. The base
        # read stays its own statement so a metamethod or error keeps its order.
        code = [I(1, 14, a=1), I(2, 71, b=1, k=1)]
        out, report = reconstruct_program(program(code, (PoolRef(1),), (b'x',)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out, 'return function(environment)\n'
                              '    local table_1 = {}\n'
                              '    return (table_1)["x"]\nend\n')
        out, report = reconstruct_program(program([I(1, 71, b=9, k=1)], (PoolRef(1),), (b'x',)))
        self.assertIsNone(out)
        self.assertEqual(report['failure']['reason'], 'read of an unknown register value')
        for op in (75, 78):
            with self.subTest(op=OP_NAMES[op]):
                code = ([I(1, 14, a=1), I(2, op, a=1, b=2, k=1), I(3, 96)] if op == 75 else
                        [I(1, 14, a=1), I(2, 5, a=2, k=2), I(3, op, a=1, b=2, k=1), I(4, 96)])
                out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'x', b'y')))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertIn(';(table_1)["x"] = "y"', out)
                validate_control_flow(_checked_parse(out), 'luau')

    def test_paired_move_reads_the_second_source_after_the_first_write(self):
        # MOVE2 (103) writes A then reads B+1 and writes A+1. When A == B+1 the
        # second source is the value just stored, not its previous content.
        code = [I(1, 5, a=1, k=1), I(2, 5, a=2, k=2), I(3, 103, a=2, b=1), I(4, 97, a=2)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'p', b'q')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out, 'return function(environment)\n    return "p"\nend\n')

    def test_fused_table_lookup_without_constant_key_is_rejected(self):
        # A GETTK/GETTRK key must come from the constant pool. A non-constant
        # key operand is rejected instead of substituted with a register read.
        code = [I(1, 14, a=1), I(2, 98, a=2, b=1, c=3, k=0), I(3, 97, a=2)]
        out, report = reconstruct_program(program(code))
        self.assertIsNone(out)
        self.assertEqual(report['status'], 'unavailable')
        self.assertEqual(report['failure']['instruction'], 2)

    def test_self_move_does_not_invent_text_local(self):
        code = [I(1, 5, a=1, k=1), I(2, 0, a=1, b=1), I(3, 97, a=1)]
        out, report = reconstruct_program(program(code, (PoolRef(1),), (b'hello',)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out, 'return function(environment)\n    return "hello"\nend\n')

    def test_copy_materializes_environment_lookup_once_and_keeps_aliases(self):
        code = [I(1, 6, a=2, k=1), I(2, 0, a=3, b=2), I(3, 5, a=4, k=2),
                I(4, 93, a=3, b=1), I(5, 0, a=3, b=2), I(6, 5, a=4, k=3),
                I(7, 93, a=3, b=1), I(8, 96)]
        out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 4)),
                                                  (b'print', b'first', b'second')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertEqual(out.count('environment.print'), 1)
        self.assertEqual(out.count('environment_value_2('), 2)
        self.assertIn('environment_value_2("first")', out)
        self.assertIn('environment_value_2("second")', out)
        # Self-copy still forces the original lookup, even if overwritten later.
        self_copy = [I(1, 6, a=2, k=1), I(2, 0, a=2, b=2), I(3, 4, a=2, s=1), I(4, 97, a=2)]
        out, report = reconstruct_program(program(self_copy, (PoolRef(1),), (b'print',)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local environment_value_2 = environment.print', out)
        self.assertIn('return 1', out)

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_synthetic_global_copy_preserves_single_lookup_and_alias_identity(self):
        import subprocess
        code = [I(1, 6, a=2, k=1), I(2, 0, a=3, b=2), I(3, 5, a=4, k=2),
                I(4, 93, a=3, b=1), I(5, 0, a=3, b=2), I(6, 5, a=4, k=3),
                I(7, 93, a=3, b=1), I(8, 96)]
        out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 4)),
                                                  (b'print', b'first', b'second')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        script = '''local f=(function() %s end)()
local events,lookups={},0
local env=setmetatable({}, {__index=function(_,key)
  lookups=lookups+1; events[#events+1]='get:'..key
  return function(x) events[#events+1]='call:'..x end
end})
f(env)
assert(lookups==1 and table.concat(events, ',')=='get:print,call:first,call:second')
''' % out
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_constant_arithmetic_is_emitted_and_missing_constants_fail_closed(self):
        for op, symbol in ((24, '+'), (25, '-'), (26, '*'), (27, '/'), (28, '%'), (29, '^')):
            with self.subTest(op=op):
                code = [I(1, 4, a=1, s=8), I(2, op, a=2, b=1, k=1), I(3, 97, a=2)]
                out, report = reconstruct_program(program(code, constants=(2,)))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertIn(symbol, out)
                validate_control_flow(_checked_parse(out), 'lua51')
                bad, report = reconstruct_program(program(code, constants=()))
                self.assertIsNone(bad)
                self.assertIn('constant index', report['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_constant_arithmetic_keeps_metamethod_effect_when_overwritten(self):
        import subprocess
        for op, name in ((24, 'add'), (25, 'sub'), (26, 'mul'), (27, 'div'), (28, 'mod'), (29, 'pow')):
            code = [I(1, 6, a=1, k=1), I(2, 4, a=2, s=0), I(3, 93, a=1, b=2),
                    I(4, op, a=2, b=1, k=2), I(5, 4, a=2, s=7), I(6, 97, a=2)]
            out, report = reconstruct_program(program(code, (PoolRef(1), 2), (b'make',)))
            self.assertEqual(report['status'], 'partial_model_reconstructed', report)
            script = """local f=(function() %s end)()
local n=0
local obj=setmetatable({}, {__%s=function(a,b) n=n+1; assert(b==2); return 9 end})
assert(f({make=function() return obj end})==7 and n==1)
""" % (out, name)
            with tempfile.TemporaryDirectory() as directory:
                file = Path(directory) / 'synthetic.lua'
                file.write_text(script, encoding='utf8')
                result = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
                self.assertEqual(result.returncode, 0, result.stderr)

    def test_fused_table_operations_selector_and_missing_constant(self):
        operators = ('+', '-', '*', '/', '%', '^', '-', '/', '^')
        for selector, operator in enumerate(operators, 1):
            code = [I(1, 14, a=1), I(2, 113, a=2, b=1, c=1, k=2, s=selector), I(3, 97, a=2)]
            out, report = reconstruct_program(program(code, (PoolRef(1), 7), (b'value',)))
            self.assertEqual(report['status'], 'partial_model_reconstructed', report)
            self.assertIn('(table_1)["value"]', out)
            expected = '(7) ' + operator + ' (field_2_first)' if selector >= 7 else '(field_2_first) ' + operator + ' (7)'
            self.assertIn(expected, out)
            validate_control_flow(_checked_parse(out), 'lua51')
        for op, selector in ((113, 0), (113, 10), (112, 0)):
            code = [I(1, 14, a=1), I(2, op, a=2, b=1, c=1, k=2, s=selector), I(3, 97, a=2)]
            out, report = reconstruct_program(program(code, (PoolRef(1),), (b'value',)))
            self.assertIsNone(out)
            self.assertTrue('selector' in report['failure']['reason'] or 'constant index' in report['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_fused_table_effects_in_order_even_when_overwritten(self):
        import subprocess
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        for op, selector in ((112, 0), (113, 1), (113, 7)):
            child = P([I(1, op, a=2, b=1, c=1, k=2, s=selector), I(2, 0, a=2, b=1), I(3, 97, a=2)],
                      constants=(PoolRef(1), 7), params=1)
            out, report = reconstruct_program(multi_program((parent, child), (b'field',)), 'lua51')
            self.assertEqual(report['status'], 'partial_model_reconstructed', report)
            second = "__index=function(_,k) assert(k==7); trace[#trace+1]='second'; return 123 end" if op == 112 else (
                "__add=function(a,b) assert(a==middle and b==7); trace[#trace+1]='second'; return 123 end" if selector == 1 else
                "__sub=function(a,b) assert(a==7 and b==middle); trace[#trace+1]='second'; return 123 end")
            script = """local f=(function() %s end)()({})
local trace={}
local middle
middle=setmetatable({}, {%s})
local original=setmetatable({}, {__index=function(_,key) assert(key=='field'); trace[#trace+1]='first'; return middle end})
assert(f(original)==original and table.concat(trace, ',')=='first,second')
""" % (out, second)
            with tempfile.TemporaryDirectory() as directory:
                file = Path(directory) / 'synthetic.lua'; file.write_text(script, encoding='utf8')
                result = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
                self.assertEqual(result.returncode, 0, result.stderr)

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_entry_fused_table_evaluation_order(self):
        import subprocess
        for op, selector in ((112, 0), (113, 8)):
            code = [I(1, 6, a=1, k=1), I(2, 0, a=1, b=1),
                    I(3, op, a=1, b=2, c=1, k=3, s=selector), I(4, 96)]
            out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2), 7), (b'obj', b'field')), 'lua51')
            self.assertEqual(report['status'], 'partial_model_reconstructed', report)
            second = "__index=function(_,k) assert(k==7); trace[#trace+1]='second'; return 0 end" if op == 112 else "__div=function(a,b) assert(a==7 and b==middle); trace[#trace+1]='second'; return 0 end"
            script = """local f=(function() %s end)()
local trace={}
local middle
middle=setmetatable({}, {%s})
local obj=setmetatable({}, {__index=function(_,key) assert(key=='field'); trace[#trace+1]='first'; return middle end})
f({obj=obj})
assert(table.concat(trace, ',')=='first,second')
""" % (out, second)
            with tempfile.TemporaryDirectory() as directory:
                file = Path(directory) / 'entry.lua'; file.write_text(script, encoding='utf8')
                result = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
                self.assertEqual(result.returncode, 0, result.stderr)

    def test_fused_karith_all_selectors_and_invalid_operands(self):
        operators = ('+', '-', '*', '/', '%', '^')
        for selector in range(1, 37):
            first, second = divmod(selector - 1, 6)
            code = [I(1, 4, a=1, s=8), I(2, 77, a=2, b=1, c=1, k=2, s=selector), I(3, 97, a=2)]
            out, report = reconstruct_program(program(code, (2, 3)))
            self.assertEqual(report['status'], 'partial_model_reconstructed', report)
            self.assertIn('local arithmetic_2_first = (8) ' + operators[first] + ' (2)', out)
            self.assertIn('(arithmetic_2_first) ' + operators[second] + ' (3)', out)
            validate_control_flow(_checked_parse(out), 'lua51')
        for bad in (0, 37):
            code = [I(1, 4, a=1, s=8), I(2, 77, a=2, b=1, c=1, k=2, s=bad), I(3, 97, a=2)]
            out, report = reconstruct_program(program(code, (2, 3)))
            self.assertIsNone(out)
            self.assertIn('selector', report['failure']['reason'])
        code = [I(1, 4, a=1, s=8), I(2, 77, a=2, b=1, c=1, k=2, s=1), I(3, 97, a=2)]
        out, report = reconstruct_program(program(code, (2,)))
        self.assertIsNone(out)
        self.assertIn('constant index', report['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_fused_karith_keeps_both_metamethods_in_order(self):
        import subprocess
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 77, a=2, b=1, c=1, k=2, s=4), I(2, 0, a=2, b=1), I(3, 97, a=2)],
                  constants=(2, 3), params=1)
        out, report = reconstruct_program(multi_program((parent, child)), 'lua51')
        self.assertEqual(report['status'], 'partial_model_reconstructed', report)
        script = """local f=(function() %s end)()({})
local trace={}
local after=setmetatable({}, {__div=function(a,b) assert(b==3); trace[#trace+1]='div'; return 9 end})
local original=setmetatable({}, {__add=function(a,b) assert(b==2); trace[#trace+1]='add'; return after end})
assert(f(original)==original and table.concat(trace, ',')=='add,div')
""" % out
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            result = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_reversed_immediate_and_leaf_arithmetic_and_tailcall(self):
        for op, expected in ((79, '7 - arg1'), (80, '7 / arg1'), (81, '(7) ^ (arg1)'),
                             (82, 'arg1 + -3'), (83, 'arg1 - -3'), (84, 'arg1 * -3'),
                             (24, 'arg1 + 7'), (27, 'arg1 / 7')):
            child = P([I(1, op, a=2, b=1, k=1, s=-3), I(2, 97, a=2)],
                      constants=(7,), params=1, children=(1,))
            parent = P([I(1, 58, a=1, k=1), I(2, 4, a=2, s=3), I(3, 52, a=1, b=2)], children=(2,))
            out, report = reconstruct_program(multi_program((parent, child)))
            self.assertEqual(report['status'], 'partial_model_reconstructed', report)
            self.assertIn(expected, out)
            self.assertIn('return closure_1(3)', out)
            validate_control_flow(_checked_parse(out), 'lua51')
        # Unknown external tail-call targets remain unsupported.
        unknown, report = reconstruct_program(program([I(1, 6, a=1, k=1), I(2, 52, a=1, b=1)],
                                                       (PoolRef(1),), (b'f',)))
        self.assertIsNone(unknown)
        # A real nested CLOSURE is rejected even if metadata slots exist.
        nested = P([I(1, 58, a=2, k=1), I(2, 97, a=2)], params=1, children=(2,))
        out, report = reconstruct_program(multi_program((parent, nested)))
        self.assertIsNone(out)
        self.assertIn('unsupported operation', report['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_leaf_arithmetic_preserves_order_and_operand_side(self):
        import subprocess
        for op, meta, left_constant in ((24, 'add', False), (27, 'div', False),
                                        (79, 'sub', True), (80, 'div', True), (81, 'pow', True),
                                        (82, 'add', False), (83, 'sub', False), (84, 'mul', False)):
            parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
            child = P([I(1, op, a=2, b=1, k=1, s=7), I(2, 0, a=2, b=1), I(3, 97, a=2)],
                      constants=(7,), params=1)
            out, report = reconstruct_program(multi_program((parent, child)), 'lua51')
            self.assertEqual(report['status'], 'partial_model_reconstructed', report)
            script = """local make=(function() %s end)()
local n=0
local obj
obj=setmetatable({}, {__%s=function(a,b)
  n=n+1
  assert(%s)
  return 123
end})
assert(make({})(obj)==obj and n==1)
""" % (out, meta, 'a==7 and b==obj' if left_constant else 'a==obj and b==7')
            with tempfile.TemporaryDirectory() as directory:
                file = Path(directory) / 'synthetic.lua'
                file.write_text(script, encoding='utf8')
                proc = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
                self.assertEqual(proc.returncode, 0, (op, proc.stderr))

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_GENERATOR') and os.environ.get('EXF_TRUSTED_LUA'),
                         'set trusted pinned ExFuscator generator and Lua 5.1 for owned fixture')
    def test_generated_reverse_arithmetic_tailcall(self):
        import subprocess
        from vm_instructions import decode
        with tempfile.TemporaryDirectory() as directory:
            d = Path(directory)
            source, protected, candidate = d / 'original.lua', d / 'protected.lua', d / 'candidate.lua'
            source.write_text('local function f(x) return 7-x end\nreturn f(3)\n')
            proc = subprocess.run([os.environ['EXF_TRUSTED_GENERATOR'], str(source), '--preset', 'light',
                                   '--seed', '2', '-o', str(protected), '-q'], capture_output=True, timeout=30)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            decoded = decode(protected.read_text())
            self.assertEqual(decoded.wrapper_result['classification'], 'direct-return-call')
            self.assertTrue(any(i.canonical == 79 for p in decoded.prototypes for i in p.instructions))
            out, report = reconstruct_program(decoded, 'lua51')
            self.assertEqual(report['status'], 'partial_model_reconstructed', report['failure'])
            candidate.write_text('local run=(function()\n' + out + '\nend)()\nreturn run({})\n')
            observations = []
            for file in (source, protected, candidate):
                proc = subprocess.run([os.environ['EXF_TRUSTED_LUA'], '-e', 'print(dofile(' + json.dumps(str(file)) + '))'],
                                      capture_output=True, timeout=10)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                observations.append(proc.stdout)
            self.assertEqual(observations, [b'4\n'] * 3)

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_GENERATOR') and os.environ.get('EXF_TRUSTED_LUA'),
                         'set trusted pinned ExFuscator generator and Lua 5.1 for owned fixture')
    def test_generated_fused_karith_closure(self):
        import subprocess
        from vm_instructions import decode
        with tempfile.TemporaryDirectory() as directory:
            d = Path(directory)
            source, protected, candidate = d / 'original.lua', d / 'protected.lua', d / 'candidate.lua'
            source.write_text('local function f(x) return (x + 1.25) * 2.5 end\nreturn f(3)\n')
            proc = subprocess.run([os.environ['EXF_TRUSTED_GENERATOR'], str(source), '--preset', 'light',
                                   '--seed', '12', '-o', str(protected), '-q'], capture_output=True, timeout=30)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            decoded = decode(protected.read_text())
            self.assertTrue(any(i.canonical == 77 for p in decoded.prototypes for i in p.instructions))
            out, report = reconstruct_program(decoded, 'lua51')
            self.assertEqual(report['status'], 'partial_model_reconstructed', report['failure'])
            self.assertIn('arithmetic_2_first', out)
            candidate.write_text('local run=(function()\n' + out + '\nend)()\nreturn run({})\n')
            observations = []
            for file in (source, protected, candidate):
                proc = subprocess.run([os.environ['EXF_TRUSTED_LUA'], '-e', 'print(dofile(' + json.dumps(str(file)) + '))'],
                                      capture_output=True, timeout=10)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                observations.append(proc.stdout)
            self.assertEqual(observations, [b'10.625\n'] * 3)

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_GENERATOR') and os.environ.get('EXF_TRUSTED_LUA'),
                         'set trusted pinned ExFuscator generator and Lua 5.1 for owned fixtures')
    def test_generated_fused_table_ops(self):
        import subprocess
        from vm_instructions import decode
        cases = ((113, 'local function f(x) return x.value + 1.25 end\nreturn f({value=3})\n', b'4.25\n'),
                 (112, 'local function f(x) return x.first.second end\nreturn f({first={second=42}})\n', b'42\n'))
        for opcode, text, expected in cases:
            with self.subTest(opcode=opcode), tempfile.TemporaryDirectory() as directory:
                d = Path(directory)
                source, protected, candidate = d / 'original.lua', d / 'protected.lua', d / 'candidate.lua'
                source.write_text(text)
                proc = subprocess.run([os.environ['EXF_TRUSTED_GENERATOR'], str(source), '--preset', 'light',
                                       '--seed', '8', '-o', str(protected), '-q'], capture_output=True, timeout=30)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                decoded = decode(protected.read_text())
                self.assertEqual(decoded.wrapper_result['classification'], 'discarded-call-results')
                self.assertTrue(any(i.canonical == opcode for p in decoded.prototypes for i in p.instructions))
                out, report = reconstruct_program(decoded, 'lua51')
                self.assertEqual(report['status'], 'partial_model_reconstructed', report['failure'])
                candidate.write_text('local run=(function()\n' + out + '\nend)()\nreturn run({})\n')
                observations = []
                for file in (source, protected, candidate):
                    proc = subprocess.run([os.environ['EXF_TRUSTED_LUA'], '-e', 'print(dofile(' + json.dumps(str(file)) + '))'],
                                          capture_output=True, timeout=10)
                    self.assertEqual(proc.returncode, 0, proc.stderr)
                    observations.append(proc.stdout)
                # The pinned generated wrappers return no values on this Lua
                # runtime. Keep the discrepancy visible; the model is not a
                # claim of wrapper equivalence.
                self.assertEqual(observations, [expected, b'\n', expected])
        # A control containing no tables or fused instructions also returns no
        # values with this build seed, so the mismatch cannot be assigned to
        # either new handler solely from these observations.
        with tempfile.TemporaryDirectory() as directory:
            source, protected = Path(directory)/'control.lua', Path(directory)/'protected.lua'
            source.write_text('return 42\n')
            proc = subprocess.run([os.environ['EXF_TRUSTED_GENERATOR'], str(source), '--preset', 'light',
                                   '--seed', '8', '-o', str(protected), '-q'], capture_output=True, timeout=30)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            proc = subprocess.run([os.environ['EXF_TRUSTED_LUA'], '-e', 'print(dofile(' + json.dumps(str(protected)) + '))'],
                                  capture_output=True, timeout=10)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertEqual(proc.stdout, b'\n')

    def test_entry_concatenation_is_emitted_once_even_if_overwritten(self):
        for op in (17, 104, 106):
            with self.subTest(op=op):
                code = [I(1, 5, a=1, k=1), I(2, 5, a=2, k=2),
                        I(3, op, a=3, b=1, c=2, k=2), I(4, 5, a=3, k=1), I(5, 97, a=3)]
                out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'a', b'b')))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertIn('local concat_3 = ("a" .. "b")', out)
                self.assertLess(out.index('concat_3'), out.index('return "a"'))
                validate_control_flow(_checked_parse(out), 'luau')

    def test_concat3_uses_consecutive_b_registers_and_right_associativity(self):
        code = [I(1, 5, a=1, k=1), I(2, 5, a=2, k=2), I(3, 5, a=3, k=3),
                I(4, 105, a=4, b=1, c=77), I(5, 97, a=4)]
        out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 4)),
                                                  (b'a', b'b', b'c')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('("a" .. ("b" .. "c"))', out)
        missing = program(code[:2] + [I(3, 105, a=4, b=1), I(4, 97, a=4)],
                          tuple(PoolRef(i) for i in range(1, 4)), (b'a', b'b', b'c'))
        out, report = reconstruct_program(missing)
        self.assertIsNone(out)
        self.assertIn('unknown register', report['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_synthetic_concat3_matches_right_associative_vm_expression(self):
        import subprocess
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 105, a=4, b=1, c=99), I(2, 97, a=4)], params=3)
        result, report = reconstruct_program(multi_program((parent, child)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('(arg1 .. (arg2 .. arg3))', result)
        script = '''local make = (function() %s end)()
local log = {}
local mt = {}
mt.__concat = function(a,b)
  log[#log+1] = a.name .. b.name
  return setmetatable({name='('..a.name..b.name..')'}, mt)
end
local function item(s) return setmetatable({name=s}, mt) end
local value = make({})(item('a'),item('b'),item('c'))
assert(value.name == '(a(bc))')
assert(table.concat(log, ',') == 'bc,a(bc)')
''' % result
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_trusted_entry_concat_preserves_metamethod_and_call_order(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        # Only this fixed synthetic model/output is executed; no submitted input.
        code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 93, a=1, b=2),
                I(4, 6, a=3, k=1), I(5, 5, a=4, k=3), I(6, 93, a=3, b=2),
                I(7, 104, a=5, b=1, c=3), I(8, 5, a=5, k=4), I(9, 97, a=5)]
        out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 5)),
                                                  (b'get', b'a', b'b', b'finished')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        runtime = LuaRuntime(unpack_returned_tuples=True)
        run = runtime.execute(out)
        env, log = runtime.execute("""local log={} local m={}
          m.__concat=function(a,b) log[#log+1]='concat:'..a.name..b.name; return 'unused' end
          local env={get=function(name) log[#log+1]='get:'..name; return setmetatable({name=name},m) end}
          return env,log""")
        self.assertEqual(run(env), 'finished')
        self.assertEqual([log[i] for i in range(1, 4)], ['get:a', 'get:b', 'concat:ab'])

    def test_ordered_arithmetic_supports_known_and_unknown_operands(self):
        for op, symbol in ((18, '+'), (19, '-'), (20, '*')):
            with self.subTest(op=op):
                code = [I(1, 4, a=1, s=6), I(2, 4, a=2, s=2),
                        I(3, op, a=3, b=1, c=2), I(4, 97, a=3)]
                out, report = reconstruct_program(program(code), 'lua52')
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertIn('return (6 %s 2)' % symbol, out)
                self.assertNotIn('arithmetic_3', out)
                validate_control_flow(_checked_parse(out), 'lua52')

    def test_inline_call_return_keeps_exactly_one_value_and_call_order(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2),
                I(3, 93, a=1, b=2), I(4, 97, a=1)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'get', b'x')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('return (environment.get("x"))', out)
        self.assertNotIn('call_result', out)
        self.assertIn('inlined 1 adjacent', ' '.join(report['decisions']))
        lua = LuaRuntime(unpack_returned_tuples=True)
        f = lua.execute(out)
        harness = lua.eval("""function(f, mode)
          local n=0
          local env={get=function(x) n=n+1; if mode==0 then return end return x, 'extra' end}
          local function pack(...) return select('#', ...), ... end
          local count,value=pack(f(env)); return count,value,n
        end""")
        self.assertEqual(harness(f,0), (1,None,1))
        self.assertEqual(harness(f,1), (1,'x',1))

    def test_arithmetic_metamethod_is_not_removed_after_overwrite(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        for op, name in ((18, 'add'), (19, 'sub'), (20, 'mul')):
            code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 93, a=1, b=2),
                    I(4, 4, a=2, s=3), I(5, op, a=3, b=1, c=2),
                    I(6, 4, a=3, s=4), I(7, 97, a=3)]
            out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'get', b'x')), 'lua52')
            self.assertEqual(report['status'], 'partial_model_reconstructed')
            lua = LuaRuntime(unpack_returned_tuples=True)
            env, log = lua.execute("""local log={} local mt={}
              for _,n in ipairs({'add','sub','mul'}) do
                mt['__'..n]=function(_,v) log[#log+1]=n..v return 42 end
              end
              return {get=function(x) log[#log+1]=x return setmetatable({},mt) end},log""")
            self.assertEqual(lua.execute(out)(env), 4)
            self.assertEqual([log[i] for i in range(1, 3)], ['x', name+'3'])

    def test_arithmetic_computed_exact_integer_can_select_branch(self):
        code = [I(1, 4, a=1, s=3), I(2, 4, a=2, s=4), I(3, 18, a=3, b=1, c=2),
                I(4, 4, a=4, s=6), I(5, 38, a=3, b=4, target=8),
                I(6, 4, a=5, s=10), I(7, 97, a=5), I(8, 4, a=5, s=20), I(9, 97, a=5)]
        out, report = reconstruct_program(program(code))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local arithmetic_3 = 3 + 4', out)
        self.assertIn('return 20', out)
        self.assertNotIn('return 10', out)

    def test_arithmetic_does_not_specialize_inexact_large_results(self):
        code = [I(1, 4, a=1, s=2**53), I(2, 4, a=2, s=1), I(3, 18, a=3, b=1, c=2),
                I(4, 4, a=4, s=1), I(5, 38, a=3, b=4, target=7), I(6, 96), I(7, 96)]
        out, report = reconstruct_program(program(code), 'lua52')
        self.assertIsNone(out)
        self.assertEqual(report['failure']['instruction'], 5)
        self.assertIn('comparison operands are not exact', report['failure']['reason'])
        self.assertIn('local arithmetic_3 = 9007199254740992 + 1', report['partial_prefix']['source'])

    def test_arithmetic_errors_are_retained_after_overwrite(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 93, a=1, b=2),
                I(4, 4, a=2, s=3), I(5, 18, a=3, b=1, c=2),
                I(6, 4, a=3, s=4), I(7, 97, a=3)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'get', b'x')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        lua = LuaRuntime(unpack_returned_tuples=True)
        call = lua.eval('function(f) local ok = pcall(f, {get=function() return {} end}) return ok end')
        self.assertFalse(call(lua.execute(out)))

    def test_fixed_arity_calls_preserve_target_register(self):
        for op, arity in ((93, 1), (94, 2), (95, 3)):
            with self.subTest(arity=arity):
                code = [I(1, 6, a=1, k=1)] + [I(i + 1, 4, a=i + 1, s=i) for i in range(1, arity + 1)]
                callpc = len(code) + 1
                code += [I(callpc, op, a=1, b=1), I(callpc + 1, op, a=1, b=2), I(callpc + 2, 97, a=1)]
                out, report = reconstruct_program(program(code, (PoolRef(1),), (b'f',)))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertEqual(out.count('environment.f'), 1)
                self.assertEqual(out.count('environment_value_%d(' % callpc), 2)
                self.assertIn('return (environment_value_%d(' % callpc, out)
                bad = list(code)
                bad[callpc - 1] = replace(bad[callpc - 1], b=3)
                result, info = reconstruct_program(program(bad, (PoolRef(1),), (b'f',)))
                self.assertIsNone(result)
                self.assertIn('unsupported reachable operation', info['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_synthetic_fixed_calls_preserve_lookup_count_arguments_and_result_count(self):
        import subprocess
        for op, arity in ((93, 1), (94, 2), (95, 3)):
            code = [I(1, 6, a=1, k=1)] + [I(i + 1, 4, a=i + 1, s=i) for i in range(1, arity + 1)]
            pc = len(code) + 1
            code += [I(pc, op, a=1, b=1), I(pc + 1, op, a=1, b=2), I(pc + 2, 97, a=1)]
            out, report = reconstruct_program(program(code, (PoolRef(1),), (b'f',)))
            self.assertEqual(report['status'], 'partial_model_reconstructed')
            script = '''local f = (function() %s end)()
local lookups, calls = 0, 0
local env = setmetatable({}, {__index=function(_, key)
  assert(key=='f'); lookups=lookups+1
  return function(...) calls=calls+1; assert(select('#',...)==%d); return 7,8 end
end})
local function pack(...) return {n=select('#',...), ...} end
local result = pack(f(env))
assert(result.n==1 and result[1]==7 and lookups==1 and calls==2)
''' % (out, arity)
            with tempfile.TemporaryDirectory() as directory:
                file = Path(directory) / 'synthetic.lua'
                file.write_text(script, encoding='utf8')
                run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
                self.assertEqual(run.returncode, 0, run.stderr)

    def test_modulo_specializes_bounded_integers_and_power_keeps_precedence(self):
        code = [I(1, 4, a=1, s=-5), I(2, 4, a=2, s=3), I(3, 22, a=3, b=1, c=2),
                I(4, 4, a=4, s=1), I(5, 34, a=3, b=4, target=8),
                I(6, 4, a=5, s=99), I(7, 97, a=5),
                I(8, 23, a=5, b=1, c=2), I(9, 97, a=5)]
        out, report = reconstruct_program(program(code))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local arithmetic_3 = -5 % 3', out)
        self.assertIn('(-5) ^ (3)', out)
        self.assertNotIn('return 99', out)
        # A zero divisor and non-bounded numbers are emitted, not folded;
        # attempting to decide the branch then fails closed.
        for a, b in ((5, 0), (2**26 + 1, 3), (5, -3)):
            bad = list(code)
            bad[0] = replace(bad[0], s=a)
            bad[1] = replace(bad[1], s=b)
            source, info = reconstruct_program(program(bad))
            self.assertIsNone(source)
            self.assertIn('comparison operands', info['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_synthetic_modulo_and_power_preserve_metamethod_effects(self):
        import subprocess
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 22, a=3, b=1, c=2), I(2, 23, a=4, b=1, c=2),
                   I(3, 97, a=4)], params=2)
        out, report = reconstruct_program(multi_program((parent, child)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        script = '''local make = (function() %s end)()
local events={}
local obj=setmetatable({}, {
  __mod=function(a,b) events[#events+1]='mod'..b; return 5 end,
  __pow=function(a,b) events[#events+1]='pow'..b; return 9 end
})
assert(make({})(obj,3)==9)
assert(table.concat(events, ',')=='mod3,pow3')
assert(make({})(-5,3)==-125)
''' % out
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_entry_concatenation_unknown_operand_fails_closed(self):
        out, report = reconstruct_program(program([I(1, 104, a=1, b=2, c=3), I(2, 96)]))
        self.assertIsNone(out)
        self.assertEqual(report['failure']['instruction'], 1)

    def test_lookup_cannot_be_dropped_or_reordered_across_effects(self):
        cases = ([I(1, 6, a=1, k=1), I(2, 4, a=1, s=2), I(3, 96)],
                 [I(1, 6, a=1, k=1), I(2, 6, a=2, k=1), I(3, 96)],
                 [I(1, 6, a=1, k=1), I(2, 33, target=3), I(3, 96)],
                 [I(1, 6, a=1, k=1), I(2, 4, a=2, s=1), I(3, 97, a=2)])
        for code in cases:
            with self.subTest(code=code):
                out, report = reconstruct_program(program(code, (PoolRef(1),), (b'print',)))
                self.assertIsNone(out)
                self.assertIn('lookup', report['failure']['reason'])

    def test_dont_hoist_across_branch_local_scope(self):
        yes = [Local('value', '1'), Call('consume(value)')]
        no = [Local('value', '2'), Call('consume(value)')]
        joined = _join('condition', yes, no)
        self.assertEqual(len(joined), 1)
        self.assertIsInstance(joined[0], Branch)
        self.assertEqual(len(joined[0].yes), 2)
        self.assertEqual(len(joined[0].no), 2)

    def test_cyclic_repeated_declaration_is_not_miscompiled(self):
        code = [I(1, 5, a=1, k=1), I(2, 0, a=2, b=1), I(3, 6, a=3, k=2),
                I(4, 0, a=4, b=2), I(5, 93, a=3, b=2), I(6, 33, target=3)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'hi', b'print')))
        self.assertIsNone(out)
        self.assertEqual(report['status'], 'unavailable')
        self.assertIn('cyclic', report['failure']['reason'])

    def test_parameters_and_captures_refused_not_invented(self):
        for options in ({'params': 1}, {'upvalues': ((0, 1),)}):
            out, report = reconstruct_program(program([I(1, 96)], **options))
            self.assertIsNone(out)
            self.assertIn('not yet supported', report['failure']['reason'])

    def test_capture_free_leaf_closure_is_rendered_from_child_metadata(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 5, a=1, k=1), I(2, 97, a=1)], constants=(PoolRef(1),), params=1)
        out, report = reconstruct_program(multi_program((parent, child), (b'child-result',)), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('function(arg1) return "child-result" end', out)
        self.assertIn('leaf closure', ' '.join(report['decisions']))
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_leaf_parameters_and_concat_preserve_order_and_closure_identity(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 0, a=2, b=1), I(3, 97, a=2)], children=(2,))
        child = P([I(1, 5, a=6, k=1), I(2, 0, a=7, b=4),
                   I(3, 17, a=5, b=6, c=7), I(4, 106, a=5, b=5, k=2),
                   I(5, 97, a=5), I(6, 171)], constants=(PoolRef(1), PoolRef(2)),
                  params=1, regbase=3)
        out, report = reconstruct_program(multi_program((parent, child), (b'Hello, ', b'!')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local closure_1 = function(arg1)', out)
        self.assertIn('local concat_3 = ("Hello, " .. arg1); return (concat_3 .. "!")', out)
        self.assertEqual(out.count('function(arg1)'), 1)
        self.assertIn('return closure_1', out)
        self.assertNotIn({'prototype': 1, 'pc': 3}, report['excluded_instructions'])
        self.assertIn({'prototype': 1, 'pc': 6}, report['excluded_instructions'])
        validate_control_flow(_checked_parse(out), 'luau')

    def test_inline_leaf_final_concat_keeps_metamethod_order_and_single_return(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 104, a=2, b=1, c=1), I(2, 106, a=3, b=2, k=1), I(3, 97, a=3)],
                  constants=(PoolRef(1),), params=1)
        out, report = reconstruct_program(multi_program((parent, child), (b'!',)), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local concat_1 = (arg1 .. arg1); return (concat_1 .. "!")', out)
        lua = LuaRuntime(unpack_returned_tuples=True)
        reconstructed = lua.execute(out)(lua.table())
        reference = lua.execute('return function(x) local a = x .. x; local b = a .. "!"; return b end')
        harness = lua.eval("""function(f)
          local log = {} local mt={}
          mt.__concat=function(a,b) log[#log+1]=type(b); return setmetatable({}, mt), 'extra' end
          local x=setmetatable({}, mt)
          local function pack(...) return select('#', ...), ... end
          local count, value = pack(f(x))
          return count, type(value), table.concat(log, ',')
        end""")
        self.assertEqual(harness(reconstructed), harness(reference))
        self.assertEqual(harness(reconstructed), (1, 'table', 'table,string'))

    def test_capture_free_leaf_arithmetic_and_overwritten_effects(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        for op, symbol, metamethod in ((18, '+', '__add'), (19, '-', '__sub'), (20, '*', '__mul')):
            with self.subTest(op=op):
                child = P([I(1, op, a=3, b=1, c=2), I(2, op, a=4, b=1, c=2), I(3, 97, a=4)], params=2)
                out, report = reconstruct_program(multi_program((parent, child)), 'lua52')
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertIn('local arithmetic_1 = (arg1 %s arg2); return (arg1 %s arg2)' % (symbol, symbol), out)
                lua = LuaRuntime(unpack_returned_tuples=True)
                func=lua.execute(out)(lua.table())
                harness=lua.eval("""function(f, method)
                  local log={} local mt={}
                  mt[method]=function(_,_) log[#log+1]='called'; return 7,'extra' end
                  local v=setmetatable({},mt)
                  local function pack(...) return select('#',...), ... end
                  local n,result=pack(f(v,4)); return n,result,table.concat(log,',')
                end""")
                self.assertEqual(harness(func,metamethod), (1,7,'called,called'))

    def test_parent_return_inlining_retains_arithmetic_metamethod(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        code = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 93, a=1, b=2),
                I(4, 4, a=2, s=3), I(5, 18, a=3, b=1, c=2), I(6, 97, a=3)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'get', b'x')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('return (call_result + 3)', out)
        lua = LuaRuntime(unpack_returned_tuples=True)
        harness = lua.eval("""function(f)
          local log={} local mt={__add=function(a,b) log[#log+1]='add'..b return 9,'extra' end}
          local env={get=function(x) log[#log+1]=x return setmetatable({},mt) end}
          local function pack(...) return select('#',...), ... end
          local n,value=pack(f(env)); return n,value,table.concat(log,',')
        end""")
        self.assertEqual(harness(lua.execute(out)), (1,9,'x,add3'))

    def test_leaf_concat_not_elided_when_result_overwritten(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 104, a=2, b=1, c=1), I(2, 0, a=2, b=1), I(3, 97, a=2)], params=1)
        out, report = reconstruct_program(multi_program((parent, child)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local concat_1 = (arg1 .. arg1); return arg1', out)
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_leaf_unknown_register_and_bad_layout_remain_unavailable(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        for child in (P([I(1, 0, a=2, b=5), I(2, 97, a=2)], params=1, regbase=3),
                      P([I(1, 97, a=1)], params=1, regbase=255),
                      P([I(1, 104, a=1, b=1, c=2), I(2, 97, a=1)], params=1)):
            out, report = reconstruct_program(multi_program((parent, child)))
            self.assertIsNone(out)
            self.assertEqual(report['status'], 'unavailable')
            self.assertIn('closure', report['failure']['reason'])

    def test_known_leaf_packed_results_and_callm_are_emitted_in_order(self):
        # Under the decoded model the environment lookup precedes the closure
        # call, whose concat may itself throw or run a metamethod.
        for terminator, expected in ((I(2, 97, a=1), 'environment_value_4(packed_result_4)'),
                                     (I(2, 96), 'environment_value_4()')):
            parent = P([I(1, 58, a=1, k=1), I(2, 6, a=3, k=1),
                        I(3, 5, a=2, k=2), I(4, 93, a=1, b=0),
                        I(5, 0, a=4, b=1), I(6, 51, a=3, b=0, c=1), I(7, 96)],
                       constants=(PoolRef(1), PoolRef(2)), children=(2,))
            child = P([I(1, 104, a=1, b=1, c=1), terminator], params=1)
            out, report = reconstruct_program(multi_program((parent, child), (b'print', b'x')))
            self.assertEqual(report['status'], 'partial_model_reconstructed')
            self.assertLess(out.index('local environment_value_4 = environment.print'), out.index('closure_1("x")'))
            self.assertIn(expected, out)
            self.assertEqual(out.count('closure_1("x")'), 1)
            validate_control_flow(_checked_parse(out), 'lua52')

    def test_packed_nil_keeps_arity_and_fixed_arguments(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 6, a=4, k=1),
                    I(3, 1, a=2), I(4, 93, a=1, b=0),
                    I(5, 5, a=5, k=2), I(6, 0, a=6, b=1),
                    I(7, 51, a=4, b=1, c=1), I(8, 96)],
                   constants=(PoolRef(1), PoolRef(2)), children=(2,))
        child = P([I(1, 97, a=1)], params=1)
        out, report = reconstruct_program(multi_program((parent, child), (b'print', b'fixed')))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local packed_result_4 = closure_1(nil)', out)
        self.assertIn('environment_value_4("fixed", packed_result_4)', out)
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_unknown_arity_and_invalid_packed_use_stay_unavailable(self):
        cases = [
            program([I(1, 6, a=1, k=1), I(2, 5, a=2, k=2), I(3, 93, a=1, b=0), I(4, 96)],
                    (PoolRef(1), PoolRef(2)), (b'print', b'x')),
            multi_program((P([I(1, 58, a=1, k=1), I(2, 1, a=2), I(3, 93, a=1, b=0), I(4, 97, a=1)], children=(2,)),
                           P([I(1, 97, a=1)], params=1))),
            multi_program((P([I(1, 58, a=1, k=1), I(2, 1, a=2), I(3, 93, a=1, b=0),
                              I(4, 41, a=1, target=6), I(5, 96), I(6, 96)], children=(2,)),
                           P([I(1, 97, a=1)], params=1))),
        ]
        for case in cases:
            out, report = reconstruct_program(case)
            self.assertIsNone(out)
            self.assertEqual(report['status'], 'unavailable')
            self.assertRegex(report['failure']['reason'], 'packed|arity')

    def test_division_and_comparison_specialize_only_exact_integer_operands(self):
        code = [I(1, 4, a=1, s=200), I(2, 4, a=2, s=200), I(3, 21, a=2, b=2, c=1),
                I(4, 38, a=2, b=1, target=6), I(5, 96), I(6, 171)]
        out, report = reconstruct_program(program(code))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local division_3 = 200 / 200', out)
        self.assertIn(6, report['excluded_instructions'])
        validate_control_flow(_checked_parse(out), 'lua52')
        for denominator in (0, 3):
            code = [I(1, 4, a=1, s=denominator), I(2, 4, a=2, s=200), I(3, 21, a=2, b=2, c=1), I(4, 97, a=2)]
            result, details = reconstruct_program(program(code))
            self.assertEqual(details['status'], 'partial_model_reconstructed')
            self.assertIn('return (200 / %d)' % denominator, result)
            # Non-exact or zero denominators cannot specialize ordered branches.
            code[3:] = [I(4, 38, a=2, b=1, target=6), I(5, 96), I(6, 96)]
            result, details = reconstruct_program(program(code))
            self.assertIsNone(result)
            self.assertIn('comparison operands', details['failure']['reason'])

    def test_division_leaf_retains_dead_effect_and_rejects_unknown_register(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 21, a=3, b=1, c=2), I(2, 0, a=3, b=1), I(3, 97, a=3)], params=2)
        result, report = reconstruct_program(multi_program((parent, child)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local arithmetic_1 = (arg1 / arg2)', result)
        self.assertIn('return arg1', result)
        child = P([I(1, 21, a=3, b=1, c=4), I(2, 97, a=3)], params=2)
        result, report = reconstruct_program(multi_program((parent, child)))
        self.assertIsNone(result)
        self.assertIn('unknown register', report['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_synthetic_division_leaf_preserves_metamethod_effects(self):
        import subprocess
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 21, a=3, b=1, c=2), I(2, 0, a=3, b=1), I(3, 97, a=3)], params=2)
        result, report = reconstruct_program(multi_program((parent, child)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        script = '''local make = (function() %s end)()
local count = 0
local x = setmetatable({}, {__div=function(a,b) count=count+1; return 5 end})
assert(make({})(x, 2) == x and count == 1)
local ok=pcall(function() make({})({}, 2) end)
assert(not ok)
''' % result
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_child_failure_reports_child_pc_and_prototype(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 96)], children=(2,))
        child = P([I(1, 151), I(2, 96)])
        source, report = reconstruct_program(multi_program((parent, child)))
        self.assertIsNone(source)
        self.assertEqual(report['reconstruction_failure'], {'stage': 'RECONSTRUCTION', 'prototype': 1, 'instruction': 1})

    def test_closure_with_capture_is_rejected_without_guessing_cells(self):
        parent = P([I(1, 58, a=1, k=1), I(2, 97, a=1)], children=(2,))
        child = P([I(1, 97, a=1)], upvalues=((0, 1),))
        out, report = reconstruct_program(multi_program((parent, child)))
        self.assertIsNone(out)
        self.assertIn('closure captures', report['failure']['reason'])
        self.assertEqual(report['reconstruction_failure'], {'stage': 'RECONSTRUCTION', 'prototype': 0, 'instruction': 1})

    def test_unreached_capturing_child_does_not_block_entry(self):
        parent = P([I(1, 4, a=0, s=17), I(2, 97, a=0), I(3, 58, a=1, k=1)], children=(2,))
        child = P([I(1, 97, a=1)], upvalues=((0, 1),))
        out, report = reconstruct_program(multi_program((parent, child)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('return 17', out)
        self.assertIn({'prototype': 0, 'pc': 3}, report['excluded_instructions'])

    def test_unary_operations_are_emitted_in_order(self):
        for op, expected in ((30, '-(5)'), (31, 'not (5)'), (32, '#(5)')):
            code = [I(1, 4, a=1, s=5), I(2, op, a=2, b=1), I(3, 4, a=2, s=7), I(4, 97, a=2)]
            out, report = reconstruct_program(program(code), 'lua52')
            self.assertEqual(report['status'], 'partial_model_reconstructed')
            self.assertIn('local unary_2 = ' + expected, out)
            self.assertLess(out.index('unary_2'), out.index('return 7'))
            validate_control_flow(_checked_parse(out), 'lua52')

    def test_exact_integer_comparisons_specialize_both_paths(self):
        cases = [(34, 1, 1, True), (35, 1, 2, True), (36, 1, 2, True),
                 (37, 1, 1, True), (38, 2, 1, True), (39, 1, 1, True),
                 (34, 1, 2, False), (35, 1, 1, False), (36, 2, 1, False),
                 (37, 2, 1, False), (38, 1, 2, False), (39, 1, 2, False)]
        for op, left, right, branch in cases:
            with self.subTest(op=op, left=left, right=right):
                code = [I(1, 4, a=1, s=left), I(2, 4, a=2, s=right),
                        I(3, op, a=1, b=2, target=6), I(4, 4, a=3, s=7),
                        I(5, 97, a=3), I(6, 4, a=3, s=9), I(7, 97, a=3)]
                result, report = reconstruct_program(program(code))
                self.assertEqual(report['status'], 'partial_model_reconstructed')
                self.assertIn('return %d' % (9 if branch else 7), result)
        unknown = [I(1, 14, a=1), I(2, 4, a=2, s=1), I(3, 36, a=1, b=2, target=5), I(4, 96), I(5, 96)]
        out, report = reconstruct_program(program(unknown))
        self.assertIsNone(out)
        self.assertIn('exact known integers', report['failure']['reason'])

    def test_constant_integer_comparisons_include_reversed_operands(self):
        for op in range(85, 93):
            for register, literal in ((1, 2), (2, 1), (1, 1)):
                with self.subTest(op=op, register=register, literal=literal):
                    lv, rv = (literal, register) if op >= 89 else (register, literal)
                    expected = (lv < rv, lv <= rv, lv > rv, lv >= rv)[(op - 85) % 4]
                    code = [I(1, 4, a=1, s=register), I(2, op, a=1, k=1, target=5),
                            I(3, 4, a=2, s=7), I(4, 97, a=2), I(5, 4, a=2, s=9), I(6, 97, a=2)]
                    out, report = reconstruct_program(program(code, (literal,)))
                    self.assertEqual(report['status'], 'partial_model_reconstructed')
                    self.assertIn('return %d' % (9 if expected else 7), out)

    def test_gcall_fixed_arguments_and_single_spill(self):
        code = [I(1, 4, a=2, s=10), I(2, 4, a=3, s=20), I(3, 68, a=1, b=2, c=0, s=3, k=1),
                I(4, 57, a=1, b=1), I(5, 97, a=1)]
        model = program(code, (PoolRef(1), PoolRef(2)), (b'API', b'create'))
        out, report = reconstruct_program(model, 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('resolve_global("API")', out)
        self.assertIn('global_field_3 = resolved_global_3["create"]', out)
        self.assertIn('return (global_field_3(10, 20))', out)
        bad = list(code); bad[3] = replace(bad[3], b=2)
        out, report = reconstruct_program(program(bad, (PoolRef(1), PoolRef(2)), (b'API', b'create')))
        self.assertIsNone(out)
        self.assertIn('not safely consumed', report['failure']['reason'])

    def test_fixed_calls_two_and_three_arguments_with_one_spill(self):
        for opcode, expected in ((94, 'global_field_1(10, 20)'), (95, 'global_field_1(10, 20, 30)')):
            code = [I(1, 64, a=1, b=2, k=1), I(2, 4, a=2, s=10), I(3, 4, a=3, s=20),
                    I(4, 4, a=4, s=30), I(5, opcode, a=1, b=0), I(6, 57, a=1, b=1), I(7, 97, a=1)]
            out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'API', b'fn')))
            self.assertEqual(report['status'], 'partial_model_reconstructed')
            self.assertIn('return (' + expected + ')', out)

    def test_getgf_uses_explicit_resolver_and_single_result_call(self):
        code = [I(1, 5, a=2, k=3), I(2, 64, a=1, b=2, k=1),
                I(3, 93, a=1, b=0), I(4, 57, a=1, b=1), I(5, 97, a=1)]
        data = program(code, tuple(PoolRef(i) for i in range(1, 4)), (b'Instance', b'new', b'ScreenGui'))
        out, report = reconstruct_program(data, 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('return function(environment, resolve_global)', out)
        self.assertIn('local resolved_global_2 = resolve_global("Instance")', out)
        self.assertIn('local global_field_2 = resolved_global_2["new"]', out)
        self.assertIn('return (global_field_2("ScreenGui"))', out)
        self.assertIn('caller-provided global resolver', report['environment'])
        validate_control_flow(_checked_parse(out), 'lua52')
        # A branch or state entry into the spill prevents call fusion.
        result, detail = reconstruct_program(program(code + [I(6, 33, target=4)],
                                                       tuple(PoolRef(i) for i in range(1, 4)),
                                                       (b'Instance', b'new', b'ScreenGui')))
        self.assertIsNone(result)
        self.assertIn('not safely consumed', detail['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_getgf_resolver_order_and_first_result(self):
        import subprocess
        code = [I(1, 5, a=2, k=3), I(2, 64, a=1, b=2, k=1),
                I(3, 93, a=1, b=0), I(4, 57, a=1, b=1), I(5, 97, a=1)]
        out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 4)),
                                                   (b'Instance', b'new', b'ScreenGui')), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        script = '''local make=(function() %s end)()
local events={}
local api=setmetatable({}, {__index=function(_,k)
  events[#events+1]="field:"..k
  return function(x) events[#events+1]="call:"..x; return 42, 99 end
end})
local function resolve(k) events[#events+1]="resolve:"..k; return api, "ignored" end
local function pack(...) return {n=select("#",...), ...} end
local result=pack(make({},resolve))
assert(result.n==1 and result[1]==42)
assert(table.concat(events, ",")=="resolve:Instance,field:new,call:ScreenGui")
''' % out
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_table_field_from_pending_global_materializes_once(self):
        code = [I(1, 6, a=1, k=1), I(2, 11, a=1, b=1, k=2), I(3, 97, a=1)]
        out, report = reconstruct_program(program(code, (PoolRef(1), PoolRef(2)), (b'Instance', b'new')), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local environment_value_2 = environment.Instance', out)
        self.assertIn('local field_2 = environment_value_2["new"]', out)
        self.assertEqual(out.count('environment.Instance'), 1)
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_table_write_keeps_write_and_field_lookup_in_order(self):
        code = [I(1, 14, a=1), I(2, 4, a=2, s=7), I(3, 13, a=2, b=1, k=1),
                I(4, 11, a=3, b=1, k=1), I(5, 97, a=3)]
        out, report = reconstruct_program(program(code, (PoolRef(1),), (b'name',)), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('(table_1)["name"] = 7', out)
        self.assertIn('local field_4 = table_1["name"]', out)
        self.assertLess(out.index('(table_1)["name"]'), out.index('local field_4'))
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_register_key_table_operations_preserve_aliases(self):
        code = [I(1, 14, a=1), I(2, 4, a=2, s=3), I(3, 4, a=3, s=7),
                I(4, 12, a=3, b=1, c=2), I(5, 10, a=1, b=1, c=2), I(6, 97, a=1)]
        out, report = reconstruct_program(program(code))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('(table_1)[3] = 7', out)
        self.assertIn('local field_5 = table_1[3]', out)
        self.assertLess(out.index('(table_1)[3] = 7'), out.index('local field_5'))
        missing = list(code)
        missing[3] = replace(missing[3], c=9)
        result, info = reconstruct_program(program(missing))
        self.assertIsNone(result)
        self.assertIn('unknown register', info['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_synthetic_register_key_table_operations_preserve_effects(self):
        import subprocess
        code = [I(1, 6, a=1, k=1), I(2, 4, a=2, s=3), I(3, 10, a=3, b=1, c=2),
                I(4, 4, a=4, s=7), I(5, 12, a=4, b=1, c=2),
                I(6, 10, a=1, b=1, c=2), I(7, 97, a=1)]
        out, report = reconstruct_program(program(code, (PoolRef(1),), (b'obj',)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        script = '''local f = (function() %s end)()
local events={}
local obj=setmetatable({}, {
  __index=function(_,k) events[#events+1]='get'..k; return 42 end,
  __newindex=function(_,k,v) events[#events+1]='set'..k..':'..v end
})
local env=setmetatable({}, {__index=function(_,k) events[#events+1]='env'..k; return obj end})
assert(f(env)==42)
assert(table.concat(events, ',')=='envobj,get3,set3:7,get3')
''' % out
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_integer_table_keys_and_invalid_key_fail_closed(self):
        code = [I(1, 14, a=1), I(2, 4, a=2, s=7), I(3, 108, a=2, b=1, s=-3),
                I(4, 107, a=3, b=1, s=-3), I(5, 97, a=3)]
        out, report = reconstruct_program(program(code))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('(table_1)[-3] = 7', out)
        self.assertIn('local field_4 = table_1[-3]', out)
        self.assertLess(out.index('(table_1)[-3] = 7'), out.index('local field_4'))
        for op_pc in (3, 4):
            bad = list(code)
            bad[op_pc - 1] = replace(bad[op_pc - 1], s=2**53 + 1)
            result, info = reconstruct_program(program(bad))
            self.assertIsNone(result)
            self.assertIn('outside exact range', info['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_synthetic_integer_table_operations_preserve_metamethod_order(self):
        import subprocess
        code = [I(1, 6, a=1, k=1), I(2, 107, a=2, b=1, s=-3),
                I(3, 4, a=3, s=7), I(4, 108, a=3, b=1, s=-3),
                I(5, 107, a=4, b=1, s=-3), I(6, 97, a=4)]
        out, report = reconstruct_program(program(code, (PoolRef(1),), (b'obj',)))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        script = '''local f = (function() %s end)()
local events = {}
local obj = setmetatable({}, {
  __index=function(_, k) events[#events+1]='get:'..k; return 42 end,
  __newindex=function(_, k, v) events[#events+1]='set:'..k..':'..v end
})
local env = setmetatable({}, {__index=function(_, k) events[#events+1]='env:'..k; return obj end})
assert(f(env)==42)
assert(table.concat(events, ',')=='env:obj,get:-3,set:-3:7,get:-3')
''' % out
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_table_lookup_is_retained_when_overwritten(self):
        code = [I(1, 14, a=1), I(2, 11, a=2, b=1, k=1), I(3, 4, a=2, s=9), I(4, 97, a=2)]
        out, report = reconstruct_program(program(code, (PoolRef(1),), (b'name',)), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local field_2 = table_1["name"]', out)
        self.assertLess(out.index('field_2'), out.index('return 9'))
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_scall_and_single_spill_preserve_lookup_and_call_order(self):
        code = [I(1, 6, a=5, k=1), I(2, 5, a=6, k=3),
                I(3, 65, a=4, b=5, c=0, s=3, k=2), I(4, 57, a=4, b=1), I(5, 97, a=4)]
        model = program(code, tuple(PoolRef(i) for i in range(1, 4)), (b'game', b'GetService', b'Players'))
        out, report = reconstruct_program(model, 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local environment_value_3 = environment.game', out)
        self.assertIn('local method_3 = environment_value_3["GetService"]', out)
        self.assertIn('return (method_3(environment_value_3, "Players"))', out)
        self.assertLess(out.index('environment.game'), out.index('method_3'))
        self.assertIn(4, report['reached_instructions'])
        for changed in (replace(code[3], b=2), replace(code[2], b=4), replace(code[2], s=0)):
            bad = list(code)
            bad[3 if changed.pc == 4 else 2] = changed
            result, info = reconstruct_program(program(bad, tuple(PoolRef(i) for i in range(1, 4)), (b'game', b'GetService', b'Players')))
            self.assertIsNone(result)
            self.assertEqual(info['reconstruction_failure']['instruction'], 3)
        # Even an unvisited jump into SPILL forbids instruction fusion.
        with_jump = code + [I(6, 33, target=4)]
        result, info = reconstruct_program(program(with_jump, tuple(PoolRef(i) for i in range(1, 4)), (b'game', b'GetService', b'Players')))
        self.assertIsNone(result)
        self.assertIn('safely consumed', info['failure']['reason'])

    @unittest.skipUnless(os.environ.get('EXF_TRUSTED_LUA'), 'set EXF_TRUSTED_LUA for fixed synthetic Lua execution')
    def test_trusted_scall_preserves_lookup_call_and_one_result(self):
        import subprocess
        code = [I(1, 6, a=5, k=1), I(2, 5, a=6, k=3),
                I(3, 65, a=4, b=5, c=0, s=3, k=2), I(4, 57, a=4, b=1), I(5, 97, a=4)]
        out, report = reconstruct_program(program(code, tuple(PoolRef(i) for i in range(1, 4)),
                                                   (b'game', b'GetService', b'Players')), 'lua52')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        script = '''local make = (function() %s end)()
local events, obj = {}, {}
setmetatable(obj, {__index=function(_, key)
  events[#events+1] = "method:"..key
  return function(self, arg) assert(self==obj and arg=="Players"); events[#events+1]="call"; return 42, 99 end
end})
local env=setmetatable({}, {__index=function(_, key) events[#events+1]="env:"..key; return obj end})
local function pack(...) return {n=select("#",...), ...} end
local result=pack(make(env))
assert(result.n==1 and result[1]==42)
assert(table.concat(events, ",")=="env:game,method:GetService,call")
''' % out
        with tempfile.TemporaryDirectory() as directory:
            file = Path(directory) / 'synthetic.lua'
            file.write_text(script, encoding='utf8')
            run = subprocess.run([os.environ['EXF_TRUSTED_LUA'], str(file)], capture_output=True, timeout=5)
            self.assertEqual(run.returncode, 0, run.stderr)

    def test_table_allocation_and_alias_are_emitted_in_order(self):
        code = [I(1, 14, a=1), I(2, 0, a=2, b=1), I(3, 14, a=1), I(4, 97, a=2)]
        out, report = reconstruct_program(program(code))
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local table_1 = {}', out)
        self.assertIn('local table_3 = {}', out)
        self.assertIn('return table_1', out)
        self.assertLess(out.index('table_1'), out.index('table_3'))
        validate_control_flow(_checked_parse(out), 'lua52')

    def test_entry_capture_is_still_rejected(self):
        parent = P([I(1, 96)], upvalues=((0, 1),))
        out, report = reconstruct_program(multi_program((parent,)))
        self.assertIsNone(out)
        self.assertIn('entry parameters or captures', report['failure']['reason'])

    def test_incomplete_symbolic_branch_preview_never_selects_an_arm(self):
        original = branch_program()
        proto = original.prototypes[0]
        code = list(proto.instructions)
        code[10] = replace(code[10], canonical=171)  # unknown on the true branch
        prog = replace(proto, instructions=tuple(code))
        changed = multi_program((prog,), original.pool)
        output, report = reconstruct_program(changed, 'lua52')
        self.assertIsNone(output)
        self.assertEqual(report['status'], 'unavailable')
        self.assertEqual(report['failure']['instruction'], 11)
        preview = report['partial_prefix']
        self.assertEqual(preview['stopped_before'], 6)
        self.assertFalse(preview['complete'])
        self.assertIn('local call_result = environment.print(text_value)', preview['source'])
        self.assertNotIn('hello did u got the branchss', preview['source'])
        self.assertNotIn('hhmmhmhm', preview['source'])
        self.assertIn('error("UNRESOLVED: incomplete source prefix; do not execute")', preview['source'])
        validate_control_flow(_checked_parse(preview['source']), 'lua52')

    def test_no_progress_does_not_produce_an_empty_preview(self):
        out, report = reconstruct_program(program([I(1, 171), I(2, 96)]))
        self.assertIsNone(out)
        self.assertNotIn('partial_prefix', report)

    def test_attached_multi_prototype_sample_is_static_and_remains_unavailable(self):
        fixture = Path(__file__).parent / 'tests' / 'fixtures' / 'exfuscator_multi_closure.vm.lua'
        output, diagnostic, report = reconstruct(fixture.read_text(encoding='utf8'), target='lua52', input_kind='vm')
        self.assertEqual(report['status'], 'unavailable')
        self.assertEqual(len(report['prototypes']), 2)
        self.assertEqual(report['prototypes'][0]['children'], [2, 3])
        unresolved = report['decoded_cfg']['unresolved_instructions']
        entry = next(x for x in unresolved if x['prototype'] == 0 and x['instruction'] == 15)
        self.assertEqual((entry['canonical'], entry['opid']), (151, 162))
        observation = entry['guarded_handler_observation']
        self.assertEqual((observation['guard_left'], observation['guard_right']), (55762904, 37428343))
        self.assertFalse(observation['guard_taken'])
        self.assertEqual((observation['copy_destination'], observation['copy_source']), (14, 14))
        self.assertIn('remains unresolved', observation['caveat'])
        self.assertTrue(entry['unknown_successors'])
        self.assertEqual(report['failure'], {'reason': 'unsupported reachable operation 151', 'instruction': 15})
        self.assertEqual(report['reconstruction_failure'], {'stage': 'RECONSTRUCTION', 'prototype': 0, 'instruction': 15})
        chain = report['decoded_cfg']['guarded_handler_dispatch_chain']
        self.assertEqual((chain['status'], chain['precondition'], chain['same_key_fill_loop_count']), ('UNRESOLVED', 3, 2))
        self.assertTrue(chain['decoder_slot8_from_fill_table'])
        self.assertTrue(chain['slot8_called_with_instruction'])
        self.assertIn(6, report['reached_instructions'])
        self.assertIn(15, report['reached_instructions'])
        self.assertIn('CALL1 packed arity derived', ' '.join(report['decisions']))
        self.assertIn('rendered capture-free leaf closure', ' '.join(report['decisions']))
        self.assertIn('UNRESOLVED_INSTRUCTION(151, 15)', diagnostic)
        self.assertIn('Source reconstruction unavailable', output)
        self.assertEqual(report['strict_partial_prefix']['stopped_before'], 15)
        self.assertEqual(report['partial_prefix']['stopped_before'], 24)
        self.assertEqual(report['hypothesis_preview']['assumptions'][0]['instruction'], 15)
        self.assertIn('HYPOTHESIS ONLY:', output)
        self.assertFalse(report['partial_prefix']['complete'])
        self.assertIn('local function __exf_reconstructed_prefix(environment)', output)
        self.assertIn('local packed_result_6 = closure_2("Lua")', output)
        self.assertIn('local concat_3 = ("Hello, " .. arg1); return (concat_3 .. "!")', output)
        self.assertNotIn('local concat_4', output)
        self.assertIn('error("UNRESOLVED: incomplete source prefix; do not execute")', output)
        self.assertNotIn('environment_value_6(packed_result_6)', report['strict_partial_prefix']['source'])
        self.assertIn('environment_value_6(packed_result_6)', output)
        validate_control_flow(_checked_parse(output), 'lua52')

    def test_partial_input_source_mode_never_pretends_lift_is_source(self):
        text = 'prototype_0 = function() return 1 end\n'
        out, diag, report = reconstruct(text, target='luau', input_kind='partial')
        self.assertEqual(report['status'], 'unavailable')
        self.assertIn('unavailable', out)
        self.assertIn('prototype_0', diag)
        self.assertNotIn('prototype_0', out)

    def test_cli_default_report_and_optional_diagnostic(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            inp, out = root / 'input.lua', root / 'output.lua'
            inp.write_text('prototype_0 = function() return 1 end\n')
            main([str(inp), '-o', str(out)])
            report = json.loads(Path(str(out) + '.analysis.json').read_text())
            self.assertEqual(report['mode'], 'source')
            self.assertEqual(report['status'], 'unavailable')
            with self.assertRaises(SystemExit):
                main([str(inp), '-o', str(out)])
            legacy = root / 'legacy.lua'
            with self.assertRaises(SystemExit):
                main([str(inp), '-o', str(legacy), '--mode', 'readable'])
            self.assertFalse(legacy.exists())

    @unittest.skipUnless(os.environ.get('EXF_DECOMPILER_SAMPLE'), 'optional public sample not supplied')
    def test_actual_public_sample_statically(self):
        text = Path(os.environ['EXF_DECOMPILER_SAMPLE']).read_text()
        output, diag, report = reconstruct(text, target='luau', input_kind='vm')
        self.assertEqual(report['status'], 'partial_model_reconstructed')
        self.assertIn('local text_value = "hi"', output)
        self.assertIn('local call_result = environment.print(text_value)', output)
        self.assertIn('if call_result ~= "helo" then', output)
        self.assertLess(output.index('"hello did u got the branchss"'), output.index('else'))
        self.assertGreater(output.index('"hhmmhmhm"'), output.index('else'))
        self.assertEqual(output.count('environment.print(text_value)'), 1)
        self.assertEqual(output.count('environment_value_16(text_value)'), 2)
        self.assertNotIn('UNRESOLVED', output)
        self.assertNotIn('prototype_', output)
        self.assertNotIn('goto', output)
        self.assertNotIn('::', output)
        self.assertEqual([x['instruction'] for x in report['decoded_cfg']['unresolved_instructions'] if x['canonical'] >= 114],
                         [61, 64, 67, 70, 73])
        self.assertIn('UNRESOLVED_INSTRUCTION(171, 61)', diag)
        validate_control_flow(_checked_parse(output), 'luau')


if __name__ == '__main__':
    unittest.main()
