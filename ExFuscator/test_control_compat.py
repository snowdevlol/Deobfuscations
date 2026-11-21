"""Static control-flow and target regressions; no Lua/Luau is executed."""
from pathlib import Path
import os
import re
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
import io
from types import SimpleNamespace
from unittest.mock import patch

from cleanup import _checked_parse, validate_control_flow
from decompile import lift, main
from exfuscator import Unsupported
from structure import HEADER, SAFETY_BARRIER, structure, structure_cleaned, report_text
from vm_instructions import Instruction, DecodedPrototype

FIXTURES = Path(__file__).resolve().parent / 'tests' / 'fixtures'


def instruction(pc, op, a=0, target=None):
    return Instruction(pc, op, op + 1, a, 0, 0, 0, 0, target)


def program(code, flat=()):
    proto = DecodedPrototype((0, 0, 0, 0, 20, 0, 0, len(code), len(flat)),
                             (), (), (), tuple(code), flat)
    return SimpleNamespace(prototypes=(proto,), pool=())


def validate(text, target='lua52'):
    validate_control_flow(_checked_parse(text), target)


class CompatibilityTests(unittest.TestCase):
    def test_forward_backward_and_nested_legal_jumps(self):
        for source in ('goto later\n::later::\nprint(1)',
                       '::again::\nif x then goto again end',
                       '::a::\ndo local x=1; if x then goto a end end',
                       'do goto outer end\n::outer::\nprint(1)',
                       'do ::same:: end\n::same::\nprint(1)',
                       '::same::\nlocal function f() ::same:: goto same end'):
            with self.subTest(source=source):
                validate(source)

    def test_missing_duplicate_invisible_and_scope_crossing_fail_closed(self):
        cases = ['goto missing', '::a::\n::a::',
                 '::a::\ndo ::a:: end',
                 'goto inside\ndo ::inside:: end',
                 'local function f() goto outer end\n::outer::',
                 'goto target\nlocal x=1\n::target::\nprint(x)',
                 'do goto target end\nlocal x=1\n::target::\nprint(x)',
                 'goto inside\nfor i=1,2 do ::inside:: print(i) end',
                 'break', 'while true do local function f() break end end']
        for source in cases:
            with self.subTest(source=source), self.assertRaises(Unsupported):
                validate(source)

    def test_loops_scopes_closures_and_comments(self):
        source = '''local x = 0
while x < 3 do
  ::again::
  local function closure() return x end
  if closure() then break else goto again end
end
repeat x = x + 1 until x > 1
for i = 1, 3 do if i == 2 then break end end
for k, v in pairs({}) do if k then break end end
local s = "goto missing ::a::"
-- goto missing
'''
        validate(source)
        with self.assertRaises(Unsupported):
            validate(source, 'luau')
        for target in ('lua51', 'luau'):
            validate('while true do if x then break end end', target)
            with self.assertRaises(Unsupported):
                validate('goto a\n::a::', target)
        for target in ('lua51', 'lua52', 'luau'):
            with self.assertRaises(Unsupported):
                validate('local x = a & b', target)
        validate('local x = a & b', 'lua53')
        validate('local x = a & b', 'lua54')
        for source, target in ((r'local x = "\x61"', 'lua51'),
                               (r'local x = "\z  a"', 'lua51'),
                               (r'local x = "\u{61}"', 'lua52')):
            with self.subTest(source=source, target=target), self.assertRaises(Unsupported):
                validate(source, target)
        validate(r'local x = "\\x61"', 'lua51')
        with self.assertRaises(Unsupported):
            validate('local function f() return ... end')
        validate('local function f(...) return ... end')
        with self.assertRaises(Unsupported):
            validate('local function f(...) return function() return ... end end')

    def test_structure_luau_fixture_and_unstructured_rejection(self):
        # This fixture is synthetic and user-shaped, not the original lift.
        fixture = (FIXTURES / 'control_flow_branch.partial.lua').read_text(encoding='utf8')
        result, stats = structure_cleaned(fixture, target='luau')
        self.assertTrue(result.startswith(HEADER + SAFETY_BARRIER))
        self.assertIn('if print(text_value) == "helo" then', result)
        self.assertEqual(stats['dispatcher_diamond_joins_recovered'], 1)
        validate(result, 'luau')
        with self.assertRaises(Unsupported):
            structure_cleaned('local prototype_0\nprototype_0 = function()\n::a::\ngoto a\nend\n',
                              target='luau', no_loops2=True)

    def test_unresolved_regions_and_report_are_preserved(self):
        text = '''local UNRESOLVED_ENV, UNRESOLVED_UPVALUES, UNRESOLVED_CLOSURE
local prototype_0, prototype_1
prototype_0 = function()
  local r1, r2
  error("UNRESOLVED: DECOY_114 at instruction 1")
  r1 = UNRESOLVED_ENV["print"] -- UNRESOLVED environment lookup
  r2 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding
  r1 = UNRESOLVED_CLOSURE(prototype_1) -- UNRESOLVED captured bindings and closure identity
  error("UNRESOLVED: unverified control-flow edge at instruction 5")
  do return r1 end
end
prototype_1 = function() do return end end
'''
        result, stats, cleanup_report = structure(text, no_strip_comments=True, no_names=True)
        self.assertTrue(result.startswith(HEADER + SAFETY_BARRIER))
        for marker in ('DECOY_114 at instruction 1', 'UNRESOLVED_ENV.print',
                       'UNRESOLVED_UPVALUES[1]', 'UNRESOLVED_CLOSURE(prototype_1)',
                       'unverified control-flow edge', 'do return r1 end'):
            self.assertIn(marker, result)
        self.assertEqual(cleanup_report['decoys_removed'], 0)
        self.assertEqual(cleanup_report['placeholders_resolved'], 0)
        report = report_text(result, stats)
        for name in ('environment', 'runtime guards', 'unsupported operations', 'upvalues', 'control-flow edges', 'closures'):
            self.assertRegex(report, r'Remaining ' + name + r': lines=\d')

    def test_unknown_region_after_goto_is_not_deleted_as_proven_dead(self):
        text = '''local prototype_0
prototype_0 = function()
  local r1
  goto pc_2
  r1 = UNRESOLVED_ENV["x"] -- UNRESOLVED environment lookup
  ::pc_2::
  do return end
end
'''
        output, _, report = structure(text, no_fold=True, no_names=True, no_strip_comments=True)
        self.assertIn('UNRESOLVED_ENV.x', output)
        self.assertIn('goto pc_2', output)
        self.assertEqual(report['unreachable_statements_removed'], 0)
        validate(output)

    def test_target_compilers_only_compile_synthetic_output_when_available(self):
        lua_checker = os.environ.get('EXF_LUA_SYNTAX_CHECKER')
        luau_compiler = os.environ.get('EXF_LUAU_COMPILER')
        if not lua_checker or not luau_compiler:
            self.skipTest('optional Lua and Luau syntax compilers not configured')
        fixture = (FIXTURES / 'control_flow_branch.partial.lua').read_text(encoding='utf8')
        result, _ = structure_cleaned(fixture, target='luau')
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'synthetic.luau'
            path.write_text(result, encoding='utf8')
            for command in ([lua_checker, str(path)], [luau_compiler, '--null', str(path)]):
                compiled = subprocess.run(command, capture_output=True, timeout=15)
                self.assertEqual(compiled.returncode, 0, compiled.stderr.decode(errors='replace'))

    def test_native_lua_scope_checks_without_executing(self):
        lua51 = os.environ.get('EXF_LUA51_SYNTAX_CHECKER')
        lua52 = os.environ.get('EXF_LUA52_SYNTAX_CHECKER')
        if not lua51 or not lua52:
            self.skipTest('optional native Lua 5.1/5.2 syntax checkers not configured')
        cases = [('goto a\n::a::\nprint(1)', True),
                 ('::a::\nif x then goto a end', True),
                 ('goto a\nlocal x=1\n::a::\nprint(x)', False),
                 ('goto a\ndo ::a:: print(1) end', False),
                 ('local function f() goto a end\n::a::', False)]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'synthetic.lua'
            for source, accepted in cases:
                with self.subTest(source=source):
                    path.write_text(source, encoding='utf8')
                    result = subprocess.run([lua52, str(path)], capture_output=True, timeout=15)
                    self.assertEqual(result.returncode == 0, accepted, result.stderr.decode(errors='replace'))
                    if accepted:
                        validate(source)
                    else:
                        with self.assertRaises(Unsupported):
                            validate(source)
            # Lua 5.2 allows a shadowed outer label while Lua 5.4 rejects it;
            # the shared validator intentionally rejects this ambiguous subset.
            shadowed = '::a::\ndo ::a:: print(1) end'
            path.write_text(shadowed, encoding='utf8')
            self.assertEqual(subprocess.run([lua52, str(path)], capture_output=True, timeout=15).returncode, 0)
            with self.assertRaises(Unsupported):
                validate(shadowed)
            path.write_text('goto a\n::a::\nprint(1)', encoding='utf8')
            self.assertNotEqual(subprocess.run([lua51, str(path)], capture_output=True, timeout=15).returncode, 0)

    def test_cleanup_cli_preserves_unknowns_and_adds_barrier(self):
        from cleanup import main as cleanup_main
        text = '''local prototype_0
prototype_0 = function()
  local r1
  error("UNRESOLVED: DECOY_114 at instruction 1")
  r1 = UNRESOLVED_ENV["print"] -- UNRESOLVED environment lookup
  do return r1 end
end
'''
        with tempfile.TemporaryDirectory() as tmp:
            source, output = Path(tmp) / 'partial.lua', Path(tmp) / 'clean.lua'
            source.write_text(text, encoding='utf8')
            with redirect_stdout(io.StringIO()):
                cleanup_main([str(source), '-o', str(output)])
            result = output.read_text(encoding='utf8')
            self.assertIn(SAFETY_BARRIER, result)
            self.assertIn('UNRESOLVED: DECOY_114', result)
            self.assertIn('UNRESOLVED_ENV', result)
            self.assertNotIn('prototype_0(...)', result)
            validate(result)

    def test_cli_keeps_independent_unresolved_operation(self):
        p = program([instruction(1, 114), instruction(2, 4, a=1), instruction(3, 97, a=1)])
        with tempfile.TemporaryDirectory() as temp:
            src, out = Path(temp) / 'in.lua', Path(temp) / 'out.lua'
            src.write_text('stub', encoding='utf8')
            with patch('decompile.decode', return_value=p), redirect_stdout(io.StringIO()):
                main([str(src), '-o', str(out)])
            result = out.read_text(encoding='utf8')
            self.assertIn('UNRESOLVED: OPCODE_114 at instruction 1', result)
            self.assertIn('UNRESOLVED_INSTRUCTION(114, 1)', result)
            self.assertIn('r1 = 0', result)
            self.assertIn('unsupported_opcode_or_operands=1', result)
            self.assertIn(SAFETY_BARRIER, result)

    def test_cli_target_rejects_remaining_edges_without_writing_file(self):
        p = program([instruction(1, 33, target=1)])
        with tempfile.TemporaryDirectory() as temp:
            src, out = Path(temp) / 'in.lua', Path(temp) / 'out.luau'
            src.write_text('stub', encoding='utf8')
            with patch('decompile.decode', return_value=p), redirect_stdout(io.StringIO()):
                with self.assertRaises(SystemExit):
                    main([str(src), '-o', str(out), '--target', 'luau', '--no-linear'])
            self.assertFalse(out.exists())


class LiftEdgeTests(unittest.TestCase):
    def test_out_of_range_or_missing_edge_is_marked_not_invalid_goto(self):
        for target in (None, -1, 0, 9):
            with self.subTest(target=target):
                source, count = lift(program([instruction(1, 33, target=target), instruction(2, 96)]))
                self.assertIn('UNRESOLVED: unverified control-flow edge at instruction 1', source)
                self.assertIn('control_flow_edge=1', source)
                self.assertEqual(count, 1)
                self.assertNotRegex(source, r'goto\s+pc_')
                validate(source)

    def test_dynamic_state_edge_is_explicit_when_not_proven(self):
        source, count = lift(program([instruction(1, 111), instruction(2, 96)]))
        self.assertIn('unverified control-flow edge', source)
        self.assertIn('control_flow_edge=1', source)
        self.assertEqual(count, 1)
        validate(source)

    def test_independent_unsupported_instruction_keeps_other_blocks(self):
        code = [instruction(1, 33, target=3), instruction(2, 114),
                instruction(3, 4, a=1), instruction(4, 97, a=1)]
        source, count = lift(program(code))
        self.assertEqual(count, 1)
        self.assertIn('unsupported_opcode_or_operands=1', source)
        self.assertNotIn('Block order follows decoded edges only', source)
        self.assertIn('r1 = 0', source)
        self.assertIn('do return r1 end', source)
        self.assertIn('goto pc_3', source)
        validate(source)

    def test_unknown_handler_does_not_imply_cfg_block_order(self):
        for opcode in (59, 114):
            code = [instruction(1, 33, target=4), instruction(2, opcode),
                    instruction(3, 97, a=1), instruction(4, 4, a=1),
                    instruction(5, 33, target=3)]
            source, _ = lift(program(code), detailed=True)
            self.assertNotIn('Block order follows decoded edges only', source)
            self.assertLess(source.index('instruction 2'), source.index('::pc_3::'))
            self.assertIn('goto pc_4', source)
            validate(source)

    def test_block_order_preserves_each_original_transition(self):
        # Static CFG check against the explicitly trusted instruction fixture:
        # conditional 1 -> {2,5}; 3 -> 8; 6 -> 8; fallthrough 4 -> 5, 7 -> 8.
        code = [instruction(1, 40, a=1, target=5), instruction(2, 4, a=2),
                instruction(3, 33, target=8), instruction(4, 4, a=2),
                instruction(5, 4, a=2), instruction(6, 33, target=8),
                instruction(7, 4, a=2), instruction(8, 97, a=2)]
        source, _ = lift(program(code))
        self.assertRegex(source, r'if not r1 then goto pc_5 end')
        self.assertEqual(source.count('goto pc_8'), 3)  # two explicit, one fallthrough
        self.assertIn('goto pc_5 -- original fallthrough', source)
        self.assertEqual(source.count('::pc_8::'), 1)
        validate(source)


if __name__ == '__main__':
    unittest.main()
