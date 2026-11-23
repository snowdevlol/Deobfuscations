# SPDX-License-Identifier: AGPL-3.0-only
import json
import os
from pathlib import Path
import random
import re
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import luac_inspect as li


def fixture(endian='little', size_t=8):
    def n(value, width=4): return value.to_bytes(width, endian)
    def s(value): return n(0, size_t) if value is None else n(len(value)+1, size_t) + value + b'\0'
    def inst(op, a=0, b=0, c=0): return op | (a << 6) | (c << 14) | (b << 23)
    def proto(words, constants=b'', count=0, kids=b'', kid_count=0, nups=0):
        return (s(None) + n(0) + n(0) + bytes([nups, 0, 2, 8]) + n(len(words)) +
                b''.join(n(word) for word in words) + n(count) + constants + n(kid_count) + kids + n(0)*3)
    child = proto([inst(30, b=1)], nups=2)
    code = [inst(36), inst(0, b=2), inst(4, b=1), inst(34, b=1), 0xffffffff, inst(30, b=1)]
    fp = struct.pack('<d' if endian == 'little' else '>d', 3.25)
    constants = b'\0\1\1\3' + fp + b'\4' + s(b'a\x00b')
    body = proto(code, constants, count=4, kids=child, kid_count=1)
    return b'\x1bLua' + bytes([0x51, 0, int(endian == 'little'), 4, size_t, 4, 8, 0]) + body


class LuaCInspectTests(unittest.TestCase):
    def test_both_endiannesses_and_word_sizes(self):
        for endian in ('little', 'big'):
            for size in (4, 8):
                with self.subTest(endian=endian, size=size):
                    report = li.inspect(fixture(endian, size))
                    self.assertEqual(report['endianness'], endian)
                    self.assertEqual(report['size_t_bytes'], size)
                    self.assertEqual(report['prototype_count'], 2)
                    self.assertEqual(report['instruction_count'], 7)
                    p = report['prototypes'][0]
                    self.assertEqual(p['children'], [1])
                    self.assertEqual([i['role'] for i in p['instructions']],
                                     ['instruction', 'closure-capture-word', 'closure-capture-word', 'instruction', 'setlist-extra-word', 'instruction'])
                    self.assertEqual(p['instructions'][4]['raw_value'], 0xffffffff)
                    self.assertEqual(p['constants'][2]['value'], '3.25')
                    self.assertEqual(p['constants'][3]['base64'], 'YQBi')

    def test_77_fixture_is_static_and_contains_expected_structure(self):
        sample = ROOT.parent / '77Fuscator/tests/sample-2753.luac'
        report = li.inspect(sample.read_bytes())
        self.assertEqual(report['prototype_count'], 17)
        self.assertEqual(report['instruction_count'], 809)
        self.assertEqual(report['prototypes'][0]['instructions'][0]['name'], 'GETGLOBAL')
        self.assertIn('not original Lua source', report['warning'])

    def test_rejects_corruption_version_abi_and_trailing_bytes(self):
        data = fixture()
        for cut in range(len(data)):
            with self.subTest(cut=cut), self.assertRaises(li.InvalidChunk):
                li.inspect(data[:cut])
        for offset, value in [(0, 0), (4, 0x54), (5, 1), (6, 4), (7, 8), (8, 2), (9, 8), (10, 4), (11, 1)]:
            bad = bytearray(data)
            bad[offset] = value
            with self.subTest(offset=offset), self.assertRaises(li.InvalidChunk):
                li.inspect(bytes(bad))
        with self.assertRaises(li.InvalidChunk):
            li.inspect(data + b'X')
        with self.assertRaises(li.InvalidChunk):
            li.inspect(b'\0' * (li.MAX_INPUT+1))

    def test_reject_bad_counts_tags_and_string_terminator(self):
        data = fixture()
        # root source is null; after line fields and flags comes code count.
        code_count = 12 + 8 + 4 + 4 + 4
        bad = bytearray(data)
        bad[code_count:code_count+4] = b'\xff'*4
        with self.assertRaises(li.InvalidChunk):
            li.inspect(bytes(bad))
        constants_start = code_count + 4 + 6*4 + 4
        bad = bytearray(data)
        bad[constants_start] = 0x7f
        with self.assertRaises(li.InvalidChunk):
            li.inspect(bytes(bad))
        bad = bytearray(data)
        string_end = data.index(b'a\x00b\x00') + 3
        bad[string_end] = 1
        with self.assertRaises(li.InvalidChunk):
            li.inspect(bytes(bad))

    def test_cli_and_same_path_and_invalid_source_preserve_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'in.luac', Path(tmp)/'out.json'
            inp.write_bytes(fixture())
            cmd = [sys.executable, str(ROOT / 'luac_inspect.py'), str(inp)]
            result = subprocess.run(cmd + ['-o', str(out)], capture_output=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(json.loads(out.read_bytes())['prototype_count'], 2)
            before = inp.read_bytes()
            result = subprocess.run(cmd + ['-o', str(inp)], capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(inp.read_bytes(), before)
            inp.write_bytes(b'not luac')
            before = out.read_bytes()
            result = subprocess.run(cmd + ['-o', str(out)], capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(out.read_bytes(), before)

    def test_source_check_never_sends_binary_or_runs_lua(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe, marker = Path(tmp)/'trusted-compiler', Path(tmp)/'called'
            exe.write_text('#!/usr/bin/python3\nimport sys\nfrom pathlib import Path\nPath('+repr(str(marker))+').write_text("called")\ndata=sys.stdin.buffer.read()\nassert sys.argv[1:]==["-p", "-"]\nif data.startswith(b"bad"):\n print("invalid",file=sys.stderr); sys.exit(1)\n')
            exe.chmod(0o755)
            for data in (fixture(), b'#!/usr/bin/lua\n' + fixture()):
                with self.assertRaises(li.InvalidChunk): li.check_source(data, str(exe))
                self.assertFalse(marker.exists())
            report = li.check_source(b'print("no Lua is executed")', str(exe))
            self.assertTrue(report['syntax_valid'])
            self.assertTrue(marker.exists())
            self.assertFalse(li.check_source(b'bad text', str(exe))['syntax_valid'])
            source, out = Path(tmp)/'source.lua', Path(tmp)/'existing.json'
            source.write_bytes(b'bad text'); out.write_bytes(b'keep')
            result = subprocess.run([sys.executable, str(ROOT/'luac_inspect.py'), str(source), '--check-source', '--luac', str(exe), '-o', str(out)], capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(json.loads(result.stdout)['syntax_valid'])
            self.assertEqual(out.read_bytes(), b'keep')

    def test_missing_compiler_and_timeout_fail_closed(self):
        with self.assertRaises(li.InvalidChunk):
            li.check_source(b'return 1', '/nonexistent/trusted-luac')
        with patch.object(li.shutil, 'which', return_value='/trusted/luac'), patch.object(li.subprocess, 'run', side_effect=subprocess.TimeoutExpired('luac', 8)):
            with self.assertRaises(li.InvalidChunk):
                li.check_source(b'return 1', 'luac')

    @unittest.skipUnless(os.environ.get('LUAC51'), 'set LUAC51 to a trusted Lua 5.1 compiler')
    def test_real_luac_oracle_on_trusted_synthetic_source(self):
        luac = os.environ['LUAC51']
        version = subprocess.run([luac, '-v'], capture_output=True, check=True)
        self.assertIn(b'Lua 5.1', version.stdout + version.stderr)
        source = b'local n=7; local function f(x) return x+n end; return f(2)'
        self.assertTrue(li.check_source(source, luac)['syntax_valid'])
        self.assertFalse(li.check_source(b'local =', luac)['syntax_valid'])
        with tempfile.TemporaryDirectory() as tmp:
            src, chunk = Path(tmp)/'trusted.lua', Path(tmp)/'trusted.luac'
            src.write_bytes(source)
            subprocess.run([luac, '-o', str(chunk), str(src)], check=True, timeout=10, cwd=tmp)
            # Only this locally generated trusted synthetic chunk is sent to luac.
            listing = subprocess.check_output([luac, '-p', '-l', '-l', str(chunk)], text=True, timeout=10, cwd=tmp)
            report = li.inspect(chunk.read_bytes())
            listed = re.findall(r'^\s*\d+\s+\[[-\d]+\]\s+([A-Z]+)\b', listing, re.MULTILINE)
            parsed = [ins['name'] for proto in report['prototypes'] for ins in proto['instructions']]
            self.assertEqual(parsed, listed)
            self.assertEqual(report['prototype_count'], 2)
            self.assertTrue(any(i['role'] == 'closure-capture-word' for p in report['prototypes'] for i in p['instructions']))


if __name__ == '__main__':
    unittest.main()
