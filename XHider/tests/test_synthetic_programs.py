"""Static synthetic VM payloads: no protected or recovered Lua is executed."""
import base64
import os
from pathlib import Path
import random
import subprocess
import tempfile
import unittest

from synthetic_programs import CASES, PAYLOAD, make_program, uint, write_samples

ROOT = Path(__file__).resolve().parents[1]
BANNER = '-- This File Deobfuscation With Arena Devs\n\n'


def expected_candidate(statements):
    lines = []
    for statement in statements:
        if statement[0] == 'text':
            value = statement[1].replace('\\', '\\\\').replace('"', '\\"')
            lines.append(f'print("{value}")')
        else:
            lines.append(f'print({statement[1] + statement[2]})')
    return BANNER + '\n'.join(lines) + '\n'


def interpret_test_image(wrapper):
    """Independent, deliberately tiny VM model; never evaluates Lua or URLs."""
    image = base64.a85decode(PAYLOAD.search(wrapper).group(2), ignorechars=b'')
    pos = 0
    def read(n):
        nonlocal pos
        value = int.from_bytes(image[pos:pos+n], 'little')
        pos += n
        return value
    assert read(3) == 1 and read(3) == 1
    offsets = [read(4) for _ in range(read(3))]
    count = read(3)
    code = [(read(1), read(3)) for _ in range(count)]
    base = pos
    constants = []
    for offset in offsets:
        pos = base + offset
        kind = read(1)
        if kind == 0:
            size = read(4)
            constants.append(image[pos:pos+size].decode('ascii'))
        elif kind == 1:
            constants.append(read(4))
        else:
            raise AssertionError('unexpected constant')
    # Each frame is a pair: values and its parent frame.
    frame = [[], None]
    output = []
    for opcode, operand in code:
        values, parent = frame
        if opcode == 0xf3:
            assert constants[operand-1] == 'print'
            values.append('synthetic-print')
        elif opcode == 0x48:
            frame = [[], frame]
        elif opcode == 0xb7:
            values.append(constants[operand-1])
        elif opcode == 0xb4:
            rhs, lhs = values.pop(), values.pop()
            assert isinstance(lhs, int) and isinstance(rhs, int)
            values.append(lhs + rhs)
        elif opcode == 0x7f:
            frame = [[values.copy()], parent]
        elif opcode == 0x36:
            assert parent is not None
            top = values[-1] if values else None
            frame = parent
            frame[0].append(top)
        elif opcode == 0x73:
            args, function = values.pop(), values.pop()
            assert function == 'synthetic-print' and isinstance(args, list)
            output.append(args)
            values.append([])
        elif opcode == 0x95:
            frame = [[], parent]
        elif opcode == 0xa7:
            break
        else:
            raise AssertionError(f'unexpected opcode {opcode:02x}')
    return output


class SyntheticProgramTests(unittest.TestCase):
    def test_sample_inputs_are_reproducible_and_bounded(self):
        with tempfile.TemporaryDirectory() as tmp:
            write_samples(tmp)
            for name in CASES:
                for suffix in ('expected.lua', 'synthetic.lua'):
                    self.assertEqual((Path(tmp)/(name+'.'+suffix)).read_bytes(),
                                     (ROOT/'Samples/synthetic'/(name+'.'+suffix)).read_bytes())
        for statements in ([], [('bad', 1)], [('sum', -1, 2)], [('text', '\n')]):
            with self.assertRaises((ValueError, UnicodeError)):
                make_program(statements)
        with self.assertRaises(ValueError):
            make_program([('text', 'a')], b'no VM image')

    @unittest.skipUnless(os.getenv('XHIDER_TEST_EXECUTABLE'), 'requires a built worker')
    def test_generated_inputs_with_known_expected_statements(self):
        rng = random.Random(6124)
        cases = list(CASES.items()) + [
            ('empty', [('text', '')]),
            ('repeated', [('text', 'repeat'), ('text', 'repeat'), ('sum', 1, 2)]),
        ] + [
            (f'random-{i}', [('text', f'synthetic_{i:02}_{rng.randrange(100000)}'),
                             ('sum', rng.randrange(10000), rng.randrange(10000))])
            for i in range(24)]
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'input.lua', Path(tmp)/'output.lua'
            for name, statements in cases:
                with self.subTest(name=name):
                    wrapper, _ = make_program(statements)
                    expected_values = [[s[1]] if s[0] == 'text' else [s[1] + s[2]] for s in statements]
                    self.assertEqual(interpret_test_image(wrapper), expected_values)
                    inp.write_bytes(wrapper)
                    result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)],
                                            capture_output=True, timeout=20)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn(b'XHIDER_MISSING_OR_UNKNOWN=0', result.stdout)
                    self.assertNotIn(b'XHIDER_PARTIAL_IMAGE=1', result.stdout)
                    self.assertEqual(out.read_text(), expected_candidate(statements))
                    if name in CASES:
                        self.assertEqual(out.read_bytes(), (ROOT/'Samples/synthetic'/(name+'.candidate.lua')).read_bytes())

    @unittest.skipUnless(os.getenv('XHIDER_TEST_EXECUTABLE'), 'requires a built worker')
    def test_nested_call_arguments_and_return(self):
        # Synthetic VM instructions and modified handler bodies inside the
        # public wrapper. Tests the child argument/return handlers and an
        # immediately invoked closure, without running the Lua output.
        source = (ROOT/'tests/fixtures/direct_basic_1.lua').read_bytes()
        push = b'if C==0X13 then B[x]=not B[x]end'
        ret = b'if C==0b1__001__0 then return{}end'
        frame = b'if C==0X20 then x=x-0x1 end'
        self.assertEqual(source.count(push), 1)
        self.assertEqual(source.count(ret), 1)
        self.assertEqual(source.count(frame), 1)
        source = source.replace(push, b'if C==0X13 then x=x+1 B[x]=r[o[V]] end', 1)
        source = source.replace(ret, b'if C==0b1__001__0 then return B[x] end', 1)
        source = source.replace(frame, b'if C==0X20 then B=B[0] x=B.l end', 1)
        instructions = [(0x8c,0), (0xea,2), (0x20,0),  # discard temporary frame
                        (0x22,1), (0x8c,0), (0xd8,2), (0x8c,0),
                        (0xea,2), (0x98,0), (0x37,0), (0x68,0), (0x27,0),
                        (0x98,0), (0x37,0), (0x68,0), (0x2a,0),
                        (0x98,0), (0x12,0),  # end root
                        (0x13,1), (0x98,0), (0x12,0)]  # child returns argument
        constants = [b'print', b'hello']
        packed = [b'\0'+uint(len(c),4)+c for c in constants]
        image = (uint(2,3)+uint(1,3)+uint(19,3)+uint(2,3)+uint(0,4)+uint(len(packed[0]),4)+
                 uint(len(instructions),3)+b''.join(bytes([op])+uint(value,3) for op,value in instructions)+b''.join(packed))
        match = PAYLOAD.search(source)
        source = source[:match.start(2)] + base64.a85encode(image) + source[match.end(2):]
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'input.lua', Path(tmp)/'output.lua'
            inp.write_bytes(source)
            result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(b'XHIDER_MISSING_OR_UNKNOWN=0', result.stdout)
            candidate = out.read_text()
            self.assertIn('function(arg1)', candidate)
            self.assertIn('return arg1', candidate)
            self.assertIn('end)("hello")', candidate)
            if os.environ.get('XHIDER_TEST_LUAC'):
                parsed = subprocess.run([os.environ['XHIDER_TEST_LUAC'], '-p', str(out)], capture_output=True, timeout=10)
                self.assertEqual(parsed.returncode, 0, parsed.stderr)
            # Root argument lifting would generate undeclared parameter names;
            # keep a labelled partial result rather than inventing globals.
            offset = 3+2*3+3+2*4+3
            altered_image = bytearray(image)
            altered_image[offset:offset+4] = bytes([0x13])+uint(1,3)
            match = PAYLOAD.search(source)
            inp.write_bytes(source[:match.start(2)]+base64.a85encode(altered_image)+source[match.end(2):])
            root = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertIn(b'XHIDER_PARTIAL_IMAGE=1', root.stdout)
            for invalid_arg in (0, 65):
                altered_image = bytearray(image)
                altered_image[offset+18*4:offset+19*4] = bytes([0x13])+uint(invalid_arg,3)
                inp.write_bytes(source[:match.start(2)]+base64.a85encode(altered_image)+source[match.end(2):])
                bounded = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
                self.assertIn(b'XHIDER_PARTIAL_IMAGE=1', bounded.stdout)
            # Alter the used argument handler: it must not be guessed.
            inp.write_bytes(source.replace(b'B[x]=r[o[V]]', b'B[x]=r[o[V]]+1', 1))
            result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)], capture_output=True, timeout=20)
            self.assertIn(b'XHIDER_MISSING_OR_UNKNOWN=1', result.stdout)
            self.assertNotIn('-- unresolved pc=', out.read_text())

    @unittest.skipUnless(os.getenv('XHIDER_TEST_EXECUTABLE'), 'requires a built worker')
    def test_unknown_used_opcode_falls_back_without_inventing_source(self):
        source, _ = make_program([('sum', 17, 25)])
        match = PAYLOAD.search(source)
        image = bytearray(base64.a85decode(match.group(2), ignorechars=b''))
        # Image structure: 1 function, 3 constants; add is the fifth opcode.
        instruction_start = 3 + 3 + 3 + 3*4 + 3
        self.assertEqual(image[instruction_start + 4*4], 0xb4)
        image[instruction_start + 4*4] = 0x9f  # unrecognized in the template
        changed = source[:match.start(2)] + base64.a85encode(image) + source[match.end(2):]
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'input.lua', Path(tmp)/'output.txt'
            inp.write_bytes(changed)
            result = subprocess.run([os.environ['XHIDER_TEST_EXECUTABLE'], str(inp), str(out)],
                                    capture_output=True, timeout=20)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(b'XHIDER_PARTIAL_IMAGE=1', result.stdout)
            self.assertIn('NOT recovered source', out.read_text())


if __name__ == '__main__':
    unittest.main()
