"""Static and isolated synthetic regressions. Never executes untrusted input."""
import os
import struct
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules import deobfuscate, _emit
from deobfhercules.deserializer import Chunk, Instruction, deserialize
from deobfhercules.hercules_opcode import OPNAMES
from deobfhercules.lua54_bytecode import decode_instruction, parse as parse54
from deobfhercules.payload import decode_payload, decode_bytecode_encoder, find_bytecode_encoder_payload
from deobfhercules.vm_analysis import analyse_proto
from deobfhercules.vm_reconstruction import reconstruct

LUA = os.environ.get('HERCULES_TEST_LUA51')


def ins(name, **kw):
    return Instruction(S=OPNAMES.index(name), **kw)


def abc(name, a=0, b=0, c=0, mb=0, mc=0, raw=0):
    return struct.pack('<IBBHBBHH', raw, OPNAMES.index(name), 1, a, mb, mc, b, c)


def abx(name, a=0, bx=0, mb=0, raw=0):
    return struct.pack('<IBBHBBI', raw, OPNAMES.index(name), 2, a, mb, 0, bx)


def chunk_bytes(instructions, consts=(), children=(), up=0, params=0, stack=4, declared=None):
    parts = [bytes([up, params, stack]), struct.pack('<I', len(instructions)), *instructions,
             struct.pack('<I', len(consts) if declared is None else declared)]
    for c in consts:
        if isinstance(c, bool): parts.append(bytes([1, int(c)]))
        elif isinstance(c, (int, float)): parts.append(b'\x03' + struct.pack('<d', c))
        elif isinstance(c, bytes): parts.append(b'\x04' + struct.pack('<I', len(c)) + c)
        else: raise TypeError(c)
    parts.extend([struct.pack('<I', len(children)), *children])
    return b''.join(parts)


def candidate(c):
    r = reconstruct(analyse_proto(c, 'main'))
    if not r.source:
        raise AssertionError(r.reason)
    return r.source


def run_lua(script):
    if not LUA:
        raise unittest.SkipTest('set HERCULES_TEST_LUA51 to test trusted synthetic programs')
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'fixture.lua'
        path.write_text(script, encoding='utf-8')
        result = subprocess.run([LUA, str(path)], text=True, capture_output=True, timeout=5)
        if result.returncode:
            raise AssertionError(result.stderr)
        return result.stdout


class DecoderTests(unittest.TestCase):
    def test_records_false_zero_empty_and_nested_proto(self):
        child = chunk_bytes([abc('RETURN', b=1)], up=0, params=0, stack=1)
        blob = chunk_bytes([abx('LOADK', bx=0, mb=1, raw=0x12345678), abc('RETURN', b=2)],
                           [False, 0, b''], [child])
        root = deserialize(blob)
        self.assertIs(root.Constants[0], False)
        self.assertEqual(root.Constants[1], 0)
        self.assertEqual(root.Constants[2], '')
        self.assertIs(root.Instructions[0].D, False)
        self.assertEqual(root.Instructions[0].raw, 0x12345678)
        self.assertIs(root.Protos[0].Parent, root)
        self.assertEqual(root.Protos[0].Index, 0)

    def test_bad_records_never_return_empty_chunk(self):
        blob = chunk_bytes([abc('RETURN', b=1)], children=[chunk_bytes([abc('RETURN', b=1)])])
        for damaged in (b'', blob[:-1], blob + b'\x00', blob[:4], b'\x00\x00\x01\xff\xff\xff\xff'):
            with self.subTest(size=len(damaged)), self.assertRaises((ValueError, IndexError)):
                deserialize(damaged)
        invalid_type = bytearray(chunk_bytes([abc('RETURN', b=1)]))
        invalid_type[12] = 99
        with self.assertRaisesRegex(ValueError, 'instruction type'):
            deserialize(bytes(invalid_type))

    def test_inferred_boundary_and_unresolved_ref_reported(self):
        # Last constant omitted, but referenced: it must not be substituted by nil.
        root = deserialize(chunk_bytes([abx('LOADK', bx=1, mb=1), abc('RETURN', b=2)],
                                       [False], declared=2))
        self.assertEqual(root.Constants, [False])
        self.assertTrue(root.wire_warnings)
        self.assertTrue(root.Instructions[0].unresolved)
        self.assertIn('constant index 1', root.Instructions[0].unresolved[0])

    def test_large_bounded_proto_and_bad_constant_tag(self):
        blob = chunk_bytes([abc('MOVE', a=0, b=0)] * 4096 + [abc('RETURN', b=1)])
        self.assertEqual(len(deserialize(blob).Instructions), 4097)
        bad = bytearray(chunk_bytes([abc('RETURN', b=1)], [True, False]))
        bad[7 + 14 + 4] = 0xfe  # first constant tag, not a candidate trailing field
        with self.assertRaisesRegex(ValueError, 'constant tag'):
            deserialize(bytes(bad))

    def test_lua54_full_c_k_ax_and_signed_jump(self):
        raw = 16 | (3 << 7) | (1 << 15) | (255 << 16) | (255 << 24)
        op = decode_instruction(raw)
        self.assertEqual((op.A, op.B, op.C, op.k, op.raw), (3, 255, 255, 1, raw))
        ax = 0x123456
        extra = decode_instruction(82 | (ax << 7))
        self.assertEqual(extra.Ax, ax)
        jump = decode_instruction(56 | (((1 << 24) - 1 - 17) << 7))
        self.assertEqual(jump.f, -17)

    def test_payload_rejects_invalid_charset_and_separators(self):
        for encoded, charset in [('1_0', '00'), ('1_0', '_a'), ('1_0', '01'), ('1', '01')]:
            with self.subTest(encoded=encoded, charset=charset), self.assertRaises(ValueError):
                decode_payload(encoded, charset)

    @unittest.skipUnless(os.environ.get('HERCULES_TEST_LUA54'), 'Lua 5.4 compiler not configured')
    def test_lua54_real_chunk_and_truncation(self):
        with tempfile.TemporaryDirectory() as d:
            src, out = Path(d) / 'trusted.lua', Path(d) / 'trusted.luac'
            src.write_text('local n=3; return function(x) return x+n end\n')
            compiler = Path(d) / 'compile.lua'
            compiler.write_text('local f=assert(loadfile(arg[1])); local o=assert(io.open(arg[2],"wb")); o:write(string.dump(f)); o:close()\n')
            result = subprocess.run([os.environ['HERCULES_TEST_LUA54'], str(compiler), str(src), str(out)], capture_output=True, timeout=5)
            self.assertEqual(result.returncode, 0, result.stderr)
            blob = out.read_bytes()
            root = parse54(blob)
            self.assertEqual(len(root.Protos), 1)
            self.assertIs(root.Protos[0].Parent, root)
            result = _emit(root, blob, 'decompiled', 'BytecodeEncoder')
            self.assertFalse(result.success)
            self.assertEqual(result.status, 'RECONSTRUCTION_ERROR')
            self.assertGreater(result.stats['total_instructions'], 0)
            self.assertIn('raw=0x', result.output)
            with self.assertRaises((ValueError, IndexError, struct.error)):
                parse54(blob[:-3])
            src.write_text('return "\\255\\195\\169"\n')
            result = subprocess.run([os.environ['HERCULES_TEST_LUA54'], str(compiler), str(src), str(out)], capture_output=True, timeout=5)
            self.assertEqual(result.returncode, 0, result.stderr)
            binary = parse54(out.read_bytes())
            self.assertIn(b'\xff\xc3\xa9'.decode('latin1'), binary.Constants)


class FlowTests(unittest.TestCase):
    def test_if_else_and_reachable_return_paths(self):
        c = Chunk(Parameters=1, MaxStack=2, Constants=[0, False], Instructions=[
            ins('TEST', A=0, C=1), ins('JMP', f=2),
            ins('LOADK', A=1, F=0, g=True), ins('RETURN', A=1, B=2),
            ins('LOADK', A=1, F=1, g=True), ins('RETURN', A=1, B=2)])
        a = analyse_proto(c, 'main')
        self.assertEqual(a.edges[0], (4, 2))
        r = reconstruct(a)
        self.assertTrue(r.source, r.reason)
        self.assertEqual(r.branches, 1)
        output = run_lua('local f = ' + r.source + '\nprint(f(true), f(false), f(nil))\n')
        self.assertEqual(output.strip().split(), ['false', '0', '0'])

    def test_testset_assignment_only_on_taken_branch(self):
        c = Chunk(Parameters=1, MaxStack=2, Constants=[42], Instructions=[
            ins('TESTSET', A=1, B=0, C=1), ins('JMP', f=2),
            ins('LOADK', A=1, F=0, g=True), ins('RETURN', A=1, B=2),
            ins('RETURN', A=1, B=2)])
        source = candidate(c)
        output = run_lua('local f = ' + source + '\nprint(f(7), f(false))\n')
        self.assertEqual(output.strip().split(), ['7', '42'])

    def test_calls_multiple_returns_and_evaluation_once(self):
        c = Chunk(Parameters=1, MaxStack=3, Instructions=[ins('CALL', A=0, B=1, C=3), ins('RETURN', A=0, B=3)])
        source = candidate(c)
        script = ('local count=0\nlocal function producer() count=count+1; return false,0 end\nlocal f = '
                  + source + '\nlocal a,b=f(producer); print(a,b,count)\n')
        self.assertEqual(run_lua(script).strip().split(), ['false', '0', '1'])

    def test_table_order_metatable_and_setlist(self):
        c = Chunk(Parameters=3, MaxStack=4, Instructions=[
            ins('SETLIST', A=0, B=2, C=1), ins('LOADK', A=3, F=0, g=True),
            ins('GETTABLE', A=3, B=0, C=3), ins('RETURN', A=3, B=2)], Constants=[1])
        source = candidate(c)
        script = ('local log={}\nlocal t=setmetatable({}, {__newindex=function(t,k,v) log[#log+1]=k..":"..tostring(v); rawset(t,k,v) end})\n'
                  'local f = ' + source + '\nprint(f(t, false, 0), table.concat(log, ","))\n')
        self.assertEqual(run_lua(script).strip().split(), ['false', '1:false,2:0'])

    def test_upvalues_are_explicit_mutable_bindings(self):
        c = Chunk(Upvals=1, Parameters=1, MaxStack=2, Instructions=[
            ins('GETUPVAL', A=1, B=0), ins('SETUPVAL', A=0, B=0), ins('RETURN', A=1, B=2)])
        source = candidate(c)
        script = 'local __herc_u0=9\nlocal f=' + source + '\nprint(f(12), f(false), __herc_u0)\n'
        self.assertEqual(run_lua(script).strip().split(), ['9', '12', 'false'])

    def test_arithmetic_and_debug_access(self):
        c = Chunk(Parameters=2, MaxStack=3, Instructions=[ins('ADD', A=2, B=0, C=1), ins('RETURN', A=2, B=2)])
        self.assertEqual(run_lua('local f=' + candidate(c) + '\nprint(f(2,3))\n').strip(), '5')
        d = Chunk(Parameters=1, MaxStack=4, Constants=['debug', 'getinfo', 'S', 'what'], Instructions=[
            ins('GETGLOBAL', A=1, F=0, g=True), ins('GETTABLE', A=1, B=1, C=257, a=True),
            ins('MOVE', A=2, B=0), ins('LOADK', A=3, F=2, g=True), ins('CALL', A=1, B=3, C=2),
            ins('GETTABLE', A=1, B=1, C=259, a=True), ins('RETURN', A=1, B=2)])
        script = 'local f=' + candidate(d) + '\nlocal function target() end\nprint(f(target))\n'
        self.assertEqual(run_lua(script).strip(), 'Lua')

    def test_rejects_unknown_open_return_invalid_jump_and_cycles(self):
        cases = [
            Chunk(MaxStack=1, Instructions=[Instruction(S=99)]),
            Chunk(MaxStack=1, Instructions=[ins('RETURN', A=0, B=0)]),
            Chunk(MaxStack=1, Instructions=[ins('JMP', f=100)]),
            Chunk(MaxStack=1, Instructions=[ins('JMP', f=-1)]),
            Chunk(MaxStack=1, Instructions=[ins('MOVE', A=0, B=0), ins('RETURN', A=0, B=2)]),
        ]
        for c in cases:
            r = reconstruct(analyse_proto(c, 'main'))
            self.assertFalse(r.source)
            self.assertTrue(r.reason)

    def test_identical_comparison_is_not_constant_folded(self):
        c = Chunk(Parameters=1, MaxStack=2, Instructions=[
            ins('EQ', A=1, B=0, C=0), ins('JMP', f=2),
            ins('LOADBOOL', A=1, B=0, C=0), ins('RETURN', A=1, B=2),
            ins('LOADBOOL', A=1, B=1, C=0), ins('RETURN', A=1, B=2)])
        src = candidate(c)
        self.assertIn('==', src)
        self.assertEqual(run_lua('local f=' + src + '\nprint(f(3), f(0/0))\n').strip().split(), ['true', 'false'])

    def test_numeric_loop_cfg_is_preserved_but_not_synthesized(self):
        c = Chunk(Parameters=3, MaxStack=4, Instructions=[
            ins('FORPREP', A=0, f=1), ins('MOVE', A=3, B=0),
            ins('FORLOOP', A=0, f=-2), ins('RETURN', A=0, B=1)])
        flow = analyse_proto(c, 'main')
        self.assertEqual(flow.edges[0], (2,))
        self.assertEqual(flow.edges[2], (1, 3))
        self.assertGreater(flow.back_edges, 0)
        result = reconstruct(flow)
        self.assertFalse(result.source)
        self.assertTrue(result.reason)

    def test_loadnil_uses_inclusive_destination_range(self):
        c = Chunk(Parameters=3, MaxStack=3, Instructions=[ins('LOADNIL', A=1, B=2), ins('RETURN', A=0, B=4)])
        src = candidate(c)
        self.assertEqual(run_lua('local f=' + src + '\nprint(f(false, 4, 5))\n').strip().split(), ['false', 'nil', 'nil'])

    def test_metatable_reads_execute_once_in_order(self):
        c = Chunk(Parameters=1, MaxStack=2, Constants=['x'], Instructions=[
            ins('GETTABLE', A=1, B=0, C=256, a=True),
            ins('RETURN', A=1, B=2)])
        src = candidate(c)
        script = ('local n=0; local t=setmetatable({}, {__index=function() n=n+1; return 42 end})\n'
                  'local f=' + src + '\nprint(f(t),n)\n')
        self.assertEqual(run_lua(script).strip().split(), ['42', '1'])

    def test_closure_capture_records_and_no_jump_into_them(self):
        child = Chunk(Upvals=1, MaxStack=1, Instructions=[ins('RETURN', B=1)])
        c = Chunk(MaxStack=2, Protos=[child], Instructions=[
            ins('CLOSURE', A=0, F=0), ins('MOVE', A=0, B=1), ins('RETURN', B=1)])
        a = analyse_proto(c, 'main')
        self.assertEqual(a.data, {1})
        self.assertEqual(a.edges[0], (2,))
        c.Instructions[2] = ins('JMP', f=-2)
        self.assertTrue(any('data record' in x for x in analyse_proto(c, 'main').issues))


class IntegrationTests(unittest.TestCase):
    def test_small_proven_vm_can_still_produce_source(self):
        blob = chunk_bytes([abc('LOADBOOL', a=0, b=0), abc('RETURN', a=0, b=2)], stack=1)
        c = deserialize(blob)
        r = _emit(c, blob, 'decompiled', 'VM')
        self.assertTrue(r.success, r.error)
        self.assertEqual(r.status, 'SUCCESS')
        self.assertEqual(r.stats['translated_instructions'], 2)
        self.assertEqual(run_lua('local f=function(...)\n' + r.output + '\nend\nprint(f())\n').strip(), 'false')

    def test_source_only_sample_rejected_and_be_kept(self):
        base = Path(__file__).resolve().parents[1] / 'Samples'
        self.assertFalse(deobfuscate((base / 'sample_LIGHT.lua').read_text()).success)
        source = (base / 'sample_BE.lua').read_text()
        r = deobfuscate(source)
        self.assertTrue(r.success, r.error)
        self.assertEqual(r.mode, 'source')
        encoded, offset, _ = find_bytecode_encoder_payload(source)
        embedded = parse54(decode_bytecode_encoder(encoded, offset)).source
        self.assertTrue(r.output.endswith(embedded))

    def test_complex_bundled_vm_fails_closed_and_adapter_does_not_write_source(self):
        base = Path(__file__).resolve().parents[1]
        sample = base / 'Samples' / 'sample_calculator_maximum.lua'
        result = deobfuscate(sample.read_text())
        self.assertEqual(result.status, 'PARTIAL_SUCCESS')
        self.assertFalse(result.success)
        self.assertEqual(result.stats['payload_kind'], 'VM-in-BytecodeEncoder')
        with tempfile.TemporaryDirectory() as d:
            output = Path(d) / 'out.lua'
            process = subprocess.run([sys.executable, str(base / 'deobfuscator' / 'bot_adapter.py'), str(sample), str(output)],
                                     capture_output=True, text=True, timeout=10)
            self.assertEqual(process.returncode, 2)
            self.assertIn('HERCULES_V1:ERROR=UNSUPPORTED', process.stderr)
            self.assertFalse(output.exists())

    def test_vm_never_claims_success_on_extraction_alone(self):
        sample = os.environ.get('HERCULES_0122_SAMPLE')
        if not sample: self.skipTest('HERCULES_0122_SAMPLE not configured')
        r = deobfuscate(Path(sample).read_text())
        self.assertFalse(r.success)
        self.assertEqual(r.status, 'PARTIAL_SUCCESS')
        self.assertEqual((r.stats['top_instrs'], r.stats['top_consts'], r.stats['top_protos'], r.stats['raw_bytes']), (923, 188, 21, 34561))
        self.assertEqual(r.stats['total_instructions'], 2027)
        self.assertGreater(r.stats['recovered_functions'], 0)
        self.assertGreater(r.stats['recovered_branches'], 0)
        self.assertIn('STATIC PARTIAL ANALYSIS ONLY', r.output)
        self.assertIn('main.P20:', r.output)
        self.assertIn('Tamper Detected', r.output)


if __name__ == '__main__':
    unittest.main()
