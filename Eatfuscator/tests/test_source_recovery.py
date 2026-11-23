# SPDX-License-Identifier: AGPL-3.0-only
import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import inner_image
import source_recovery as recover
import luac_inspect


def ins(pos, name, a=0, b=0, c=0, d=0):
    return {'position': pos, 'candidate_name': name, 'a': a, 'b': b, 'c': c,
            'combined_signed_d': d, 'opcode': 1, 'word': '00000000'}


def string(value):
    return {'kind': 'string', 'candidate_base64': base64.b64encode(value).decode('ascii')}


def root(code, constants):
    return [{'index': 0, 'constants': constants, 'instruction_candidates': code}]


class SourceRecoveryTests(unittest.TestCase):
    def test_real_escapes_candidate_is_clean_and_root_only(self):
        report = json.loads((ROOT/'samples/analysis/sample_escapes.analysis.json').read_text())
        result = recover.render(report['structure']['prototypes'])
        expected = (ROOT/'samples/analysis/sample_escapes.source-candidate.txt').read_text()
        self.assertEqual(result, expected)
        self.assertIn('local value_1 = "abcd"\nprint(#value_1, value_1)', result)
        self.assertIn('global_4(#value_3, method_5(value_3, value_6, #value_3))', result)
        self.assertIn('print(("a" .. "b"), "xy")', result)
        self.assertNotIn('function prototype_', result)
        self.assertNotIn('UNLIFTED', result)
        self.assertNotIn('r[', result)
        self.assertFalse(any(line.lstrip().startswith('--') for line in result.splitlines()))

    def test_lua_global_lookup_order_and_shadow_avoidance(self):
        constants = [string(b'value_1'), string(b'a'), string(b'print')]
        code = [ins(1, 'LOADK', a=1, d=1), ins(2, 'MOVE', a=2, b=1), ins(3, 'MOVE', a=3, b=1),
                ins(4, 'GETGLOBAL', a=4, d=0), ins(5, 'GETGLOBAL', a=5, d=2),
                ins(6, 'CALL', a=5, b=1, c=1), ins(7, 'RETURN', b=1)]
        out = recover.render(root(code, constants))
        self.assertNotIn('local value_1 =', out)
        self.assertIn('local value_2 = "a"', out)
        self.assertIn('local global_3 = value_1', out)
        self.assertIn('print()', out)
        self.assertLess(out.index('= value_1'), out.index('print()'))

    def test_global_lookup_is_not_lost_when_overwritten(self):
        constants = [string(b'print'), string(b'abc')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'LOADK', a=1, d=1), ins(3, 'RETURN', b=1)]
        result = recover.render(root(code, constants))
        self.assertIn('= print', result)
        self.assertLess(result.index('= print'), result.index('return'))

    def test_rejects_unknown_control_registers_and_globals(self):
        constants = [string(b'a.b'), string(b'goto')]
        bad_programs = [
            [ins(1, None)], [ins(1, 'EQ'), ins(2, 'RETURN', b=1)],
            [ins(1, 'JMP', d=-1)], [ins(1, 'JMP', d=5)],
            [ins(1, 'MOVE', a=1, b=2), ins(2, 'RETURN', b=1)],
            [ins(1, 'GETGLOBAL', d=0), ins(2, 'RETURN', b=1)],
            [ins(1, 'GETGLOBAL', d=1), ins(2, 'RETURN', b=1)],
            [ins(1, 'CLOSURE'), ins(2, 'RETURN', b=1)],
            [ins(1, 'RETURN', b=0)],
        ]
        for code in bad_programs:
            with self.subTest(code=code), self.assertRaises(inner_image.InvalidImage):
                recover.render(root(code, constants))

    def test_dynamic_result_inline_is_only_used_when_later_reads_are_safe(self):
        constants = [string(b'print'), string(b'method')]
        # print(method()) with an unknown number of returned values.
        prefix = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'GETGLOBAL', a=2, d=1),
                  ins(3, 'CALL', a=2, b=1, c=0), ins(4, 'CALL', a=1, b=0, c=1)]
        safe = prefix + [ins(5, 'LOADK', a=2, d=1), ins(6, 'RETURN', b=1)]
        text = recover.render(root(safe, constants))
        self.assertIn('local global_2 = method', text)
        self.assertIn('global_1(global_2())', text)
        unsafe = prefix + [ins(5, 'MOVE', a=0, b=2), ins(6, 'RETURN', b=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(unsafe, constants))
        unknown_top = prefix + [ins(5, 'CALL', a=1, b=0, c=1), ins(6, 'RETURN', b=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(unknown_top, constants))

    def test_dynamic_results_across_relocated_unconditional_jump(self):
        constants = [string(b'print'), string(b'method')]
        code = [ins(1, 'GETGLOBAL', a=1, d=0), ins(2, 'GETGLOBAL', a=2, d=1),
                ins(3, 'CALL', a=2, b=1, c=0), ins(4, 'JMP', d=1),
                ins(5, None), ins(6, 'CALL', a=1, b=0, c=1), ins(7, 'RETURN', b=1)]
        text = recover.render(root(code, constants))
        self.assertIn('global_1(global_2())', text)
        unsafe = code[:-1] + [ins(7, 'MOVE', a=0, b=2), ins(8, 'RETURN', b=1)]
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(unsafe, constants))
        branching = code.copy()
        branching[3] = ins(4, 'TEST', a=0)
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(branching, constants))

    def test_bounded_lookahead_is_conservative(self):
        trace = [ins(i+1, 'JMP') for i in range(recover.MAX_LOOKAHEAD + 1)]
        self.assertGreaterEqual(recover._uses(trace, 0, 7), 2)
        too_many = [ins(i+1, 'MOVE', a=0, b=0) for i in range(recover.MAX_STEPS+1)]
        too_many.append(ins(len(too_many)+1, 'RETURN', b=1))
        with self.assertRaises(inner_image.InvalidImage):
            recover.render(root(too_many, []))

    def test_cli_exact_sample_and_errors_do_not_write(self):
        sample = ROOT/'samples/sample_escapes.lua'
        base = [sys.executable, str(ROOT/'inner_image.py'), str(sample)]
        expected = (ROOT/'samples/analysis/sample_escapes.source-candidate.txt').read_bytes()
        result = subprocess.run(base + ['--source', '--seed', '2363405184', '--layout', '1,2,3,0'], capture_output=True, check=True)
        self.assertEqual(result.stdout, expected)
        self.assertIn(b'not the original or proven equivalent', result.stderr)
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp)/'existing.bin'; output.write_bytes(b'keep')
            for args in (['--source'], ['--source', '--seed', '2363405184'],
                         ['--source', '--pseudo', '--seed', '2363405184', '--layout', '1,2,3,0'],
                         ['--source', '--seed', '1', '--layout', '1,2,3,0']):
                p = subprocess.run(base + args + ['-o', str(output)], capture_output=True)
                self.assertNotEqual(p.returncode, 0)
                self.assertEqual(output.read_bytes(), b'keep')
                self.assertEqual(p.stdout, b'')

    @unittest.skipUnless(os.environ.get('LUAC51'), 'set LUAC51 to a trusted Lua 5.1 compiler')
    def test_synthetic_source_candidate_parses_but_is_not_executed(self):
        data = (ROOT/'samples/analysis/sample_escapes.source-candidate.txt').read_bytes()
        self.assertTrue(luac_inspect.check_source(data, os.environ['LUAC51'])['syntax_valid'])


if __name__ == '__main__':
    unittest.main()
