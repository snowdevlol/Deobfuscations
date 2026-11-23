"""Static tests plus optional execution of exact hash-pinned trusted synthetic code."""
import hashlib
import json
import os
import random
import re
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inspect_azt as a
import candidate

FIXTURE = ROOT / 'tests' / 'fixtures'
WRAPPER = (FIXTURE / 'generated-wrapper.lua').read_bytes()
ORACLES = json.loads((FIXTURE / 'generator-oracles.json').read_text())


def make_sample(oracle):
    marker, end = b'N3=[==[', b']==]'
    start = WRAPPER.index(marker) + len(marker)
    stop = WRAPPER.index(end, start)
    result = WRAPPER[:start] + oracle['payload'].encode() + WRAPPER[stop:]
    match = re.search(rb'(?<![A-Za-z0-9_])t=\{([0-9,]+)\}', result)
    return result[:match.start(1)] + ','.join(map(str, oracle['words'])).encode() + result[match.end(1):]


def encode_lph(data):
    """Test-only independent encoder for exercising damaged containers."""
    data += b'\0' * ((-len(data)) % 4)
    blocks = []
    for pos in range(0, len(data), 4):
        n = int.from_bytes(data[pos:pos + 4], 'little')
        chars = []
        for _ in range(5):
            chars.append(chr(38 + n % 85))
            n //= 85
        blocks.append(''.join(reversed(chars)))
    result = ''.join(blocks)
    for short, expanded in a.DICTIONARY.items():
        result = result.replace(expanded, short)
    return 'LPH&' + result


def modified_sections(pool_fn=lambda b: b, ast_fn=lambda b: b, ir_fn=lambda b: b):
    sample = ORACLES[0]
    words = sample['words']
    wire = a.decode_lph(sample['payload'])
    tag, nonce, psize, asize, isize = struct.unpack('<IIIII', wire[:20])
    key = bytes((words[m] ^ (nonce >> ((m % 4) * 8))) & 255 for m in range(16))
    plain = a.rc4(wire[20:20 + psize + asize + isize], key)
    ast_key = bytes((words[m] >> ((m % 4) * 8)) & 255 for m in range(16))
    pool = pool_fn(plain[:psize])
    ast = ast_fn(a.rc4(plain[psize:psize + asize], ast_key))
    ir = ir_fn(plain[psize + asize:])
    encrypted = a.rc4(pool + a.rc4(ast, ast_key) + ir, key)
    payload = encode_lph(struct.pack('<IIIII', tag, nonce, len(pool), len(ast), len(ir)) + encrypted)
    return make_sample(dict(sample, payload=payload))



class GeneratorTests(unittest.TestCase):
    def test_real_generator_seeds_and_ast_pool_oracles(self):
        for sample in ORACLES:
            with self.subTest(seed=sample['seed']):
                result = a.inspect(make_sample(sample))
                self.assertEqual(result['status'], 'unverified_analysis')
                self.assertEqual(result['ast_sha256'], sample['ast_sha256'])
                self.assertEqual([{'type': c['type'], 'raw_hex': c['raw_hex']} for c in result['constants']], sample['pool'])
                self.assertEqual(result['ast'][0]['kind'], 'runtime_guard')
                self.assertEqual(result['container_tag'], 'matched (not authentication)')
                self.assertTrue(result['ir_records_raw'])
        self.assertEqual(a.inspect(WRAPPER)['ast_sha256'], ORACLES[0]['ast_sha256'])
        # The same profile emits permuted numeric IR for different seeds.
        a0 = a.inspect(make_sample(ORACLES[0]))['ir_records_raw'][0][0]
        a1 = a.inspect(make_sample(ORACLES[1]))['ir_records_raw'][0][0]
        self.assertNotEqual(a0, a1)

    def test_known_structure_and_constants(self):
        result = a.inspect(WRAPPER)
        self.assertEqual([x['kind'] for x in result['ast']], ['runtime_guard', 'local', 'call_statement'])
        values = [v.get('byte_text_latin1') for v in result['constants']]
        self.assertIn('AZT sample alpha', values)
        self.assertTrue(any(v.get('value') == 12.5 for v in result['constants']))
        numeric = a.inspect(make_sample(ORACLES[2]))
        self.assertEqual([x['kind'] for x in numeric['ast']], ['runtime_guard', 'local', 'numeric_for', 'call_statement'])

    def test_changed_wrapper_and_invalid_payload_are_rejected(self):
        for bad in [WRAPPER.replace(b'return setmetatable', b'return setmetatablf', 1),
                    WRAPPER.replace(b'LPH&', b'LPH!', 1),
                    WRAPPER.replace(b'N3=[==[', b'N4=[==[', 1),
                    WRAPPER[:100], WRAPPER + b'-- changed', b'x' * (a.MAX_INPUT + 1)]:
            with self.subTest(length=len(bad)), self.assertRaises(a.InspectError):
                a.inspect(bad)
        first = ORACLES[0]
        changed = dict(first, words=[first['words'][0] ^ 1] + first['words'][1:])
        with self.assertRaisesRegex(a.InspectError, 'checksum'):
            a.inspect(make_sample(changed))

    def test_candidates_are_labeled_and_cover_generated_constructs(self):
        outputs = {x['seed']: candidate.render(a.inspect(make_sample(x))) for x in ORACLES}
        for output in outputs.values():
            self.assertTrue(output.startswith('-- AZT UNVERIFIED AST CANDIDATE'))
            self.assertIn('runtime guard omitted', output)
        self.assertIn('local x = "AZT sample alpha";\n(print)(x, 12.5);', outputs[42])
        self.assertIn('local function twice(n)', outputs[314159])
        self.assertIn('for i = 1.0, 5.0 do', outputs[987654321])
        self.assertIn('(obj).x += 1.0;', outputs[700])
        self.assertIn('for k, v in (pairs)(', outputs[701])
        self.assertIn('(if true then "a" else "b")', outputs[702])
        self.assertIn('function obj:method(x)', outputs[703])
        self.assertIn(r'"A\0009\255"', outputs[704])
        self.assertIn('return (f)();', outputs[704])

    def test_independent_random_samples_match_generator_oracles(self):
        root = ROOT / 'samples'
        manifest = json.loads((root / 'manifest.json').read_text())
        samples = manifest['samples']
        self.assertEqual(len(samples), 3)
        self.assertEqual(len({item['seed'] for item in samples}), 3)
        first_opcodes = set()
        for sample in samples:
            with self.subTest(name=sample['name']):
                original = (root / 'original' / sample['name']).read_bytes()
                encrypted = (root / 'encrypted' / sample['name']).read_bytes()
                self.assertEqual(hashlib.sha256(original).hexdigest(), sample['original_sha256'])
                self.assertEqual(hashlib.sha256(encrypted).hexdigest(), sample['encrypted_sha256'])
                result = a.inspect(encrypted)
                self.assertEqual(result['ast_sha256'], sample['ast_sha256'])
                self.assertEqual([{'type': c['type'], 'raw_hex': c['raw_hex']} for c in result['constants']], sample['pool'])
                self.assertEqual(result['status'], 'unverified_analysis')
                self.assertTrue(candidate.render(result).startswith('-- AZT UNVERIFIED'))
                first_opcodes.add(result['ir_records_raw'][0][0])
        self.assertEqual(len(first_opcodes), 3)

    @unittest.skipUnless(os.environ.get('AZT_LUAU_COMPILE'), 'Luau syntax compiler not configured')
    def test_random_sample_candidate_syntax_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            for source in sorted((ROOT / 'samples' / 'encrypted').glob('*.lua')):
                with self.subTest(sample=source.name):
                    path = Path(tmp) / 'candidate.luau'
                    path.write_text(candidate.render(a.inspect(source.read_bytes())))
                    original = ROOT / 'samples' / 'original' / source.name
                    check_original = subprocess.run([os.environ['AZT_LUAU_COMPILE'], str(original)], capture_output=True, timeout=10)
                    self.assertEqual(check_original.returncode, 0, check_original.stderr.decode(errors='replace'))
                    proc = subprocess.run([os.environ['AZT_LUAU_COMPILE'], str(path)], capture_output=True, timeout=10)
                    self.assertEqual(proc.returncode, 0, proc.stderr.decode(errors='replace'))

    @unittest.skipUnless(os.environ.get('AZT_TEST_LUAU'), 'trusted synthetic Luau runtime not configured')
    def test_trusted_synthetic_candidates_match_original_observations(self):
        # Run only these hand-reviewed originals and exact hash-pinned decoded
        # candidates. Never execute an obfuscated wrapper or unknown inputs.
        cases = [
            ('sample-01.lua', '6322a64c2b4b8ebb4f490addaa29168ac77abdce921afd0f4d2a7af37c18f86d',
             'fd415b148bd514d93f3350502237a58e859693c3edfbea935f90b69f9c5ad335',
             'AZT alpha\t21\t3\nRETURN\tnil\n'),
            ('sample-02.lua', 'a56f61a6250ef9c59a2422d782e2a40793775266e989f184ae518e788ba8a1f1',
             'bb386b47b7d8c2ff1709ecc177872023c48e3bb125f2c76a668d43db326a79e4',
             'Sapphire\thigh\t12\nRETURN\tnil\n'),
            ('sample-03.lua', 'a5ad4b98b01be748c82a71c3e6a51536cd5891537549920e8555e579debb7a44',
             '08c5ddd778fd20892d47291fd37a51adb3f43f2dc45f5c53f6f095820e7efb6d',
             'AZT gamma\t1\tone\nAZT gamma\t2\ttwo\nAZT gamma\t3\tthree\nRETURN\t3\tone|two|three\n'),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'trusted-synthetic.luau'
            for name, original_hash, candidate_hash, expected in cases:
                with self.subTest(name=name):
                    original = (ROOT / 'samples' / 'original' / name).read_bytes()
                    encrypted = (ROOT / 'samples' / 'encrypted' / name).read_bytes()
                    preview = candidate.render(a.inspect(encrypted)).encode('utf-8')
                    # These checks are fixed in this test, not read from the
                    # mutable manifest or from an arbitrary user input.
                    self.assertEqual(hashlib.sha256(original).hexdigest(), original_hash)
                    self.assertEqual(hashlib.sha256(preview).hexdigest(), candidate_hash)
                    outputs = []
                    for code in (original, preview):
                        harness = (b'local function synthetic_entry()\n' + code +
                                   b'\nend\nlocal r=synthetic_entry()\n'
                                   b'if type(r)=="table" then print("RETURN",#r,table.concat(r,"|")) '
                                   b'else print("RETURN",tostring(r)) end\n')
                        path.write_bytes(harness)
                        proc = subprocess.run([os.environ['AZT_TEST_LUAU'], str(path)], capture_output=True, text=True, timeout=5)
                        self.assertEqual(proc.returncode, 0, proc.stderr)
                        outputs.append(proc.stdout)
                    self.assertEqual(outputs, [expected, expected])

    def test_atomic_output_preserves_input_and_existing_output_on_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            source = tmp / 'input.lua'
            source.write_bytes(WRAPPER)
            bad = tmp / 'invalid.lua'
            bad.write_bytes(WRAPPER + b'-- modified')
            output = tmp / 'report.txt'
            hardlink = tmp / 'input-link.lua'
            os.link(source, hardlink)
            symlink = tmp / 'input-symlink.lua'
            symlink.symlink_to(source)
            for cli in ('inspect_azt.py', 'candidate.py'):
                cmd = [sys.executable, str(ROOT / cli)]
                for alias in (source, hardlink, symlink):
                    proc = subprocess.run(cmd + [str(source), '-o', str(alias)], capture_output=True, timeout=5)
                    self.assertEqual(proc.returncode, 2, proc.stderr)
                    self.assertEqual(source.read_bytes(), WRAPPER)
                    self.assertEqual(proc.stdout, b'')
                fifo = tmp / 'destination-fifo'
                if not fifo.exists(): os.mkfifo(fifo)
                other = tmp / 'other.txt'
                other.write_text('untouched')
                other_link = tmp / 'other-link'
                if not other_link.exists(): other_link.symlink_to(other)
                for destination in (fifo, other_link):
                    proc = subprocess.run(cmd + [str(source), '-o', str(destination)], capture_output=True, timeout=5)
                    self.assertEqual(proc.returncode, 2, proc.stderr)
                    self.assertEqual(other.read_text(), 'untouched')
                    self.assertTrue(fifo.exists())
                    self.assertTrue(other_link.is_symlink())
                output.write_text('old result')
                proc = subprocess.run(cmd + [str(bad), '-o', str(output)], capture_output=True, timeout=5)
                self.assertEqual(proc.returncode, 2)
                self.assertEqual(output.read_text(), 'old result')
                proc = subprocess.run(cmd + [str(source), '-o', str(output)], capture_output=True, timeout=5)
                self.assertEqual(proc.returncode, 0, proc.stderr)
                self.assertEqual(proc.stdout, b'')
                self.assertNotEqual(output.read_text(), 'old result')
                self.assertFalse(list(tmp.glob('.azt-*')))

    def test_candidate_rejects_invalid_identifiers(self):
        report = a.inspect(WRAPPER)
        local = report['ast'][1]
        item = report['constants'][local['names'][0] - 1]
        item['byte_text_latin1'] = 'end'
        with self.assertRaisesRegex(a.InspectError, 'identifier'):
            candidate.render(report)

    def test_requested_compiler_failure_does_not_publish_candidate(self):
        from unittest.mock import patch
        with patch('candidate.subprocess.run', side_effect=subprocess.TimeoutExpired('luau-compile', 10)):
            with self.assertRaisesRegex(a.InspectError, 'timed out'):
                candidate.validate_candidate('-- test', '/trusted/compiler')
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / 'candidate.txt'
            output.write_text('previous output')
            proc = subprocess.run([sys.executable, str(ROOT / 'candidate.py'), str(FIXTURE / 'generated-wrapper.lua'),
                                   '--luau-compile', str(Path(tmp) / 'missing'), '-o', str(output)], capture_output=True, timeout=5)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(output.read_text(), 'previous output')
            self.assertEqual(proc.stdout, b'')
            bad_compiler = Path(tmp) / 'bad-compiler'
            bad_compiler.write_text('#!/usr/bin/env python3\nraise SystemExit(1)\n')
            bad_compiler.chmod(0o700)
            proc = subprocess.run([sys.executable, str(ROOT / 'candidate.py'), str(FIXTURE / 'generated-wrapper.lua'),
                                   '--luau-compile', str(bad_compiler), '-o', str(output)], capture_output=True, timeout=5)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(output.read_text(), 'previous output')
            self.assertIn(b'Luau compile check failed', proc.stderr)

    @unittest.skipUnless(os.environ.get('AZT_LUAU_COMPILE'), 'Luau syntax compiler not configured')
    def test_optional_compiler_cli_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / 'candidate.txt'
            proc = subprocess.run([sys.executable, str(ROOT / 'candidate.py'), str(FIXTURE / 'generated-wrapper.lua'),
                                   '--luau-compile', os.environ['AZT_LUAU_COMPILE'], '-o', str(output)], capture_output=True, timeout=15)
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertTrue(output.read_text().startswith('-- AZT UNVERIFIED'))
            with self.assertRaisesRegex(a.InspectError, 'compile check failed'):
                candidate.validate_candidate('local =', os.environ['AZT_LUAU_COMPILE'])

    def test_candidate_expansion_budget_counts_repeated_constants(self):
        report = a.inspect(WRAPPER)
        item = report['constants'][7]
        item['raw_hex'] = (b'A' * 100000).hex()
        report['ast'] = [{'kind': 'return', 'values': [{'kind': 'constant', 'index': 8}] * 12}]
        with self.assertRaisesRegex(a.InspectError, 'expansion'):
            candidate.render(report)

    @unittest.skipUnless(os.environ.get('AZT_LUAU_COMPILE'), 'Luau syntax compiler not configured')
    def test_candidates_parse_as_luau_without_execution(self):
        with tempfile.TemporaryDirectory() as tmp:
            for sample in ORACLES:
                with self.subTest(seed=sample['seed']):
                    path = Path(tmp) / 'candidate.luau'
                    path.write_text(candidate.render(a.inspect(make_sample(sample))))
                    result = subprocess.run([os.environ['AZT_LUAU_COMPILE'], str(path)], capture_output=True, timeout=10)
                    self.assertEqual(result.returncode, 0, result.stderr.decode(errors='replace'))

    def test_cli_output_and_non_regular_input(self):
        proc = subprocess.run([sys.executable, str(ROOT / 'inspect_azt.py'), str(FIXTURE / 'generated-wrapper.lua')],
                              capture_output=True, timeout=5)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(json.loads(proc.stdout)['status'], 'unverified_analysis')
        candidate_proc = subprocess.run([sys.executable, str(ROOT / 'candidate.py'), str(FIXTURE / 'generated-wrapper.lua')], capture_output=True, timeout=5)
        self.assertEqual(candidate_proc.returncode, 0, candidate_proc.stderr)
        self.assertTrue(candidate_proc.stdout.startswith(b'-- AZT UNVERIFIED AST CANDIDATE'))
        with tempfile.TemporaryDirectory() as tmp:
            fifo = Path(tmp) / 'fifo'
            os.mkfifo(fifo)
            proc = subprocess.run([sys.executable, str(ROOT / 'inspect_azt.py'), str(fifo)], capture_output=True, timeout=5)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, b'')
            proc = subprocess.run([sys.executable, str(ROOT / 'candidate.py'), str(fifo)], capture_output=True, timeout=5)
            self.assertEqual(proc.returncode, 2)
            self.assertEqual(proc.stdout, b'')
            modified = Path(tmp) / 'modified.lua'
            modified.write_bytes(WRAPPER + b'-- modified')
            for cli in ('inspect_azt.py', 'candidate.py'):
                proc = subprocess.run([sys.executable, str(ROOT / cli), str(modified)], capture_output=True, timeout=5)
                self.assertEqual(proc.returncode, 2)
                self.assertEqual(proc.stdout, b'')


class MalformedTests(unittest.TestCase):
    def test_base85_and_rc4_known_vector(self):
        self.assertEqual(a.rc4(b'Plaintext', b'Key').hex(), 'bbf316e8d940af0ad3')
        for val in ['nope', 'LPH&abc', 'LPH&{a', 'LPH&zzzzz', 'LPH&\nxxxx']:
            with self.subTest(val=val), self.assertRaises(a.InspectError): a.decode_lph(val)

    def test_ast_rejects_unknown_tags_refs_lengths_and_depth(self):
        pool = [{'type': 'string'}]
        cases = [struct.pack('<I', 1) + b'\xff', struct.pack('<I', 0xffffffff),
                 struct.pack('<I', 1) + b'\x0f' + struct.pack('<I', 2),
                 struct.pack('<I', 1) + b'\x0e' + b'\x22' * 100 + b'\x14']
        for data in cases:
            with self.subTest(data=data[:10]), self.assertRaises(a.InspectError):
                r = a.AstReader(data, pool); r.block(0); r.done()

    def test_damaged_sections_rejected_even_with_valid_wrapper_and_container(self):
        def replace(data, offset, value):
            return data[:offset] + bytes([value]) + data[offset + 1:]
        samples = [
            (modified_sections(pool_fn=lambda b: replace(b, 4, 0xff)), 'constant metadata'),
            (modified_sections(ast_fn=lambda b: replace(b, 4, 0xff)), 'statement tag'),
            (modified_sections(ast_fn=lambda b: b + b'\x00'), 'trailing data'),
            (modified_sections(ir_fn=lambda b: struct.pack('<I', 257) + b[4:]), 'IR count'),
            (modified_sections(ir_fn=lambda b: b[:-1] + bytes([b[-1] ^ 1])), 'IR trailer'),
        ]
        for payload, expected in samples:
            with self.subTest(expected=expected), self.assertRaisesRegex(a.InspectError, expected):
                a.inspect(payload)

    def test_seeded_ast_mutations_are_bounded_and_never_verified(self):
        rng = random.Random(0xA27)
        for case in range(128):
            def mutate(data):
                changed = bytearray(data)
                position = rng.randrange(len(changed))
                changed[position] ^= rng.randrange(1, 256)
                return bytes(changed)
            with self.subTest(case=case):
                damaged = modified_sections(ast_fn=mutate)
                try:
                    report = a.inspect(damaged)
                except a.InspectError:
                    continue
                self.assertEqual(report['status'], 'unverified_analysis')
                json.dumps(report, allow_nan=False)
                try:
                    output = candidate.render(report)
                except a.InspectError:
                    continue
                self.assertTrue(output.startswith('-- AZT UNVERIFIED'))

    def test_pool_bounds(self):
        for data in [b'', struct.pack('<I', 50000), struct.pack('<I', 1) + b'\x02\x01\x01' + struct.pack('<I', 7) + b'0'*7]:
            with self.subTest(data=data), self.assertRaises(a.InspectError): a.read_pool(data, [0] * 16)


if __name__ == '__main__':
    unittest.main()
