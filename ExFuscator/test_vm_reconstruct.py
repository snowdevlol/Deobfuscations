"""Control-flow reconstruction tests. Only fixed synthetic Lua is executed."""
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

import decompile
from decompile import lift
from exfuscator import _parse
from vm_constants import PoolRef
from vm_instructions import DecodedPrototype, Instruction, OP_NAMES, decode


def I(pc, op, a=0, b=0, c=0, s=0, k=0, target=None):
    return Instruction(pc, op, op + 1, a, b, c, s, k, target)


def proto(code, params=0, vararg=0, constants=(), upvalues=(), flat=()):
    return DecodedPrototype((params, vararg, 0, 0, 255, len(constants), len(upvalues), len(code), len(flat)),
                            upvalues, constants, (), tuple(code), flat)


def program(*prototypes, pool=()):
    return SimpleNamespace(prototypes=prototypes, pool=pool)


def trusted_runtime(source):
    # This helper must only receive output lifted from fixed synthetic Programs
    # defined in this test module; never pass input or output from users.
    from lupa.lua52 import LuaRuntime
    source = source.replace('error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
    return LuaRuntime(unpack_returned_tuples=True), source


class ReconstructionTests(unittest.TestCase):
    def test_clean_literal_global_calls_and_effect_order(self):
        # Synthetic input only: global lookups and calls remain observable and
        # in order. No user-provided Lua or lifted external input is executed.
        p = proto([I(1, 6, a=3, k=1), I(2, 5, a=4, k=2),
                   I(3, 4, a=5, s=7), I(4, 94, a=3, b=1),
                   I(5, 6, a=1, k=3), I(6, 50, a=1, b=1, c=1), I(7, 96)],
                  constants=(PoolRef(1), PoolRef(2), PoolRef(3)))
        obj = program(p, pool=(b'print', b'hello', b'finish'))
        clean, unknown = lift(obj)
        self.assertEqual(unknown, 2)
        self.assertIn('UNRESOLVED_ENV["print"]("hello", 7)', clean)
        self.assertIn('UNRESOLVED_ENV["finish"]()', clean)
        self.assertNotIn('local r1', clean)
        original = decompile._clean_literal_calls
        try:
            decompile._clean_literal_calls = lambda *_: None
            baseline, old_unknown = lift(obj)
        finally:
            decompile._clean_literal_calls = original
        self.assertEqual(unknown, old_unknown)
        _parse(clean)
        try:
            runtime, clean = trusted_runtime(clean)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        _, baseline = trusted_runtime(baseline)
        fixture = '''
          local events={}
          UNRESOLVED_ENV=setmetatable({}, {__index=function(_,key)
            events[#events+1]='lookup:'..key
            return function(...)
              local args={...}
              events[#events+1]='call:'..key..':'..#args..':'..tostring(args[1])
            end
          end})
        '''
        ending = '\nprototype_0()\nreturn table.concat(events, ",")'
        expected = runtime.execute(baseline + fixture + ending)
        self.assertEqual(runtime.execute(clean + fixture + ending), expected)
        self.assertEqual(expected, 'lookup:print,call:print:2:hello,lookup:finish,call:finish:0:nil')

    def test_clean_calls_decline_unproven_control_and_effects(self):
        base = [I(1, 6, a=1, k=1), I(2, 5, a=2, k=2),
                I(3, 93, a=1, b=1), I(4, 96)]
        constants = (PoolRef(1), PoolRef(2))
        pool = (b'print', b'hello')
        self.assertIsNotNone(decompile._clean_literal_calls(proto(base, constants=constants), pool))
        variations = [
            proto(base, params=1, constants=constants),
            proto(base, upvalues=((0, 1),), constants=constants),
            proto(base, flat=((1, 2),), constants=constants),
            proto([base[0], I(2, 114), base[2], base[3]], constants=constants),
            proto([base[0], I(2, 5, a=3, k=2), base[2], base[3]], constants=constants),
            proto([base[0], base[1], I(3, 93, a=1, b=2), base[3]], constants=constants),
            proto([base[0], base[1], I(3, 93, a=1, b=0), base[3]], constants=constants),
            proto([base[0], base[1], base[2], I(4, 97, a=2)], constants=constants),
            proto([base[0], I(2, 5, a=2, k=9), base[2], base[3]], constants=constants),
        ]
        for p in variations:
            with self.subTest(p=p):
                self.assertIsNone(decompile._clean_literal_calls(p, pool))
        altered = [base[0], base[1], base[2], base[3], I(5, 33, target=2)]
        self.assertIsNone(decompile._clean_literal_calls(proto(altered, constants=constants), pool))

    def test_step_one_loop_reconstructed_without_eliminating_effects(self):
        p = proto([I(1, 4, a=5, s=0), I(2, 109, a=1, target=4),
                   I(3, 18, a=5, b=5, c=4), I(4, 110, a=1, target=3),
                   I(5, 97, a=5)], params=2)
        source, unknown = lift(program(p))
        self.assertEqual(unknown, 0)
        self.assertIn('while true do', source)
        self.assertIn('reconstructed step-one VM loop', source)
        self.assertNotIn('goto pc_4', source)
        _parse(source)
        try:
            runtime, trusted = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        original = decompile._reconstruct
        try:
            decompile._reconstruct = lambda _p, rendered, _reg, _pool: rendered
            baseline, _ = lift(program(p))
        finally:
            decompile._reconstruct = original
        _, baseline = trusted_runtime(baseline)
        reference = runtime.execute(baseline + '\nreturn prototype_0')
        reconstructed = runtime.execute(trusted + '\nreturn prototype_0')
        for start, limit in [(1, 5), (4, 2), (-2, 2), (2, 2), (0, 0)]:
            with self.subTest(start=start, limit=limit):
                self.assertEqual(reference(start, limit), reconstructed(start, limit))

    def test_decoded_block_layout_keeps_all_blocks_and_fallthroughs(self):
        # Deliberately scrambled, with an unreachable block and shared targets.
        p = proto([I(1, 40, a=1, target=5), I(2, 4, a=2, s=10),
                   I(3, 33, target=8), I(4, 4, a=2, s=99),
                   I(5, 4, a=2, s=20), I(6, 33, target=8),
                   I(7, 4, a=2, s=77), I(8, 97, a=2)], params=1)
        source, unknown = lift(program(p))
        self.assertEqual(unknown, 0)
        self.assertIn('Block order follows decoded edges only', source)
        self.assertLess(source.index('::pc_8::'), source.index('::pc_5::'))
        self.assertIn('goto pc_5 -- original fallthrough', source)
        for value in (10, 20, 77, 99):
            self.assertEqual(source.count(f'r2 = {value}'), 1)
        _parse(source)
        try:
            runtime, actual = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        original = decompile._reading_order
        try:
            decompile._reading_order = lambda _p, _r: None
            baseline, _ = lift(program(p))
        finally:
            decompile._reading_order = original
        _, baseline = trusted_runtime(baseline)
        expected = runtime.execute(baseline + '\nreturn prototype_0')
        actual = runtime.execute(actual + '\nreturn prototype_0')
        for value in (None, False, True, 0, 'text'):
            with self.subTest(value=value): self.assertEqual(actual(value), expected(value))
        self.assertEqual(actual(False), 20)
        self.assertEqual(actual(True), 10)

    def test_block_order_preserves_end_fallthrough(self):
        p = proto([I(1, 33, target=3), I(2, 4, a=1, s=2), I(3, 4, a=1, s=3)])
        source, _ = lift(program(p))
        self.assertIn('goto pc_4 -- original fallthrough', source)
        self.assertIn('goto pc_3 -- original fallthrough', source)
        self.assertIn('::pc_4::', source)
        _parse(source)
        try:
            runtime, trusted = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        self.assertIsNone(runtime.execute(trusted + '\nreturn prototype_0()'))

    @unittest.skipUnless(os.getenv('EXF_SAMPLE_DIR'), 'external samples not supplied')
    def test_reference_block_layout_preserves_all_statements_statically(self):
        from collections import Counter
        path = Path(os.environ['EXF_SAMPLE_DIR']) / 'examples/user_sample_v52_obfuscated.lua'
        decoded = decode(path.read_text())  # parse/decode only; never execute sample or output
        ordered, n = lift(decoded)
        original = decompile._reading_order
        try:
            decompile._reading_order = lambda _p, _r: None
            linear, old_n = lift(decoded)
        finally:
            decompile._reading_order = original
        def lines(text):
            return Counter(line for line in text.splitlines()
                           if not re.fullmatch(r'\s*::pc_\d+::', line)
                           and '-- original fallthrough' not in line
                           and '-- Block order follows decoded edges only' not in line)
        self.assertEqual(n, old_n)
        self.assertEqual(lines(ordered), lines(linear))
        self.assertGreater(ordered.count('-- Block order follows decoded edges only'), 0)
        self.assertIn('UNRESOLVED_CLOSURE(prototype_', ordered)
        _parse(ordered)

    def test_block_order_keeps_unknowns_and_declines_dynamic_dispatch(self):
        code = [I(1, 33, target=4), I(2, 114, a=2, b=3), I(3, 97, a=1),
                I(4, 4, a=1, s=1), I(5, 33, target=3)]
        source, unknown = lift(program(proto(code)), detailed=True)
        self.assertEqual(unknown, 1)
        self.assertNotIn('Block order follows decoded edges only', source)
        self.assertIn('UNRESOLVED: OPCODE_114 at instruction 2', source)
        self.assertEqual(source.count('UNRESOLVED: OPCODE_114 at instruction 2'), 1)
        self.assertIn('decoded opid=115 a=2 b=3', source)
        _parse(source)
        for ins in (I(6, 63), I(6, 111, s=2)):
            other, _ = lift(program(proto(code + [ins], flat=((2, 3),))))
            self.assertNotIn('Block order follows decoded edges only', other)

    def test_if_else_diamond_matches_trusted_control_flow(self):
        p = proto([I(1, 40, a=1, target=5),
                   I(2, 4, a=4, s=10), I(3, 82, a=4, b=4, s=2), I(4, 33, target=7),
                   I(5, 4, a=4, s=20), I(6, 82, a=4, b=4, s=3), I(7, 97, a=4)], params=1)
        source, unknown = lift(program(p))
        self.assertEqual(unknown, 0)
        self.assertIn('if not r1 then', source)
        self.assertIn('end -- reconstructed VM branch', source)
        self.assertNotIn('goto pc_5', source)
        _parse(source)
        try:
            runtime, candidate = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        original = decompile._reconstruct
        try:
            decompile._reconstruct = lambda _p, rendered, _reg, _pool: rendered
            baseline, _ = lift(program(p))
        finally:
            decompile._reconstruct = original
        _, baseline = trusted_runtime(baseline)
        expected = runtime.execute(baseline + '\nreturn prototype_0')
        actual = runtime.execute(candidate + '\nreturn prototype_0')
        for value in (None, False, True, 0, 'text'):
            with self.subTest(value=value): self.assertEqual(actual(value), expected(value))
        self.assertEqual(actual(False), 23)
        self.assertEqual(actual(0), 12)  # Lua zero is truthy

    def test_if_else_keeps_comparison_metamethod_and_rejects_other_entries(self):
        base = [I(1, 36, a=1, b=2, target=5),
                I(2, 4, a=4, s=10), I(3, 4, a=5, s=11), I(4, 33, target=7),
                I(5, 4, a=4, s=20), I(6, 4, a=5, s=21), I(7, 97, a=4)]
        source, _ = lift(program(proto(base, params=2)))
        self.assertIn('if r1 < r2 then', source)
        try:
            runtime, candidate = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        self.assertEqual(runtime.execute(candidate + '''
          local count=0
          local meta={__lt=function(a,b) count=count+1; return a.n<b.n end}
          local a=setmetatable({n=1},meta)
          local b=setmetatable({n=2},meta)
          local result=prototype_0(a,b)
          return result,count
        '''), (20, 1))
        for target in (2, 3, 4, 5, 6):
            with self.subTest(target=target):
                code = base + [I(8, 33, target=target)]
                other, _ = lift(program(proto(code, params=2)))
                self.assertNotIn('reconstructed VM branch', other)
        decoy, _ = lift(program(proto(base + [I(8, 114)], params=2)))
        self.assertNotIn('reconstructed VM branch', decoy)
        unknown_body = list(base)
        unknown_body[1] = I(2, 6, a=4, k=1)
        text, _ = lift(program(proto(unknown_body, params=2, constants=(1,))))
        self.assertNotIn('reconstructed VM branch', text)

    def test_self_order_and_register_overlap_on_trusted_fixture(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        for source_reg in (1, 2, 3):
            with self.subTest(source_reg=source_reg):
                p = proto([I(1, 16, a=1, b=source_reg, k=1), I(2, 53, a=1, b=3)],
                          params=3, constants=(PoolRef(1),))
                candidate, _ = lift(program(p, pool=(b'm',)))
                self.assertIn(f'r2 = r{source_reg}; r1 = r{source_reg}["m"]', candidate)
                runtime, candidate = trusted_runtime(candidate)
                self.assertEqual(runtime.execute(candidate + f'''
                  local count=0
                  local object=setmetatable({{}}, {{__index=function(t,k)
                    count=count+1; return k .. "ethod"
                  end}})
                  local args={{false, false, false}}; args[{source_reg}]=object
                  local method, self=prototype_0(args[1],args[2],args[3])
                  return method, self==object, count
                '''), ('method', True, 1))

    def test_reconstruction_rejects_other_incoming_edges_decoys_and_dynamic_dispatch(self):
        base = [I(1, 109, a=1, target=3), I(2, 0, a=5, b=4), I(3, 110, a=1, target=2), I(4, 96)]
        variants = [
            (base + [I(5, 33, target=2)], ()),
            (base + [I(5, 33, target=3)], ()),
            (base + [I(5, 114)], ()),
            (base + [I(5, 63)], ((42, 4),)),
            (base, ((42, 2),)),
            ([base[0], I(2, 6, a=5, k=1), *base[2:]], ()),
            ([base[0], I(2, 85, a=5, k=1, target=4), *base[2:]], ()),
        ]
        for code, flat in variants:
            with self.subTest(code=code, flat=flat):
                source, _ = lift(program(proto(code, params=2, constants=(1,), flat=flat)))
                self.assertNotIn('reconstructed step-one VM loop', source)
                self.assertIn('goto pc_3', source)

    def test_call_and_vararg_spill_fusion_is_single_entry_only(self):
        call = [I(1, 93, a=1, b=0), I(2, 57, a=1, b=3), I(3, 53, a=1, b=4)]
        source, unknown = lift(program(proto(call, params=2)))
        self.assertIn('r1, r2, r3 = r1(r2) -- reconstructed fixed results', source)
        self.assertEqual(unknown, 0)
        self.assertNotIn('UNRESOLVED_UNPACK(r1, 3)', source)
        for code, flat in [
            (call + [I(4, 33, target=2)], ()),
            (call + [I(4, 114)], ()),
            (call, ((23, 2),)),
            ([call[0], I(2, 57, a=1, b=0), call[2]], ()),
            ([call[0], I(2, 57, a=2, b=3), call[2]], ()),
        ]:
            with self.subTest(code=code, flat=flat):
                text, _ = lift(program(proto(code, params=2, flat=flat)))
                self.assertNotIn('reconstructed fixed results', text)
                self.assertIn('UNRESOLVED_PACK', text)
        vararg = proto([I(1, 55, a=2, b=0), I(2, 57, a=2, b=3), I(3, 53, a=2, b=4)], vararg=1)
        vararg_text, unresolved = lift(program(vararg))
        self.assertEqual(unresolved, 0)
        self.assertIn('r2, r3, r4 = ... -- reconstructed fixed results', vararg_text)
        try:
            runtime, trusted = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        actual = runtime.execute(trusted + '''
          local n=0
          local function f(x) n=n+1; return x,nil,x+1 end
          local a,b,c=prototype_0(f,42)
          return a,b,c,n
        ''')
        self.assertEqual(actual, (42, None, 43, 1))
        _, trusted_vararg = trusted_runtime(vararg_text)
        self.assertEqual(runtime.execute(trusted_vararg + '\nreturn prototype_0(9, nil, 11)'), (9, None, 11))
        self.assertEqual(runtime.execute(trusted_vararg + '\nreturn prototype_0(9)'), (9, None, None))
        fixed_vararg = proto([I(1, 55, a=2, b=4), I(2, 53, a=2, b=4)], vararg=1)
        fixed, unresolved = lift(program(fixed_vararg))
        self.assertEqual(unresolved, 0)
        self.assertIn('r2, r3, r4 = ...', fixed)
        _, fixed = trusted_runtime(fixed)
        self.assertEqual(runtime.execute(fixed + '\nreturn prototype_0(1, nil, 3, 4)'), (1, None, 3))
        self.assertEqual(runtime.execute(fixed + '\nreturn prototype_0()'), (None, None, None))

    def test_fusion_discovers_all_input_registers_before_declarations(self):
        p = proto([I(1, 50, a=10, b=4, c=0), I(2, 57, a=10, b=1), I(3, 97, a=10)])
        source, unknown = lift(program(p))
        self.assertEqual(unknown, 0)
        self.assertIn('local r10, r11, r12, r13', source)
        self.assertIn('r10 = r10(r11, r12, r13) -- reconstructed fixed results', source)
        _parse(source)
        large = proto([I(1, 50, a=10, b=172, c=0), I(2, 57, a=10, b=1), I(3, 97, a=10)])
        source, _ = lift(program(large))
        self.assertIn('local r = {}', source)
        self.assertIn('r[10] = r[10](r[11]', source)
        self.assertIn('r[181]) -- reconstructed fixed results', source)
        _parse(source)

    def test_generic_iterator_and_signed_numeric_loop_trusted_programs(self):
        numeric = proto([I(1, 4, a=5, s=0), I(2, 60, a=1, target=4),
                         I(3, 18, a=5, b=5, c=4), I(4, 61, a=1, target=3), I(5, 97, a=5)], params=3)
        iterator = proto([I(1, 62, a=1, c=2, target=3), I(2, 53, a=4, b=3), I(3, 96)], params=3)
        source, unknown = lift(program(numeric, iterator))
        self.assertEqual(unknown, 1)  # error function binding is not recovered
        self.assertIn('UNRESOLVED_ERROR("for step is zero")', source)
        _parse(source)
        try:
            runtime, trusted = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        trusted = trusted.replace('local UNRESOLVED_PACK, UNRESOLVED_UNPACK = nil, nil',
                                  'UNRESOLVED_ERROR = error\nlocal UNRESOLVED_PACK, UNRESOLVED_UNPACK = nil, nil')
        values = runtime.execute(trusted + '''
          local function it(state, control) if control == nil then return state, nil end end
          local n = select('#', prototype_1(it, 7, 1))
          local a,b = prototype_1(it, 7, nil)
          local ok = pcall(prototype_0, 1, 5, 0)
          return prototype_0(1,5,2), prototype_0(5,1,-2), prototype_0(1,5,-2), a,b,n,ok
        ''')
        self.assertEqual(values, (9, 9, 0, 7, None, 0, False))

    @unittest.skipUnless(os.getenv('EXF_COMPILER'), 'independent compiler not supplied')
    def test_loop_and_capture_operands_against_compiler_ir(self):
        # The compiler sees trusted source only; generated Lua is parsed, never run.
        text = '''local cap=2
        local function calc(n,step,...)
          local t={1,2,3}; local s=0
          for i=1,n,step do s=s+i end
          for k,v in ipairs(t) do s=s+v end
          cap=s; local a,b=...; return cap,a,b
        end
        print(calc(4,2,8,9))
        '''
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'input.lua').write_text(text)
            result = subprocess.run([os.environ['EXF_COMPILER'], str(root / 'input.lua'), '--seed', '1431',
                '--preset', 'light', '--no-flatten', '--no-opaque', '--no-deadcode', '--no-proxies',
                '--no-strings', '--no-numbers', '-o', str(root / 'output.lua'), '-q'],
                cwd=root, env=dict(os.environ, EXF_DUMP_IR2='1'), check=True, capture_output=True, text=True, timeout=30)
            decoded = decode((root / 'output.lua').read_text())
            index, seen = None, set()
            for line in result.stderr.splitlines():
                header = re.fullmatch(r'== proto (\d+) params=\d+ vararg=\d+ nregs=\d+', line)
                if header:
                    index = int(header[1]); continue
                match = re.fullmatch(r'  \[(\d+)\] (\w+) a=(-?\d+) b=(-?\d+) c=(-?\d+) s=(-?\d+) k=(-?\d+)(?: -> (\d+))?', line)
                if not match: continue
                pc, name, a, b, c, _, _, target = match.groups()
                if name not in {'FORPREP', 'FORLOOP', 'TFOR', 'GETUPVAL', 'SETUPVAL', 'VARARG'}: continue
                ins = decoded.prototypes[index].instructions[int(pc)]
                self.assertEqual(OP_NAMES[ins.canonical], name)
                self.assertEqual(ins.a, int(a))
                if name in {'GETUPVAL', 'SETUPVAL', 'VARARG'}: self.assertEqual(ins.b, int(b))
                if name == 'TFOR': self.assertEqual(ins.c, int(c))
                if target is not None: self.assertEqual(ins.jump_target, int(target) + 1)
                seen.add(name)
            self.assertEqual(seen, {'FORPREP', 'FORLOOP', 'TFOR', 'GETUPVAL', 'SETUPVAL', 'VARARG'})
            source, _ = lift(decoded)
            self.assertIn('UNRESOLVED captured binding', source)
            self.assertIn('UNRESOLVED_ERROR', source)
            _parse(source)

    @unittest.skipUnless(os.getenv('EXF_COMPILER'), 'independent compiler not supplied')
    def test_scall_operands_and_method_names_against_compiler_ir(self):
        # Static inspection only; compiler input is trusted and generated Lua is not run.
        text = '''local function demo(s,...)
          local first=s:sub(1,2)
          local second=s:gsub('a','b')
          print(first,second,...)
          return s:find('z')
        end
        print(demo('abc',9))'''
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'input.lua').write_text(text)
            result = subprocess.run([os.environ['EXF_COMPILER'], str(root / 'input.lua'), '--seed', '4321',
                '--preset', 'light', '--no-flatten', '--no-opaque', '--no-deadcode', '--no-proxies',
                '--no-strings', '--no-numbers', '-o', str(root / 'output.lua'), '-q'],
                cwd=root, env=dict(os.environ, EXF_DUMP_IR2='1'), check=True, capture_output=True, text=True, timeout=30)
            decoded = decode((root / 'output.lua').read_text())
            constants, index, seen = {}, None, set()
            for line in result.stderr.splitlines():
                header = re.fullmatch(r'== proto (\d+) params=\d+ vararg=\d+ nregs=\d+', line)
                if header:
                    index = int(header[1]); constants[index] = {}; continue
                constant = re.fullmatch(r'  k\[(\d+)\] str "([^"\\\\]*)"', line)
                if constant:
                    constants[index][int(constant[1])] = constant[2].encode(); continue
                match = re.fullmatch(r'  \[(\d+)\] SCALL a=(\d+) b=(\d+) c=(\d+) s=(\d+) k=(\d+)', line)
                if not match: continue
                pc, a, b, c, s, k = map(int, match.groups())
                ins = decoded.prototypes[index].instructions[pc]
                self.assertEqual(OP_NAMES[ins.canonical], 'SCALL')
                self.assertEqual((ins.a, ins.b, ins.c, ins.s), (a, b, c, s))
                value = decoded.prototypes[index].constants[ins.k - 1]
                self.assertIsInstance(value, PoolRef)
                self.assertEqual(decoded.pool[value.index - 1], constants[index][k])
                seen.add(constants[index][k])
            self.assertEqual(seen, {b'sub', b'gsub'})
            lifted, _ = lift(decoded)
            self.assertIn('UNRESOLVED_PACK', lifted)
            self.assertNotIn('UNRESOLVED: SCALL', lifted)
            _parse(lifted)

    def test_method_calls_preserve_self_order_fixed_results_and_errors(self):
        # Fixed synthetic VM instructions only, not an uploaded Lua program.
        method = proto([I(1, 65, a=1, b=1, c=3, s=3, k=1), I(2, 53, a=1, b=3)],
                       params=3, constants=(PoolRef(1),))
        no_results = proto([I(1, 65, a=1, b=2, c=1, s=2, k=1), I(2, 97, a=1)],
                           params=2, constants=(PoolRef(1),))
        candidate, unresolved = lift(program(method, no_results, pool=(b'm',)))
        self.assertEqual(unresolved, 0)
        self.assertIn('r2 = r1; r1 = r1["m"]; r1, r2 = r1(r2, r3)', candidate)
        self.assertIn('r2 = r2; r1 = r2["m"]; r1(r2)', candidate)
        _parse(candidate)
        try:
            runtime, trusted = trusted_runtime(candidate)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        result = runtime.execute(trusted + '''
          local gets, calls = 0, 0
          local obj = setmetatable({v=7}, {__index=function(t,k)
            gets=gets+1
            return function(self,x) calls=calls+1; return self.v,x end
          end})
          local a,b=prototype_0(obj, 'overwritten', 42)
          local f=prototype_1(nil, obj)
          local bad = pcall(prototype_0, {}, nil, 1)
          return a,b,gets,calls,type(f),bad
        ''')
        self.assertEqual(result, (7, 42, 2, 2, 'function', False))

    def test_method_call_and_vararg_pack_remain_symbolic_when_required(self):
        p = proto([I(1, 65, a=1, b=2, c=0, s=2, k=1), I(2, 55, a=3, b=0), I(3, 96)],
                  params=2, vararg=1, constants=(PoolRef(1),))
        source, unknown = lift(program(p, pool=(b'm',)))
        self.assertEqual(unknown, 2)
        self.assertIn('r2 = r2; r1 = r2["m"]; r1 = UNRESOLVED_PACK(r1(r2)) -- UNRESOLVED multiple results', source)
        self.assertIn('r3 = UNRESOLVED_PACK(...) -- UNRESOLVED packed varargs', source)
        _parse(source)
        for code in ([I(1, 65, a=1, b=2, c=2, s=1, k=1)],
                     [I(1, 65, a=1, b=2, c=2, s=2, k=9)],
                     [I(1, 55, a=1, b=0)]):
            result, unresolved = lift(program(proto(code, constants=(PoolRef(1),)), pool=(b'm',)))
            self.assertEqual(unresolved, 1)
            self.assertIn('UNRESOLVED_INSTRUCTION(', result)

    @unittest.skipUnless(os.getenv('EXF_COMPILER'), 'independent compiler not supplied')
    def test_mcall_operands_against_compiler_ir(self):
        source = '''local function example(t, x, y)
          local a=t.alpha(x)
          local b=t.beta(x,y)
          local c=t.gamma()
          local d=t.delta(x,y,1)
          return a,b,c,d
        end
        return example
        '''
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'input.lua').write_text(source)
            result = subprocess.run([os.environ['EXF_COMPILER'], str(root / 'input.lua'),
                '--seed', '1234', '--preset', 'light', '--no-flatten', '--no-opaque',
                '--no-deadcode', '--no-proxies', '--no-strings', '--no-numbers',
                '-o', str(root / 'output.lua'), '-q'], cwd=root,
                env=dict(os.environ, EXF_DUMP_IR2='1'), check=True, capture_output=True, text=True, timeout=30)
            decoded = decode((root / 'output.lua').read_text())
            constants, index, seen = {}, None, set()
            for line in result.stderr.splitlines():
                header = re.fullmatch(r'== proto (\d+) params=\d+ vararg=\d+ nregs=\d+', line)
                if header:
                    index = int(header[1]); constants[index] = {}; continue
                constant = re.fullmatch(r'  k\[(\d+)\] str "([^"\\\\]*)"', line)
                if constant:
                    constants[index][int(constant[1])] = constant[2].encode(); continue
                match = re.fullmatch(r'  \[(\d+)\] MCALL a=(\d+) b=(\d+) c=(\d+) s=(\d+) k=(\d+)', line)
                if not match: continue
                pc, a, b, c, s, k = map(int, match.groups())
                ins = decoded.prototypes[index].instructions[pc]
                self.assertEqual(OP_NAMES[ins.canonical], 'MCALL')
                self.assertEqual((ins.a, ins.b, ins.c, ins.s), (a, b, c, s))
                value = decoded.prototypes[index].constants[ins.k - 1]
                self.assertIsInstance(value, PoolRef)
                self.assertEqual(decoded.pool[value.index - 1], constants[index][k])
                seen.add(constants[index][k])
            self.assertIn(b'alpha', seen)
            self.assertIn(b'gamma', seen)
            lifted, _ = lift(decoded)
            self.assertNotIn('UNRESOLVED: MCALL', lifted)
            _parse(lifted)

    def test_method_call_spill_fusion_preserves_setup_and_result_count(self):
        # Fixed synthetic programs only; no obfuscated input is executed.
        method = proto([I(1, 65, a=1, b=1, c=0, s=3, k=1),
                        I(2, 57, a=1, b=3), I(3, 53, a=1, b=4)],
                       params=3, constants=(PoolRef(1),))
        mcall = proto([I(1, 67, a=1, b=1, c=0, s=3, k=1),
                       I(2, 57, a=1, b=3), I(3, 53, a=1, b=4)],
                      params=3, constants=(PoolRef(1),))
        source, unknown = lift(program(method, mcall, pool=(b'm',)))
        self.assertEqual(unknown, 0)
        self.assertIn('r2 = r1; r1 = r1["m"]; r1, r2, r3 = r1(r2, r3)', source)
        self.assertIn('r1 = r1["m"]; r1, r2, r3 = r1(r2, r3)', source)
        _parse(source)
        try:
            runtime, trusted = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        self.assertEqual(runtime.execute(trusted + '''
          local count=0
          local object=setmetatable({}, {__index=function(t,k)
            count=count+1
            return function(x,y) return x==t,y,nil end
          end})
          local a,b,c=prototype_0(object, 'old', 42)
          local d,e,f=prototype_1(object, 'old', 42)
          return a,b,c,d,e,f,count
        '''), (True, 42, None, False, 42, None, 2))
        for extra, flat in (([I(4, 33, target=2)], ()), ([I(4, 114)], ()), ([], ((4, 2),))):
            code = list(method.instructions) + extra
            candidate, unknown = lift(program(proto(code, params=3, constants=(PoolRef(1),), flat=flat), pool=(b'm',)))
            self.assertNotIn('reconstructed fixed results', candidate)
            self.assertGreaterEqual(unknown, 2)
        for ins in (I(1, 65, a=1, b=1, c=0, s=1, k=1),
                    I(1, 67, a=1, b=1, c=0, s=0, k=1),
                    I(1, 67, a=1, b=1, c=0, s=2, k=9)):
            candidate, _ = lift(program(proto([ins, I(2, 57, a=1, b=1)], constants=(PoolRef(1),)), pool=(b'm',)))
            self.assertNotIn('reconstructed fixed results', candidate)

    def test_mcall_order_results_and_unresolved_packs(self):
        # Only fixed synthetic VM programs and handwritten trusted functions.
        a = proto([I(1, 67, a=1, b=1, c=3, s=3, k=1), I(2, 53, a=1, b=3)],
                  params=3, constants=(PoolRef(1),))
        b = proto([I(1, 67, a=1, b=2, c=1, s=2, k=1), I(2, 97, a=1)],
                  params=2, constants=(PoolRef(1),))
        source, unknown = lift(program(a, b, pool=(b'm',)))
        self.assertEqual(unknown, 0)
        self.assertIn('r1 = r1["m"]; r1, r2 = r1(r2, r3)', source)
        self.assertIn('r1 = r2["m"]; r1(r2)', source)
        try:
            runtime, trusted = trusted_runtime(source)
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        self.assertEqual(runtime.execute(trusted + '''
          local gets, calls=0,0
          local object=setmetatable({}, {__index=function(t,k)
            gets=gets+1
            return function(x,y) calls=calls+1; return x,y end
          end})
          local x,y=prototype_0(object, nil, 42)
          local f=prototype_1(nil, object)
          local ok=pcall(prototype_0, {}, 1, 2)
          return x,y,gets,calls,type(f),ok
        '''), (None, 42, 2, 2, 'function', False))
        for s, c, reason in ((0, 2, 'packed arguments'), (0, 0, 'packed arguments and multiple results'),
                             (2, 0, 'multiple results')):
            candidate, unknown = lift(program(proto([I(1, 67, a=1, b=1, c=c, s=s, k=1)],
                                                    constants=(PoolRef(1),)), pool=(b'm',)))
            self.assertEqual(unknown, 1)
            self.assertIn('UNRESOLVED ' + reason, candidate)
            _parse(candidate)

    def test_packed_call_shapes_are_explicit(self):
        p = proto([I(1, 50, a=1, b=0, c=2), I(2, 50, a=2, b=0, c=0),
                   I(3, 50, a=3, b=2, c=0)])
        source, unknown = lift(program(p))
        self.assertEqual(unknown, 3)
        self.assertIn('r1 = r1(UNRESOLVED_UNPACK(r2)) -- UNRESOLVED packed arguments', source)
        self.assertIn('r2 = UNRESOLVED_PACK(r2(UNRESOLVED_UNPACK(r3)))', source)
        self.assertIn('r3 = UNRESOLVED_PACK(r3(r4))', source)
        _parse(source)

    def test_packed_returns_and_tailcalls_remain_unresolved(self):
        p = proto([I(1, 53, a=1, b=0), I(2, 54, a=1, b=2),
                   I(3, 52, a=1, b=3), I(4, 52, a=1, b=0)])
        source, unknown = lift(program(p))
        self.assertEqual(unknown, 4)
        self.assertIn('return UNRESOLVED_UNPACK(r1)', source)
        self.assertIn('return r1, r2, UNRESOLVED_UNPACK(r3)', source)
        self.assertIn('return r1(r2, r3)', source)
        self.assertIn('UNRESOLVED tail-call trampoline', source)
        self.assertIn('UNRESOLVED: TAILCALL', source)
        _parse(source)

    def test_metadata_for_unresolved_operations_and_captures(self):
        # Descriptor relationships are metadata, not evidence of reachability.
        outer = DecodedPrototype((0, 0, 0, 0, 4, 0, 0, 2, 0), (), (), (2,),
                                 (I(1, 58, a=1, k=1), I(2, 114, a=2, b=3, c=4)), ())
        inner = proto([I(1, 96)], upvalues=((0, 3), (1, 2)))
        source, unknown = lift(program(outer, inner), detailed=True)
        self.assertEqual(unknown, 2)
        self.assertIn('CLOSURE pc 1: child slot 1 -> prototype_1; binding UNRESOLVED', source)
        self.assertIn('r1 = UNRESOLVED_CLOSURE(prototype_1) -- UNRESOLVED captured bindings', source)
        self.assertIn('Upvalue 1: parent register 3; binding/lifetime UNRESOLVED', source)
        self.assertIn('Upvalue 2: parent upvalue 2 (kind 1); binding/lifetime UNRESOLVED', source)
        self.assertIn('decoded opid=115 a=2 b=3 c=4 s=0 k=0', source)
        _parse(source)

    def test_many_register_fallback_does_not_rewrite_string_literals(self):
        code = [I(i + 1, 4, a=i, s=i) for i in range(171)]
        code.extend([I(172, 5, a=1, k=1), I(173, 97, a=1)])
        source, _ = lift(program(proto(code, constants=(PoolRef(1),)), pool=(b'r42',)))
        self.assertIn('local r = {}', source)
        self.assertIn('r[1] = "r42"', source)
        self.assertNotIn('"r[42]"', source)
        _parse(source)

    def test_captured_binding_stays_explicitly_unresolved(self):
        p = proto([I(1, 8, a=2, b=1), I(2, 9, a=2, b=1), I(3, 97, a=2)], upvalues=((0, 1),))
        source, unresolved = lift(program(p))
        self.assertEqual(unresolved, 2)
        self.assertIn('r2 = UNRESOLVED_UPVALUES[1] -- UNRESOLVED captured binding', source)
        self.assertIn('UNRESOLVED_UPVALUES[1] = r2 -- UNRESOLVED captured binding', source)
        invalid = proto([I(1, 8, a=2, b=2)], upvalues=((0, 1),))
        text, unresolved = lift(program(invalid))
        self.assertEqual(unresolved, 1)
        self.assertIn('UNRESOLVED: GETUPVAL', text)


if __name__ == '__main__':
    unittest.main()
