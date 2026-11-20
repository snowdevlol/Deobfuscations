"""Static tests for the narrow reading candidate. Never executes Lua."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from lua_parse import parse
from luaparser import astnodes as N
from v11_final_candidate import (_decode_string, _lua_bytes, recover_call,
                                  render_candidate)
from v11_final_static import Instruction, Unsupported


def encode_fixture(data, key, seed):
    # Independent synthetic inverse of the byte arithmetic (not sample Lua).
    state = (seed * 193 + 911 + len(key) * 17) % 65536
    for index, byte in enumerate(key, 1):
        state = (state * 109 + byte * 3 + index * 29 + seed) % 65536
    previous = (seed + len(key) * 31) % 256
    out = bytearray()
    for index, value in enumerate(data, 1):
        k = key[(index - 1) % len(key)]
        mask = (state + state // 128 + k * 5 + index * 7 + seed) % 256
        byte = (value + mask + previous) % 256
        out.append(byte)
        previous = byte
        state = (state * 3 + byte * 13 + k * 11 + index + seed * 5) % 65536
    return bytes(out)


def op(code, fields=None, children=()):
    return Instruction(code, tuple(sorted((fields or {}).items())), tuple(children))


def fixture_window():
    def load(index):
        return op(30719, {1: 6, 2: (1646, 28000), 3: (1646, index), 4: b'\xe8\xdd\x01'})
    def args(index, seed):
        return op(25691, children=(op(7636, {1: 7, 3: (1646, index)}),
                                   op(7616, {1: 8, 3: (17563, seed)})))
    nop = op(10581)
    return [op(19811, {1: 4, 2: (17563, 5), 3: (12176, 3), 4: b'\x02'}),
            load(28699), args(28692, 9), nop,
            op(11829, {1: 5, 2: (17563, 1), 3: (17563, 3), 4: b'\x01\x07'}),
            op(24245, children=(op(2527, {1: 4, 3: (12176, 5)}),
                                  op(7636, {1: 5, 3: (12176, 1)}), load(28693))),
            nop, nop, args(28694, 42), nop,
            op(11829, {1: 5, 2: (17563, -1), 3: (17563, 3), 4: b'\x01\x07'}),
            op(11829, {1: 4, 2: (17563, 0), 3: (17563, -1), 4: b'\x00\x02'})]


class CandidateTests(unittest.TestCase):
    def test_synthetic_decoder_inverse_for_text_and_binary(self):
        for data, key, seed in [(b'synthetic call', b'fixture-key', 73),
                                (bytes(range(256)), bytes(range(1, 17)), 0),
                                (b'', b'x', 255)]:
            with self.subTest(data=data):
                self.assertEqual(_decode_string(encode_fixture(data, key, seed), key, seed), data)
        for data, key, seed in [(b'data', b'', 0), (b'x', b'k', 256), (b'x' * 65537, b'k', 1)]:
            with self.assertRaises(Unsupported):
                _decode_string(data, key, seed)

    def test_lua_rendering_preserves_arbitrary_bytes_without_executing(self):
        for value in (b'quote " slash \\ and 123', b'\x00\xff\n\x019', b'', b'hello'):
            ast = parse('return ' + _lua_bytes(value))
            literal = ast.body.body[0].values[0]
            self.assertIsInstance(literal, N.String)
            # luaparser normalizes byte escapes >= 128 through UTF-8; it is
            # used for syntax only. Exact ASCII behavior remains comparable.
            if all(b < 128 for b in value):
                self.assertEqual(literal.s, value)
        self.assertEqual(_lua_bytes(b'\x00\xff\n\x019'), '"\\000\\255\\010\\0019"')
        text = render_candidate(b'method', b'argument')
        self.assertIn('UNRESOLVED', text)
        self.assertIn('environment["method"]("argument")', text)
        parse(text)  # Parser only: no load/execute.

    def test_unrelated_input_fails_closed(self):
        with self.assertRaises(Unsupported):
            recover_call('return ({JaSB="not the format"}):entry()')

    @unittest.skipUnless(os.environ.get('GOOFY_FINAL_SAMPLE'), 'private V11 sample not supplied')
    def test_private_sample_candidate_and_cli_without_execution(self):
        sample = Path(os.environ['GOOFY_FINAL_SAMPLE'])
        name, value = recover_call(sample.read_text('utf8'))
        # These were recovered from the payload, not the user's stated source.
        self.assertEqual((name, value), (b'print', b'Hello World'))
        self.assertNotEqual(value, b'hello, world')
        output_text = render_candidate(name, value)
        self.assertIn('environment["print"]("Hello World")', output_text)
        parse(output_text)
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'candidate.lua'
            script = Path(__file__).with_name('v11_final_candidate.py')
            result = subprocess.run([sys.executable, str(script), str(sample), '-o', str(output)],
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(output.read_text('utf8'), output_text)
            again = subprocess.run([sys.executable, str(script), str(sample), '-o', str(output)],
                                   capture_output=True, text=True, timeout=30)
            self.assertNotEqual(again.returncode, 0)
            self.assertEqual(output.read_text('utf8'), output_text)


if __name__ == '__main__':
    unittest.main()
