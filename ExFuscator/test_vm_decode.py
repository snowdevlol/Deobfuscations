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
from vm_instructions import Instruction, DecodedPrototype, OP_NAMES, decode, _extract, _decode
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

    def test_concat_keeps_serializer_evaluation_order(self):
        proto = SimpleNamespace(constants=(), flat=())
        text, unresolved = _statement(I(1, 17, a=1, b=2, c=4), proto, (), lambda i: f'r{i}')
        self.assertFalse(unresolved)
        self.assertEqual(text, 'r1 = ((r2 .. r3) .. r4)')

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
                source, _ = lift(program)
                self.assertIn('UNRESOLVED', source)
                _parse(source)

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
