"""Synthetic tests; optional public samples are only read and parsed, never run."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from exfuscator import BANNER, Unsupported, normalize
from transport import InvalidData, decode_base93, unpack


class NormalizerTests(unittest.TestCase):
    def test_literal_normalization_and_preserves_vm_guards(self):
        source = r'''local mark="\069\088\070\049"; local a=(12+8)*3;
        local literal="\065\066\067"; local guarded = a and side_effect();
        if guarded then error("guard stays") end; return literal, a'''
        result = normalize(source)
        self.assertTrue(result.source.startswith(BANNER))
        self.assertIn('"EXF1"', result.source)
        self.assertIn('"ABC"', result.source)
        self.assertIn('(60)', result.source)
        self.assertIn('a and side_effect()', result.source)
        self.assertIn('if guarded then error("guard stays") end', result.source)
        self.assertEqual((result.strings, result.expressions), (2, 1))

    def test_unknown_strings_and_unsafe_folds_unchanged(self):
        source = r'''local mark="EXF1"; local x="\xFF"; local y="\255"; local z="\n";
        local float = 2.0+3.0; local huge = 2147483647+1;
        local dynamic = x * 0; local power = 2^5; return x,y,z,float,huge,dynamic,power'''
        result = normalize(source)
        for fragment in (r'"\xFF"', r'"\255"', r'"\n"', '2.0+3.0', '2147483647+1', 'x * 0', '2^5'):
            self.assertIn(fragment, result.source)
        self.assertEqual((result.strings, result.expressions), (0, 0))

    def test_preserve_comment_inside_expression_and_string_semicolons(self):
        source = '''local mark="EXF1"; local x=(1 -- keep comment\n +2); local s="a;b"; -- comment; stays\nreturn x,s'''
        result = normalize(source).source
        self.assertIn('-- keep comment', result)
        self.assertIn('"a;b"', result)
        self.assertIn('-- comment; stays\n', result)

    def test_rejects_unknown_malformed_and_over_budget_inputs(self):
        for data in ('return 1', '-- EXF1\nreturn 1', 'local x = "EXF1"; return +', '\0', 'x' * (1024 * 1024 + 1)):
            with self.subTest(data=data[:40]), self.assertRaises(Unsupported):
                normalize(data)

    def test_cli_never_overwrites_input_or_existing_output(self):
        entry = Path(__file__).with_name('exfuscator.py')
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            input_path, output_path = root / 'input.lua', root / 'output.lua'
            original = 'local mark="EXF1"; return (1+2)'
            input_path.write_text(original)
            output_path.write_text('keep me')
            for target in (input_path, output_path, root / 'bad.json'):
                process = subprocess.run([sys.executable, str(entry), str(input_path), '-o', str(target)],
                                         capture_output=True, text=True, timeout=30)
                self.assertNotEqual(process.returncode, 0)
            self.assertEqual(input_path.read_text(), original)
            self.assertEqual(output_path.read_text(), 'keep me')
            target = root / 'result.luau'
            process = subprocess.run([sys.executable, str(entry), str(input_path), '-o', str(target)],
                                     capture_output=True, text=True, timeout=30)
            self.assertEqual(process.returncode, 0, process.stderr)
            self.assertIn('UNRESOLVED', target.read_text())

    @unittest.skipUnless(os.environ.get('EXF_SAMPLE_DIR'), 'public samples not supplied')
    def test_public_examples_only_parsed_not_executed(self):
        root = Path(os.environ['EXF_SAMPLE_DIR'])
        for path in (root / 'out.lua', root / 'examples/user_sample_v52_obfuscated.lua'):
            with self.subTest(path=path):
                result = normalize(path.read_bytes().decode('utf8'))
                self.assertGreater(result.strings, 100)
                self.assertIn('UNRESOLVED', result.source)
                self.assertGreater(len(result.source), 100_000)


class TransportTests(unittest.TestCase):
    @staticmethod
    def encode(data, alphabet):
        output = bytearray()
        for pos in range(0, len(data), 4):
            chunk = data[pos:pos + 4]
            value = int.from_bytes(chunk, 'little')
            digits = []
            for _ in range(5):
                digits.append(alphabet[value % 93])
                value //= 93
            output.extend(digits[:5 if len(chunk) == 4 else len(chunk) + 1])
        return bytes(output)

    def test_base93_roundtrips_lengths_and_permuted_alphabets(self):
        import random
        rng = random.Random(918)
        for _ in range(12):
            alphabet = list(range(33, 126))
            rng.shuffle(alphabet)
            alphabet = bytes(alphabet)
            for size in range(25):
                data = bytes(rng.randrange(256) for _ in range(size))
                self.assertEqual(decode_base93(self.encode(data, alphabet), alphabet), data)

    def test_base93_rejects_corrupt_and_oversized(self):
        alphabet = bytes(range(33, 126))
        for data, alpha in [(b'x', alphabet), (b'\x00\x00', alphabet), (b'~~', alphabet), (b'ab', b'a' * 93)]:
            with self.subTest(data=data), self.assertRaises(InvalidData):
                decode_base93(data, alpha)
        with self.assertRaises(InvalidData):
            decode_base93(self.encode(b'hello', alphabet), alphabet, max_size=2)

    def test_raw_and_overlapping_compressed_streams(self):
        raw = b'hello bytes'
        self.assertEqual(unpack(b'\x00' + len(raw).to_bytes(4, 'big') + raw), raw)
        body = b'\x34abc\x03\x00'
        encoded = b'\x01' + (10).to_bytes(4, 'big') + len(body).to_bytes(4, 'big') + body
        self.assertEqual(unpack(encoded), b'abcabcabca')
        literals = b'x' * 20
        body = b'\xf0\x05' + literals
        encoded = b'\x01' + len(literals).to_bytes(4, 'big') + len(body).to_bytes(4, 'big') + body
        self.assertEqual(unpack(encoded), literals)

    def test_rejects_invalid_or_excessive_backreferences(self):
        bodies = [b'\x01\x00\x00', b'\x10', b'\xf0', b'\x10a\x01']
        for body in bodies:
            encoded = b'\x01' + (10).to_bytes(4, 'big') + len(body).to_bytes(4, 'big') + body
            with self.subTest(body=body), self.assertRaises(InvalidData):
                unpack(encoded)
        for data in (b'', b'\x02' + bytes(8), b'\x00' + (2).to_bytes(4, 'big') + b'x'):
            with self.assertRaises(InvalidData):
                unpack(data)


try:
    from lupa import LuaRuntime
except ImportError:
    LuaRuntime = None


@unittest.skipUnless(LuaRuntime, 'Lupa not installed; synthetic runtime comparison omitted')
class TrustedSyntheticRuntimeTests(unittest.TestCase):
    def test_fixed_synthetic_program_agrees_without_running_samples(self):
        # The code here is trusted, hardcoded test data; neither samples nor
        # user-supplied Lua nor deobfuscation output of a sample is executed.
        source = r'''local mark="\069\088\070\049"; local count=0;
          local t=setmetatable({}, {__index=function() count=count+1; return 7 end});
          local a=(4+5)*6; local f=2.0+3.0;
          local x=(false and error("not called")) or t.foo;
          return mark,a,math.type(a),f,math.type(f),x,count'''
        candidate = normalize(source).source
        def run(code):
            lua = LuaRuntime(unpack_returned_tuples=True, register_eval=False,
                             register_builtins=False, max_memory=16 * 1024 * 1024)
            return lua.execute(code)
        self.assertEqual(run(source), run(candidate))


if __name__ == '__main__':
    unittest.main()
