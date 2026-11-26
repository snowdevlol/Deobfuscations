"""Compare the real worker's static output with a separate Python byte oracle.

Set XHIDER_TEST_EXECUTABLE to a built executable. Never runs Lua input/output.
"""
import base64
from collections import Counter
import hashlib
import os
from pathlib import Path
import random
import re
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def expected_report(image):
    cursor = 0
    def read(n):
        nonlocal cursor
        data = image[cursor:cursor+n]
        if len(data) != n:
            raise ValueError('truncated')
        cursor += n
        return int.from_bytes(data, 'little')
    entries = [read(3) for _ in range(read(3))]
    offsets = [read(4) for _ in range(read(3))]
    count = read(3)
    instructions = image[cursor:cursor+count*4]
    assert len(instructions) == count*4
    constant_base = cursor+count*4
    constants = []
    for offset in offsets:
        cursor = constant_base+offset
        kind = read(1)
        if kind == 0:
            length = read(4)
            constants.append('string base64='+base64.b64encode(image[cursor:cursor+length]).decode())
        else:
            length = 8 if kind == 3 else 4
            constants.append(f'type={kind} raw='+image[cursor:cursor+length].hex().upper())
    return entries, instructions, constants


@unittest.skipUnless(os.getenv('XHIDER_TEST_EXECUTABLE'), 'requires a built worker')
class DirectImageTests(unittest.TestCase):
    def check_image(self, source, image, source_candidate=False):
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'in.lua', Path(tmp)/'out.txt'
            inp.write_bytes(source)
            result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            if source_candidate:
                self.assertNotIn(b'XHIDER_PARTIAL_IMAGE=1', result.stdout)
            else:
                self.assertIn(b'XHIDER_PARTIAL_IMAGE=1', result.stdout)
            text = out.read_text()
            entries, instructions, constants = expected_report(image)
            self.assertIn('-- Function entry candidates: '+', '.join(map(str, entries)), text)
            for index, constant in enumerate(constants, 1):
                self.assertIn(f'-- constant[{index}] {constant}\n', text)
            rows = re.findall(r'^-- \d{5} ([A-F0-9]{2}) ([A-F0-9]{6})$', text, re.M)
            emitted = bytes.fromhex(''.join(a+b for a,b in rows))
            self.assertEqual(hashlib.sha256(emitted).digest(), hashlib.sha256(instructions).digest())
            evidence = text.split('-- Static evidence follows; source above is unverified.\n', 1)[-1] if source_candidate else text
            self.assertTrue(all(not line or line.startswith('-- ') for line in evidence.splitlines()))

    def test_public_direct_samples(self):
        for name in ('direct_basic_1.lua','direct_basic_b1.lua'):
            with self.subTest(name=name):
                source = (ROOT/'tests/fixtures'/name).read_bytes()
                match = re.search(rb'\[(=*)\[XHD:(.*?)\]\1\]', source, re.S)
                self.assertIsNotNone(match)
                image = base64.a85decode(match.group(2), ignorechars=b'')
                # Force fallback for the newly lifted nested VM so the byte
                # oracle can still compare every instruction in its report.
                if name == 'direct_basic_b1.lua':
                    altered = source.replace(b'Z[E]=v[X]', b'Z[E]=v[X]+0', 1)
                    self.assertNotEqual(altered, source)
                    source = altered
                else:
                    source = source.replace(b'table and table.unpack or unpack', b'(table and table.unpack or unpack)', 1)
                self.check_image(source, image)

    def test_nested_dispatch_evidence_is_bounded_and_not_semantics(self):
        samples = [(ROOT/'tests/fixtures/direct_basic_1.lua', (0x8a, 0xe5)),
                   (ROOT/'tests/fixtures/direct_basic_b1.lua', (0x9f,)),
                   (ROOT/'Samples/comparison/basic-b1-hi.encrypted.lua', (0x18, 0x82))]
        for path, unmatched in samples:
            name = path.name
            source = path.read_bytes()
            if name == 'direct_basic_b1.lua':
                altered = source.replace(b'Z[E]=v[X]', b'Z[E]=v[X]+0', 1)
                self.assertNotEqual(altered, source)
                source = altered
            if name != 'direct_basic_b1.lua':
                source = source.replace(b'table and table.unpack or unpack', b'(table and table.unpack or unpack)', 1)
            encoded = re.search(rb'\[(=*)\[XHD:(.*?)\]\1\]', source, re.S).group(2)
            image = base64.a85decode(encoded, ignorechars=b'')
            _, instructions, _ = expected_report(image)
            usage = Counter(instructions[::4])
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                inp, out = Path(tmp)/'in.lua', Path(tmp)/'out.txt'
                inp.write_bytes(source)
                result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
                self.assertEqual(result.returncode, 0, result.stderr)
                report = out.read_text()
                rows = re.findall(r'^-- opcode ([A-F0-9]{2}) uses=(\d+) selector-evidence=(none|1|ambiguous)(.*)$', report, re.M)
                self.assertEqual({int(op,16):int(count) for op,count,_,_ in rows}, usage)
                self.assertIn('NOT verified opcode semantics', report)
                for opcode in unmatched:
                    self.assertIn(f'-- opcode {opcode:02X} uses={usage[opcode]} selector-evidence=none', report)
                self.assertTrue(all(not line or line.startswith('-- ') for line in report.splitlines()))
                if name == 'direct_basic_1.lua':
                    # Duplicate one selector; never choose a body arbitrarily.
                    changed = source.replace(b'if C==0X13 then', b'if C==0X13 then end if C==0X13 then', 1)
                    self.assertNotEqual(changed, source)
                    inp.write_bytes(changed)
                    out.unlink()
                    result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn('-- opcode 13 uses=4 selector-evidence=ambiguous count=2', out.read_text())

    def test_nested_fibo_lifter_and_safe_fallback(self):
        source=(ROOT/'tests/fixtures/direct_basic_b1.lua').read_bytes()
        def run(data, directory, name):
            inp,out=directory/(name+'.lua'),directory/(name+'.out')
            inp.write_bytes(data)
            r=subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'],str(inp),str(out)],capture_output=True,timeout=20)
            self.assertEqual(r.returncode,0,r.stderr)
            return r.stdout,out.read_text()
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp)
            stdout,text=run(source,d,'original')
            self.assertNotIn(b'XHIDER_PARTIAL_IMAGE=1',stdout)
            self.assertIn(b'XHIDER_MISSING_OR_UNKNOWN=1',stdout)
            self.assertIn('while (v2) <= (10000) do',text)
            self.assertIn('print(v2)',text)
            self.assertNotIn('-- unresolved pc=',text)
            self.assertNotIn('base64=',text)
            diagnostic_out = d/'diagnostic.lua'
            diagnostic = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(ROOT/'tests/fixtures/direct_basic_b1.lua'), str(diagnostic_out)],
                capture_output=True, timeout=20, env={**os.environ, 'XHIDER_INCLUDE_OPCODE_DETAILS':'1'})
            self.assertEqual(diagnostic.returncode, 0, diagnostic.stderr)
            self.assertIn('-- unresolved pc=1 opcode=9F', diagnostic_out.read_text())
            # The same bytecode should lift after lexical renaming, without
            # baking in variable names or hashes. Skip strings and comments.
            names=['X','s','x','B','z','Z','E','w','a','W','O','v','R','m','p','M','V','L']
            replacements={n.encode():('renamed_'+str(i)).encode() for i,n in enumerate(names)}
            pattern=re.compile(rb'--[^\n]*|\[(=*)\[.*?\]\1\]|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[A-Za-z_][A-Za-z0-9_]*',re.S)
            renamed=pattern.sub(lambda m: replacements.get(m.group(),m.group()),source)
            self.assertNotEqual(renamed,source)
            renamed_stdout,renamed_text=run(renamed,d,'renamed')
            self.assertNotIn(b'XHIDER_PARTIAL_IMAGE=1',renamed_stdout)
            self.assertEqual(renamed_text,text)
            # Alter a known arithmetic handler: the operator in the output
            # must follow the validated handler rather than a fixed answer.
            plus=b'Z[E-0x1]=Z[E-0x1]+Z[E]E=E-0X1'
            minus=b'Z[E-0x1]=Z[E-0x1]-Z[E]E=E-0X1'
            self.assertIn(plus,source)
            _,minus_text=run(source.replace(plus,minus,1),d,'minus')
            self.assertIn('(v1) - (v2)',minus_text)
            # Change the constant in a synthetic copy of the image, then
            # re-encode it as ASCII85. No Lua is executed.
            match=re.search(rb'\[(=*)\[XHD:(.*?)\]\1\]',source,re.S)
            data=base64.a85decode(match.group(2),ignorechars=b'')
            needle=bytes.fromhex('01 10 27 00 00')
            self.assertEqual(data.count(needle),1)
            edited=data.replace(needle,bytes.fromhex('01 1b 00 00 00'),1)
            modified=source[:match.start(2)]+base64.a85encode(edited)+source[match.end(2):]
            _,modified_text=run(modified,d,'modified')
            self.assertIn('while (v2) <= (27) do',modified_text)
            # Unrecognized used handler must never be silently treated as
            # known; deliver the full partial report instead.
            changed=source.replace(b'Z[E]=v[X]',b'Z[E]=v[X]+0',1)
            changed_stdout,changed_text=run(changed,d,'changed')
            self.assertIn(b'XHIDER_PARTIAL_IMAGE=1',changed_stdout)
            self.assertIn('NOT recovered source',changed_text)
            self.assertIn('-- 00003 B7 010000',changed_text)
            # A duplicate opcode selector is ambiguous even when one body is
            # unrecognized; never choose the other matching handler.
            duplicate=source.replace(b'if M==0xb4 then',b'if M==0xb4 then arbitrary() end if M==0xb4 then',1)
            self.assertNotEqual(duplicate,source)
            duplicate_stdout,duplicate_text=run(duplicate,d,'duplicate')
            self.assertIn(b'XHIDER_PARTIAL_IMAGE=1',duplicate_stdout)
            self.assertIn('NOT recovered source',duplicate_text)

    def test_multi_function_nested_lift_and_fallback(self):
        for name in ('direct-basic', 'basic-b1-hi'):
            source = (ROOT/'Samples/comparison'/(name+'.encrypted.lua')).read_bytes()
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                inp, out = Path(tmp)/'in.lua', Path(tmp)/'out.lua'
                def run(data):
                    inp.write_bytes(data)
                    result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    return result.stdout, out.read_text()
                stdout, text = run(source)
                self.assertIn(b'XHIDER_MISSING_OR_UNKNOWN=2', stdout)
                self.assertIn('pcall(function()', text)
                self.assertIn('loadstring', text)
                self.assertNotIn('-- unresolved pc=', text)
                # Rewrite a dependency URL in the encoded image to confirm the
                # output comes from its constant, not a sample-specific value.
                encoded = re.search(rb'\[(=*)\[XHD:(.*?)\]\1\]', source, re.S)
                image = base64.a85decode(encoded.group(2), ignorechars=b'')
                original = b'https://github.com/TlDinhKhoi/Util/raw/refs/heads/main/ThongBao/ApiNoEncodeDuyBeo'
                replacement = original.replace(b'github.com', b'example.io')
                self.assertEqual(len(original), len(replacement))
                self.assertEqual(image.count(original), 1)
                updated = image.replace(original, replacement, 1)
                changed_url = source[:encoded.start(2)] + base64.a85encode(updated) + source[encoded.end(2):]
                url_stdout, url_text = run(changed_url)
                self.assertNotIn(b'XHIDER_PARTIAL_IMAGE=1', url_stdout)
                self.assertIn(replacement.decode(), url_text)
                self.assertNotIn(original.decode(), url_text)
                self.assertIn('loadstring', url_text)
                # Changing the closure factory invalidates the recognition.
                changed = re.sub(rb'return function\(\.\.\.\)return ([A-Za-z_][A-Za-z0-9_]*)\(', rb'return function(...)return 0+', source, count=1)
                self.assertNotEqual(changed, source)
                stdout, text = run(changed)
                self.assertIn(b'XHIDER_PARTIAL_IMAGE=1', stdout)
                self.assertIn('NOT recovered source', text)

    def test_checked_in_readable_candidates_are_reproducible(self):
        base = ROOT/'Samples/comparison'
        for name in ('hi','fibo','basic-b1-fibo','direct-basic','basic-b1-hi'):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                out=Path(tmp)/'candidate.lua'
                result=subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(base/(name+'.encrypted.lua')), str(out)],capture_output=True,timeout=20)
                self.assertEqual(result.returncode,0,result.stderr)
                self.assertEqual(out.read_bytes(), (base/(name+'.candidate.lua')).read_bytes())
                self.assertNotIn(b'-- unresolved pc=',out.read_bytes())
                self.assertNotIn(b'base64=',out.read_bytes())

    def test_quoted_container_sample(self):
        source = (ROOT/'tests/fixtures/other_variant.lua').read_bytes()
        raw = re.search(rb'local U="((?:[^"\\]|\\.)*)"', source).group(1)
        encoded = raw.decode('ascii').encode().decode('unicode_escape').encode('latin1')
        container = base64.a85decode(encoded, ignorechars=b'')
        key = bytes.fromhex('f5d1c6c5')
        def entry(offset):
            size = int.from_bytes(bytes(container[offset+i]^key[i] for i in range(4)), 'little')
            return bytes(v^key[i%4] for i,v in enumerate(container[offset+4:offset+4+size]))
        image = entry(94)
        self.assertEqual(entry(0), b'This file was protected with Xhider Obfuscator')
        altered = source.replace(b'O=function(B,a,U,X)', b'O = function(B,a,U,X)', 1)
        self.assertNotEqual(altered, source)
        # Force the partial path so the independent oracle can inspect every
        # image byte; the normal path now returns clean source instead.
        self.check_image(altered, image)
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'in.lua', Path(tmp)/'out.txt'
            inp.write_bytes(source)
            result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(b'XHIDER_MISSING_OR_UNKNOWN=1', result.stdout)
            report = out.read_text()
            self.assertIn('print("hi")', report)
            self.assertNotIn('-- unresolved pc=', report)
            self.assertNotIn('base64=', report)
            self.assertNotIn('Static evidence follows', report)
            # If runtime recognition fails, still retain the complete image.
            inp.write_bytes(altered)
            out.unlink()
            fallback = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertEqual(fallback.returncode, 0, fallback.stderr)
            self.assertIn(b'XHIDER_PARTIAL_IMAGE=1', fallback.stdout)
            fallback_report = out.read_text()
            self.assertIn('-- constant[2] text="hi"', fallback_report)
            for offset in (0, 50, 59, 64, 68, 76, 84, 175):
                self.assertIn(f'-- entry offset={offset} base64={base64.b64encode(entry(offset)).decode()}\n', fallback_report)
            self.assertNotIn('print("hi")', fallback_report)
            # Ambiguity and broken syntax must not produce a guessed report.
            bad_inputs = (source.replace(b'local R={0xF5,0xD1,0xC6;0xC5}', b'local A={0x01,0x02,0x03,0x04} local R={0xF5,0xD1,0xC6;0xC5}', 1),
                          source.replace(b'local X=n(U,0x0)', b'local X=n(U,0x1)', 1),
                          source.replace(b'local U="', b'local U="\\\\q', 1))
            for bad in bad_inputs:
                inp.write_bytes(bad)
                out.unlink(missing_ok=True)
                failed = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
                self.assertNotEqual(failed.returncode, 0)
                self.assertFalse(out.exists())

    def test_preview_is_escaped_and_signed_values_are_exact(self):
        strings = [b'hello "world"', b'unsafe\nprint(1)']
        blobs = [b'\0'+len(x).to_bytes(4,'little')+x for x in strings]
        blobs += [b'\1'+(4294967295).to_bytes(4,'little'), b'\2'+(4294967295).to_bytes(4,'little')]
        offsets, size = [], 0
        for blob in blobs:
            offsets.append(size)
            size += len(blob)
        image = bytes.fromhex('010000 010000')+len(blobs).to_bytes(3,'little')+b''.join(o.to_bytes(4,'little') for o in offsets)+bytes.fromhex('010000 00000000')+b''.join(blobs)
        source = b'return [=[XHD:'+base64.a85encode(image)+b']=]'
        self.check_image(source, image)
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'in.lua', Path(tmp)/'out.txt'
            inp.write_bytes(source)
            result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            report = out.read_text()
            self.assertNotIn('-- constant[2] text=', report)
            self.assertIn('-- constant[3] integer=4294967295', report)
            self.assertIn('-- constant[4] integer=-4294967295', report)
            self.assertTrue(all(not line or line.startswith('-- ') for line in report.splitlines()))

    def test_generated_direct_images(self):
        rng = random.Random(1487)
        for length in range(0, 15):
            # One function, one string, one instruction. Includes zero groups
            # and all ASCII85 trailing group lengths.
            value = bytes(rng.randrange(256) for _ in range(length))
            image = (bytes.fromhex('010000 010000 010000 00000000 010000 00000000 00')
                     + length.to_bytes(4,'little') + value)
            source = b'return [=[XHD:'+base64.a85encode(image)+b']=]'
            with self.subTest(length=length):
                self.check_image(source, image)


if __name__ == '__main__':
    unittest.main()
