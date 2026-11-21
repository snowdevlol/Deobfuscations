"""Synthetic and optional externally generated fixtures; never run Lua."""
import os
from dataclasses import replace
import sys
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from types import SimpleNamespace

from exfuscator import Unsupported, _parse
from vm_constants import PoolRef, _parameters, _prototype
from vm_decode import Reader, _kvm_constants
from vm_instructions import Instruction, DecodedPrototype, OP_NAMES, decode, _extract, _decode, _decoy_write_candidates
from decompile import lift, _statement
from transport import InvalidData


def I(pc, op, a=0, b=0, c=0, s=0, k=0, target=None):
    return Instruction(pc, op, op + 1, a, b, c, s, k, target)


class StaticLifterTests(unittest.TestCase):
    def test_lift_resolves_literals_and_branches_but_fails_closed(self):
        proto = DecodedPrototype((0, 1, 0, 0, 8, 2, 0, 5, 0), (),
             (PoolRef(1), 2), (), (I(1, 5, a=1, k=1), I(2, 6, a=2, k=1),
             I(3, 42, a=1, k=2, target=5), I(4, 58), I(5, 96)), ())
        program = SimpleNamespace(prototypes=(proto,), pool=(b'hello\x00"',))
        source, unresolved = lift(program)
        self.assertIn(r'r1 = "hello\000\""', source)
        self.assertIn('UNRESOLVED_ENV[', source)
        self.assertIn('if r1 == 2 then goto pc_5 end', source)
        self.assertIn('UNRESOLVED: CLOSURE', source)
        self.assertTrue(source.startswith('-- EXPERIMENTAL PARTIAL LIFT'))
        self.assertIn('error("UNRESOLVED: runtime guards', source)
        self.assertEqual(unresolved, 2)
        _parse(source)

    def test_decoy_handler_write_candidates_are_static_and_fail_closed(self):
        # Pure AST fixtures: no handler, guard, or user Lua is run.
        entries = [SimpleNamespace(canonical=114+i, randomized_id=i, slots=(2, 5, 6, 4, 3))
                   for i in range(1, 7)]
        opcodes = SimpleNamespace(entries=entries)
        tree = _parse('''local handlers = {
          [1]=function(fr,r,m,ins,pc)
            if ins[2] == 0 then error('guard') end
            r[m[ins[2]]] = r[m[ins[5]]]; return pc
          end,
          [2]=function(fr,r,m,ins,pc) r[m[ins[2]]] = not r[m[ins[6]]]; return pc end,
          [3]=function(fr,r,m,ins,pc) r[m[ins[5]]] = nil; return pc end,
          [4]=function(fr,r,m,ins,pc) r[m[ins[2]]] = other(); return pc end,
          [5]=function(fr,r,m,ins,pc) r[m[ins[2]]] = r[m[ins[5]]]; return pc end,
          [6]=function(fr,r,m,ins,pc) r[m[ins[2]]] = r[m[ins[4]]]; return pc end,
        }
        local duplicate = {[5]=function(fr,r,m,ins,pc) return pc end}
        ''')
        self.assertEqual(_decoy_write_candidates(tree, opcodes),
                         ((1, 'copy', 'a', 'b'), (2, 'not', 'a', 'c'), (3, 'nil', 'b', '')))
        proto = DecodedPrototype((0, 0, 0, 0, 4, 0, 0, 2, 0), (), (), (),
                                 (Instruction(1, 115, 1, 1, 2, 3, 0, 0, None), I(2, 96)), ())
        program = SimpleNamespace(prototypes=(proto,), pool=(),
                                  decoy_writes=_decoy_write_candidates(tree, opcodes))
        output, unresolved = lift(program, detailed=True)
        self.assertEqual(unresolved, 1)
        self.assertIn('possible handler write (partial syntax): r1 = r2; guards and binding UNRESOLVED', output)
        self.assertIn('UNRESOLVED_INSTRUCTION(115, 1)', output)
        self.assertNotIn('error("UNRESOLVED: DECOY_115', output)
        _parse(output)

    def test_trusted_synthetic_lift_runtime(self):
        # Only a fixed synthetic Program created here, never an external sample.
        try:
            from lupa import LuaRuntime
        except ImportError:
            self.skipTest('lupa not installed')
        proto = DecodedPrototype((1, 0, 0, 0, 4, 0, 0, 6, 0), (), (), (),
             (I(1, 4, a=2, s=5), I(2, 36, a=1, b=2, target=5),
              I(3, 18, a=3, b=1, c=2), I(4, 33, target=6),
              I(5, 19, a=3, b=1, c=2), I(6, 97, a=3)), ())
        program = SimpleNamespace(prototypes=(proto,), pool=())
        output, unresolved = lift(program)
        self.assertEqual(unresolved, 0)
        output = output.replace('error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
        result = LuaRuntime(unpack_returned_tuples=True).execute(output + '\nreturn prototype_0(2), prototype_0(8)')
        self.assertEqual(result, (-3, 13))

    def test_unknown_op_and_bad_constant_are_not_approximated(self):
        proto = SimpleNamespace(constants=(), flat=(), instructions=(None,))
        for ins in (I(1, 5, a=1, k=1), I(1, 93, a=1, b=0), I(1, 114)):
            code, unresolved = _statement(ins, proto, (), lambda i: f'r{i}')
            self.assertTrue(unresolved)
            self.assertIn('UNRESOLVED', code)

    def test_fused_table_and_arithmetic_opcodes_trusted_fixtures(self):
        # Fixed synthetic programs only. Never execute user input or its lift.
        def proto(instructions):
            return DecodedPrototype((1, 0, 0, 0, 4, 4, 0, len(instructions), 0), (),
                (PoolRef(1), PoolRef(2), 2, 3), (), tuple(instructions), ())
        def program_for(ins):
            return SimpleNamespace(prototypes=(proto((ins, I(2, 97, a=1))),), pool=(b'inner', b'x'))
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        runtime = LuaRuntime(unpack_returned_tuples=True)
        ops = ('+', '-', '*', '/', '%', '^')
        for s in range(1, 37):
            with self.subTest(op='KARITH', s=s):
                source, unresolved = lift(program_for(I(1, 77, a=1, b=3, c=1, s=s, k=4)))
                self.assertEqual(unresolved, 0)
                source = source.replace('error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
                candidate = runtime.execute(source + '\nreturn prototype_0')
                first, second = divmod(s-1, 6)
                expected = runtime.execute(f'return function(x) local t = x {ops[first]} 2; return t {ops[second]} 3 end')
                self.assertEqual(candidate(5), expected(5))
        for s in range(1, 10):
            with self.subTest(op='TADDK', s=s):
                source, unresolved = lift(program_for(I(1, 113, a=1, b=1, c=1, s=s, k=3)))
                self.assertEqual(unresolved, 0)
                source = source.replace('error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
                candidate = runtime.execute(source + '\nreturn prototype_0')
                operator = ('+', '-', '*', '/', '%', '^', '-', '/', '^')[s-1]
                expression = f'2 {operator} x' if s >= 7 else f'x {operator} 2'
                expected = runtime.execute(f'return function(x) return {expression} end')
                self.assertEqual(candidate(runtime.table_from({'inner': 5})), expected(5))
        source, unresolved = lift(program_for(I(1, 112, a=1, b=1, c=1, k=2)))
        self.assertEqual(unresolved, 0)
        source = source.replace('error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
        self.assertEqual(runtime.execute(source + '''
          local log=''
          local inner=setmetatable({}, {__index=function(_,k) log=log..'2'; return k end})
          local outer=setmetatable({}, {__index=function(_,k) log=log..'1'; return inner end})
          local result=prototype_0(outer)
          return result, log
        '''), ('x', '12'))
        for ins in (I(1,77,a=1,b=3,c=1,s=0,k=4), I(1,77,a=1,b=3,c=1,s=37,k=4),
                    I(1,113,a=1,b=1,c=1,s=0,k=3), I(1,113,a=1,b=1,c=1,s=10,k=3),
                    I(1,112,a=1,b=9,c=1,k=2), I(1,113,a=1,b=1,c=1,s=1,k=9)):
            with self.subTest(invalid=ins):
                text, unresolved = lift(program_for(ins))
                self.assertEqual(unresolved, 1)
                self.assertIn('UNRESOLVED:', text)

    def test_fused_arithmetic_preserves_metamethod_order(self):
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        # (x + 2) * 3, with callbacks recording evaluation order.
        proto = DecodedPrototype((1, 0, 0, 0, 4, 2, 0, 2, 0), (), (2, 3), (),
                                 (I(1, 77, a=1, b=1, c=1, s=3, k=2), I(2, 97, a=1)), ())
        source, unresolved = lift(SimpleNamespace(prototypes=(proto,), pool=()))
        self.assertEqual(unresolved, 0)
        source = source.replace('error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
        runtime = LuaRuntime(unpack_returned_tuples=True)
        self.assertEqual(runtime.execute(source + '''
          local log=''
          local meta={}
          meta.__add=function(x,y) log=log..'add'..y; return setmetatable({n=x.n+y},meta) end
          meta.__mul=function(x,y) log=log..'mul'..y; return x.n*y end
          local result=prototype_0(setmetatable({n=4},meta))
          return result,log
        '''), (18, 'add2mul3'))

    def test_concat_keeps_serializer_evaluation_order(self):
        proto = SimpleNamespace(constants=(), flat=())
        text, unresolved = _statement(I(1, 17, a=1, b=2, c=4), proto, (), lambda i: f'r{i}')
        self.assertFalse(unresolved)
        self.assertEqual(text, 'r1 = ((r2 .. r3) .. r4)')

    def test_additional_instruction_lifts_and_unresolved_cases(self):
        proto = SimpleNamespace(constants=(PoolRef(1), PoolRef(2), 42), flat=(), header=(0, 1),
                                instructions=(None,) * 6)
        reg = lambda i: f'r{i}'
        pool = (b'string', b'format')
        cases = [
            (I(1, 15, a=1, b=3, c=2), 'do local t = r1; t[25] = r2; t[26] = r3 end', False),
            (I(1, 15, a=1, b=1), 'do end', False),
            (I(1, 56, a=1), 'r1 = ...', False),
            (I(1, 57, a=1, b=2), 'r1, r2 = UNRESOLVED_UNPACK(r1, 2) -- UNRESOLVED packed results', True),
            (I(1, 93, a=1, b=0), 'r1 = UNRESOLVED_PACK(r1(r2)) -- UNRESOLVED multiple results', True),
            (I(1, 51, a=1, b=2, c=0), 'r1 = UNRESOLVED_PACK(r1(r2, r3, UNRESOLVED_UNPACK(r4))) -- UNRESOLVED packed arguments/results', True),
            (I(1, 51, a=1, b=0, c=3), 'r1, r2 = r1(UNRESOLVED_UNPACK(r2)) -- UNRESOLVED packed arguments/results', True),
            (I(1, 64, a=1, b=2, k=1), 'r1 = UNRESOLVED_GETGLOBAL("string")["format"] -- UNRESOLVED global resolver', True),
            (I(1, 66, k=3), 'do return 42 end', False),
            (I(1, 71, b=2, k=1), 'do return r2["string"] end', False),
            (I(1, 75, a=1, b=3, k=1), 'r1["string"] = 42', False),
            (I(1, 78, a=1, b=2, k=1), 'r1["string"] = r2', False),
            (I(1, 98, a=1, b=2, c=3, k=1), 'r1 = r2["string"][r3]', False),
            (I(1, 99, a=1, b=2, c=3, k=1), 'r1 = r2[r3]["string"]', False),
            (I(1, 100, b=2, c=3, k=1), 'r2[r3] = "string"', False),
            (I(1, 101, a=1, b=3), 'r1 = {r2, r3, r4}', False),
            (I(1, 103, a=2, b=1), 'r2 = r1; r3 = r2', False),
            (I(1, 109, a=1, target=7), 'r1 = r1 - 1; goto pc_7', False),
            (I(1, 110, a=1, target=7), 'r1 = r1 + 1; if r1 <= r2 then r4 = r1; goto pc_7 end', False),
        ]
        for ins, expected, unresolved in cases:
            with self.subTest(op=OP_NAMES[ins.canonical]):
                self.assertEqual(_statement(ins, proto, pool, reg), (expected, unresolved))
        for ins in (I(1, 15, a=1, b=0), I(1, 64, a=1, b=99, k=1),
                    I(1, 109, a=1), I(1, 110, a=1)):
            with self.subTest(op=OP_NAMES[ins.canonical]):
                self.assertTrue(_statement(ins, proto, pool, reg)[1])
        nonvararg = SimpleNamespace(constants=(), flat=(), header=(0, 0))
        self.assertTrue(_statement(I(1, 56, a=1), nonvararg, (), reg)[1])

    def test_additional_lifts_match_trusted_vm_semantics(self):
        # These fixed Program objects and inputs are trusted; no external Lua runs.
        try:
            from lupa.lua52 import LuaRuntime
        except ImportError:
            self.skipTest('lupa Lua 5.2 not installed')
        def proto(header, instructions):
            return DecodedPrototype(header, (), (), (), tuple(instructions), ())
        prototypes = (
            proto((0, 0, 0, 0, 5, 0, 0, 7, 0),
                  (I(1, 4, a=1, s=1), I(2, 4, a=2, s=3), I(3, 4, a=5, s=0),
                   I(4, 109, a=1, target=6), I(5, 18, a=5, b=5, c=4),
                   I(6, 110, a=1, target=5), I(7, 97, a=5))),
            proto((0, 0, 0, 0, 3, 0, 0, 4, 0),
                  (I(1, 4, a=1, s=9), I(2, 4, a=2, s=8),
                   I(3, 103, a=2, b=1), I(4, 53, a=2, b=3))),
            proto((0, 1, 0, 0, 1, 0, 0, 2, 0),
                  (I(1, 56, a=1), I(2, 97, a=1))),
            proto((3, 0, 0, 0, 5, 0, 0, 3, 0),
                  (I(1, 101, a=4, b=0), I(2, 15, a=4, b=1, c=1), I(3, 97, a=4))),
            proto((3, 0, 0, 0, 4, 0, 0, 2, 0),
                  (I(1, 101, a=0, b=3), I(2, 97, a=0))),
            proto((3, 0, 0, 0, 3, 0, 0, 2, 0),
                  (I(1, 15, a=1, b=3, c=2), I(2, 97, a=1))),
        )
        source, unresolved = lift(SimpleNamespace(prototypes=prototypes, pool=()))
        self.assertEqual(unresolved, 0)
        source = source.replace('error("UNRESOLVED: runtime guards and environment have not been recovered")', '', 1)
        runtime = LuaRuntime(unpack_returned_tuples=True)
        result = runtime.execute(source + '''
          local values = prototype_4(7, nil, 9)
          local written = prototype_5({}, 31, 32)
          local empty = prototype_3(1, 2, 3)
          return prototype_0(), prototype_1(), prototype_2(12, 13),
                 values[1], values[2], values[3], written[25], written[26], next(empty)
        ''')
        # Lua only expands the last expression in a return list; test the second
        # MOVE2 result separately as well as first result here.
        self.assertEqual(result, (6, 9, 12, 7, None, 9, 31, 32, None))
        self.assertEqual(runtime.execute(source + '\nreturn prototype_1()'), (9, 9))
        self.assertIsNone(runtime.execute(source + '\nreturn prototype_2()'))

    @unittest.skipUnless(os.getenv('EXF_COMPILER'), 'independent ExFuscator compiler not supplied')
    def test_fused_opcode_operands_against_compiler_ir(self):
        # The reference compiler only sees fixed trusted synthetic code; its
        # emitted Lua is parsed as data and never executed.
        body = ''.join(f'z = z + t.a{i}.b{i}\nz = z + t.c{i} * 7\n'
                       'z = z + (x + 3.5) * 5.5\n' for i in range(30))
        source = 'local function f(t,x)\nlocal z=0\n' + body + 'return z\nend\nreturn f\n'
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'input.lua').write_text(source)
            result = subprocess.run([os.environ['EXF_COMPILER'], str(root / 'input.lua'),
                '--seed', '1234', '--preset', 'light', '--no-flatten', '--no-opaque',
                '--no-deadcode', '--no-proxies', '--no-strings', '--no-numbers',
                '-o', str(root / 'output.lua'), '-q'], env=dict(os.environ, EXF_DUMP_IR2='1'),
                cwd=root, capture_output=True, text=True, check=True, timeout=30)
            decoded = decode((root / 'output.lua').read_text())
            constants, index, covered = {}, None, set()
            for line in result.stderr.splitlines():
                header = re.fullmatch(r'== proto (\d+) params=\d+ vararg=\d+ nregs=\d+', line)
                if header:
                    index = int(header[1]); constants[index] = {}; continue
                const = re.fullmatch(r'  k\[(\d+)\] (str "([^"\\\\]*)"|num ([^ ]+))', line)
                if const:
                    constants[index][int(const[1])] = const[3].encode() if const[3] is not None else float(const[4])
                    continue
                match = re.fullmatch(r'  \[(\d+)\] (TGETC|TADDK|KARITH) a=(\d+) b=(\d+) c=(\d+) s=(\d+) k=(\d+)', line)
                if not match: continue
                pc, name, a, b, c, s, k = match.groups()
                p = decoded.prototypes[index]
                ins = p.instructions[int(pc)]
                self.assertEqual(OP_NAMES[ins.canonical], name)
                self.assertEqual((ins.a, ins.c, ins.s), (int(a), int(c), int(s)))
                for raw, actual in ((int(b), ins.b), (int(k), ins.k)):
                    value = p.constants[actual - 1]
                    if isinstance(value, PoolRef): value = decoded.pool[value.index - 1]
                    self.assertEqual(value, constants[index][raw])
                self.assertFalse(_statement(ins, p, decoded.pool, lambda r: f'r{r}')[1])
                covered.add(name)
            self.assertEqual(covered, {'TGETC', 'TADDK', 'KARITH'})
            output, _ = lift(decoded)
            _parse(output)

    @unittest.skipUnless(os.getenv('EXF_COMPILER'), 'independent ExFuscator compiler not supplied')
    def test_new_opcode_operands_against_compiler_ir(self):
        # Compiler input is fixed and trusted. We never run the emitted Lua.
        source = '''local function calc(n, ...)
          local xs={1,2,3,4}; local t={label='ok'}
          for i=1,n do xs[i]=i end
          local s=0
          for i=1,n do s=s+xs[i] end
          return t.label, s, ...
        end
        print(calc(4, 'value'))
        '''
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'input.lua').write_text(source)
            env = dict(os.environ, EXF_DUMP_IR2='1')
            result = subprocess.run([os.environ['EXF_COMPILER'], str(root / 'input.lua'),
                '--seed', '1234', '--preset', 'light', '--no-flatten', '--no-opaque',
                '--no-deadcode', '--no-proxies', '--no-strings', '--no-numbers',
                '-o', str(root / 'output.lua'), '-q'], env=env, cwd=root,
                capture_output=True, text=True, check=True, timeout=30)
            program = decode((root / 'output.lua').read_text())
            constants, index, covered = {}, None, set()
            for line in result.stderr.splitlines():
                header = re.fullmatch(r'== proto (\d+) params=\d+ vararg=\d+ nregs=\d+', line)
                if header:
                    index = int(header[1])
                    constants[index] = {}
                    continue
                const = re.fullmatch(r'  k\[(\d+)\] str "([^"\\\\]*)"', line)
                if const:
                    constants[index][int(const[1])] = const[2].encode()
                    continue
                match = re.fullmatch(r'  \[(\d+)\] (\w+) a=(-?\d+) b=(-?\d+) c=(-?\d+) s=(-?\d+) k=(-?\d+)(?: -> (\d+))?', line)
                if not match: continue
                pc, name, a, b, c, _, k, target = match.groups()
                if name not in {'CALL2', 'CALLM', 'FORPREP1', 'FORLOOP1', 'NEWTAB_LIST', 'TSETK'}:
                    continue
                ins = program.prototypes[index].instructions[int(pc)]
                self.assertEqual(OP_NAMES[ins.canonical], name)
                self.assertEqual(ins.a, int(a))
                if name in {'CALL2', 'CALLM', 'NEWTAB_LIST'}:
                    self.assertEqual(ins.b, int(b))
                if name == 'CALLM': self.assertEqual(ins.c, int(c))
                if target is not None: self.assertEqual(ins.jump_target, int(target) + 1)
                if name == 'TSETK':
                    for raw, decoded in ((int(b), ins.b), (int(k), ins.k)):
                        value = program.prototypes[index].constants[decoded - 1]
                        self.assertIsInstance(value, PoolRef)
                        self.assertEqual(program.pool[value.index - 1], constants[index][raw])
                covered.add(name)
            self.assertEqual(covered, {'CALL2', 'CALLM', 'FORPREP1', 'FORLOOP1', 'NEWTAB_LIST', 'TSETK'})
            lifted, _ = lift(program)
            self.assertIn('UNRESOLVED_PACK', lifted)
            _parse(lifted)

    def test_reader_and_untrusted_kvm_limits(self):
        reader = Reader(b'123')
        with self.assertRaises(InvalidData): reader.take(4)
        for data in (b'', b'\x00\x05\x08', b'\x00\x05\x05' + b'\xff' * 40):
            with self.subTest(data=data), self.assertRaises(InvalidData): _kvm_constants(data)

    def test_reject_non_vm_input(self):
        with self.assertRaises(Unsupported): decode('return "EXF1"')
        with self.assertRaises(Unsupported): decode('x' * (1024 * 1024 + 1))

    def test_cli_rejects_unwanted_output_without_overwriting(self):
        entry = Path(__file__).with_name('decompile.py')
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / 'source.lua'
            source.write_text('return "EXF1"')
            existing = root / 'existing.lua'
            existing.write_text('keep')
            for target in (source, existing, root / 'unsupported.luau'):
                result = subprocess.run([sys.executable, str(entry), str(source), '-o', str(target)],
                                        capture_output=True, text=True, timeout=30)
                self.assertNotEqual(result.returncode, 0)
            self.assertEqual(source.read_text(), 'return "EXF1"')
            self.assertEqual(existing.read_text(), 'keep')
            self.assertFalse((root / 'unsupported.luau').exists())

    @unittest.skipUnless(os.getenv('EXF_SAMPLE_DIR'), 'external samples not supplied')
    def test_repository_samples_static_decode(self):
        root = Path(os.environ['EXF_SAMPLE_DIR'])
        for file, nprotos, ncode, expected in [
            ('out.lua', 1, 74, (b'print', b'hi', b'helo', b'hello did u got the branchss')),
            ('examples/user_sample_v52_obfuscated.lua', 11, 1156, (b'hello v6', b'print', b'format')),
        ]:
            with self.subTest(file=file):
                program = decode((root / file).read_text(encoding='utf8'))
                self.assertEqual(len(program.prototypes), nprotos)
                self.assertEqual(sum(len(p.instructions) for p in program.prototypes), ncode)
                self.assertGreaterEqual(program.vault.mirrored_kvm, 2)
                for value in expected:
                    self.assertIn(value, program.pool)
                source, count = lift(program)
                detailed, detailed_count = lift(program, detailed=True)
                self.assertEqual(count, detailed_count)
                pattern = r'error\("UNRESOLVED: ([A-Z0-9_]+) at instruction (\d+)"\)'
                self.assertCountEqual(re.findall(pattern, source), re.findall(pattern, detailed))
                self.assertIn('UNRESOLVED', source)
                self.assertTrue(program.decoy_writes)
                self.assertNotIn('possible handler write (partial syntax)', source)
                self.assertIn('possible handler write (partial syntax)', detailed)
                _parse(source)
                _parse(detailed)

    @unittest.skipUnless(os.getenv('EXF_COMPILER'), 'independent ExFuscator compiler not supplied')
    def test_generated_fixtures_against_compiler_ir_without_running_lua(self):
        # The compiler runs ONLY on this trusted synthetic input. Emitted Lua is
        # read as data and is never executed. Compiler debug IR is the oracle.
        compiler = Path(os.environ['EXF_COMPILER']).resolve()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / 'trusted.lua'
            source.write_text('local x=5\nlocal f=function(n) return n+3 end\n'
                              'if x>2 then print("hello",f(x)) else print("no") end\n')
            for seed, preset, no_isab in ((87312, 'light', False), (9911, 'light', False),
                                            (77223, 'light', False), (773, 'light', True), (883, 'medium', False)):
                with self.subTest(seed=seed, no_isab=no_isab, preset=preset):
                    output = root / f'{seed}.lua'
                    env = dict(os.environ, EXF_DUMP_IR2='1')
                    if no_isab:
                        env['EXF_NO_ISAB'] = '1'
                    else:
                        env.pop('EXF_NO_ISAB', None)
                    options = (['--no-flatten', '--no-opaque', '--no-deadcode', '--no-proxies',
                                '--no-strings', '--no-numbers'] if seed in (87312, 9911, 77223) else [])
                    result = subprocess.run([str(compiler), str(source), '--seed', str(seed), '--preset', preset,
                          *options, '-o', str(output), '-q'], cwd=root, env=env,
                          capture_output=True, text=True, timeout=30, check=True)
                    program = decode(output.read_text())
                    count, index = 0, None
                    for line in result.stderr.splitlines():
                        header = re.fullmatch(r'== proto (\d+) params=(\d+) vararg=(\d+) nregs=(\d+)', line)
                        if header:
                            index = int(header[1])
                            self.assertEqual(tuple(map(int, header.groups()[1:3])), program.prototypes[index].header[:2])
                            continue
                        match = re.fullmatch(r'  \[(\d+)\] (\w+) a=(-?\d+) b=(-?\d+) c=(-?\d+) s=(-?\d+) k=(-?\d+)(?: -> (\d+))?', line)
                        if not match:
                            continue
                        pc, name, a, b, c, s, k, target = match.groups()
                        instruction = program.prototypes[index].instructions[int(pc)]
                        actual = OP_NAMES[instruction.canonical] if instruction.canonical < 114 else f'DECOY{instruction.canonical-114}'
                        self.assertEqual(name, actual)
                        self.assertEqual(int(a), instruction.a)
                        if instruction.canonical in (0, 10, 12, *range(18, 24)):
                            self.assertEqual((int(b), int(c)), (instruction.b, instruction.c))
                        if instruction.canonical in (4, 82, 83, 84, 107, 108, 111):
                            self.assertEqual(int(s), instruction.s)
                        if instruction.canonical == 58:
                            self.assertEqual(int(k), instruction.k)
                        if target is not None:
                            self.assertEqual(int(target) + 1, instruction.jump_target)
                        count += 1
                    self.assertEqual(count, sum(len(p.instructions) for p in program.prototypes))
                    self.assertGreater(count, 0)
                    lifted, _ = lift(program)
                    _parse(lifted)
                    if seed == 87312:
                        entry = Path(__file__).with_name('decompile.py')
                        dest = root / 'candidate.lua'
                        cli = subprocess.run([sys.executable, str(entry), str(output), '-o', str(dest)],
                                             capture_output=True, text=True, timeout=30)
                        self.assertEqual(cli.returncode, 0, cli.stderr)
                        self.assertIn('UNRESOLVED', dest.read_text())
                        before = dest.read_bytes()
                        cli = subprocess.run([sys.executable, str(entry), str(output), '-o', str(dest)],
                                             capture_output=True, text=True, timeout=30)
                        self.assertNotEqual(cli.returncode, 0)
                        self.assertEqual(dest.read_bytes(), before)
                        tree = _parse(output.read_text())
                        sc, sb = _parameters(tree, program.transport)
                        params = _extract(tree, program.transport, sc, sb)
                        raw = program.vault.prototypes[0]
                        parsed = _prototype(raw, program.transport.build, sc, sb, program.pool)
                        damaged = bytearray(raw.data)
                        damaged[parsed.code_offset + (parsed.header[7] + 1) // 2] ^= 1
                        with self.assertRaises(InvalidData):
                            _decode(replace(raw, data=bytes(damaged)), parsed, program.transport, params, sc, sb)
