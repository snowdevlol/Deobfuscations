# SPDX-License-Identifier: AGPL-3.0-only
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import luac_inspect as li
import luac_pseudo as lp
from test_luac_inspect import fixture


def ins(pos, name, a=0, b=0, c=0, bx=0, sbx=0, role='instruction'):
    return {'position': pos, 'name': name, 'a': a, 'b': b, 'c': c, 'bx': bx, 'sbx': sbx,
            'role': role, 'opcode': li.OPNAMES.index(name) if name in li.OPNAMES else 63, 'word_hex': '00000000'}


def report(code, constants=None):
    return {'prototypes': [{'index': 0, 'parameters': 0, 'upvalue_count': 0, 'vararg_flags': 2,
                            'children': [], 'constants': constants or [], 'instructions': code}]}


class LuaCPseudoTests(unittest.TestCase):
    def test_stock_register_constants_and_self_alias_order(self):
        constants = [{'kind': 'number', 'value': '3.25', 'bytes_hex': '0000000000000a40'},
                     {'kind': 'string', 'bytes': 4, 'base64': 'eApcIg=='}]
        code = [ins(1, 'LOADK', a=2, bx=0), ins(2, 'ADD', a=3, b=2, c=256),
                ins(3, 'GETGLOBAL', a=4, bx=1), ins(4, 'SELF', a=4, b=3, c=5),
                ins(5, 'RETURN', a=3, b=2)]
        text = lp.render(report(code, constants), clean=True)
        self.assertIn('r[2] = 3.25', text)
        self.assertIn('r[3] = r[2] + 3.25', text)
        self.assertIn('r[4] = env["x\\010\\\\\\\""]', text)
        # Stock Lua writes A+1 BEFORE evaluating RK(C); C aliases A+1 here.
        self.assertIn('r[5] = r[3]; r[4] = r[3][r[5]]', text)
        self.assertIn('return unpack(r, 3, 3)', text)
        self.assertNotIn('::L', text)

    def test_condition_pairs_and_jump_targets(self):
        # For Lua 5.1 tests the next JMP is consumed: target is p+2+sBx.
        code = [ins(1, 'EQ', a=1, b=1, c=2), ins(2, 'JMP', sbx=2),
                ins(3, 'TESTSET', a=4, b=5, c=1), ins(4, 'JMP', sbx=-3),
                ins(5, 'RETURN', b=1)]
        text = lp.render(report(code), clean=True)
        self.assertIn('if bool01(r[1] == r[2]) == 1 then goto L5 else goto L3 end', text)
        self.assertIn('if bool01(not r[5]) ~= 1 then r[4] = r[5]; goto L2 else goto L5 end', text)
        for target in re.findall(r'\bgoto L(\d+)\b', text):
            self.assertIn('::L'+target+'::', text)

    def test_invalid_pairs_aux_targets_and_unknowns_remain_explicit(self):
        code = [ins(1, 'TEST', a=0, c=1), ins(2, 'MOVE', a=1, b=2),
                ins(3, 'JMP', sbx=0), {'position': 4, 'word_hex': 'ffffffff', 'role': 'setlist-extra-word', 'raw_value': 0xffffffff},
                ins(5, None)]
        text = lp.render(report(code), clean=True)
        self.assertIn('UNLIFTED_CONDITION(TEST', text)
        self.assertIn('goto AUX_WORD(4)', text)
        self.assertIn('AUX_WORD(4, "setlist-extra-word", "ffffffff")', text)
        self.assertIn('UNLIFTED(UNKNOWN', text)
        self.assertFalse(any(line.lstrip().startswith('--') for line in text.splitlines()))

    def test_dynamic_top_concat_and_list_side_effects_are_retained(self):
        code = [ins(1, 'CALL', a=2, b=3, c=2), ins(2, 'CALL', a=1, b=0, c=0),
                ins(3, 'CONCAT', a=2, b=3, c=5), ins(4, 'SETLIST', a=2, b=0, c=1),
                ins(5, 'LOADNIL', a=4, b=2), ins(6, 'RETURN', a=0, b=1)]
        text = lp.render(report(code), clean=True)
        self.assertIn('top = 5; r[2] = r[2](r[3], r[4]); top = FRAME_TOP', text)
        self.assertIn('local nargs_2 = top - 1 - 1; local results_2 = pack(', text)
        self.assertIn('top = 1 + results_2.count', text)
        self.assertIn('r[2] = concat_registers(r, 3, 5)', text)
        self.assertIn('local count_4 = top - 2 - 1; top = FRAME_TOP; set_list(r, 2, count_4, 1)', text)
        self.assertIn('UNLIFTED_LOADNIL(4, 2)', text)

    def test_capture_words_setlist_and_unknown_children(self):
        parsed = li.inspect(fixture())
        text = lp.render(parsed, clean=True)
        self.assertIn('closure(prototype_1, {capture_register(2), capture_upvalue(1)})', text)
        self.assertIn('AUX_WORD(2, "closure-capture-word", "01000000")', text)
        self.assertIn('UNLIFTED_SETLIST(0, 1, 0)', text)
        code = [ins(1, 'CLOSURE', a=1, bx=1)]
        self.assertIn('UNKNOWN_CLOSURE(1)', lp.render(report(code)))

    def test_committed_sample_pseudocode_is_reproducible(self):
        sample = ROOT / 'samples/luac51/synthetic.luac'
        out = ROOT / 'samples/luac51/synthetic.pseudo.txt'
        result = subprocess.run([sys.executable, str(ROOT/'luac_inspect.py'), str(sample), '--pseudo', '--clean'], capture_output=True, check=True)
        self.assertEqual(result.stdout, out.read_bytes())
        self.assertIn(b'closure(prototype_1, {capture_register(0)})', result.stdout)

    def test_cli_pseudo_clean_and_mismatched_options(self):
        with tempfile.TemporaryDirectory() as tmp:
            inp, out = Path(tmp)/'sample.luac', Path(tmp)/'pseudo.txt'
            inp.write_bytes(fixture())
            base = [sys.executable, str(ROOT/'luac_inspect.py'), str(inp)]
            result = subprocess.run(base + ['--pseudo', '--clean', '-o', str(out)], capture_output=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(b'not original source', result.stderr)
            self.assertFalse(any(line.lstrip().startswith('--') for line in out.read_text().splitlines()))
            self.assertNotIn('opcode=', out.read_text())
            prior = out.read_bytes()
            for args in (['--clean'], ['--pseudo', '--check-source']):
                result = subprocess.run(base + args + ['-o', str(out)], capture_output=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(out.read_bytes(), prior)

    @unittest.skipUnless(os.environ.get('LUAC51'), 'set LUAC51 to a trusted Lua 5.1 compiler')
    def test_trusted_compiler_synthetic_closure_pseudocode(self):
        luac = os.environ['LUAC51']
        source = b'local n=3; local function f(x) return x+n end; return f(2)'
        with tempfile.TemporaryDirectory() as tmp:
            src, bytecode = Path(tmp)/'sample.lua', Path(tmp)/'sample.luac'
            src.write_bytes(source)
            subprocess.run([luac, '-o', str(bytecode), str(src)], cwd=tmp, check=True, timeout=10)
            text = lp.render(li.inspect(bytecode.read_bytes()), clean=True)
            self.assertIn('r[0] = 3.0', text)
            self.assertIn('closure(prototype_1, {capture_register(0)})', text)
            self.assertIn('return r[2](r[3])', text)
            self.assertIn('r[1] = upvalues[0]', text)
            self.assertIn('r[1] = r[0] + r[1]', text)
            # The pseudocode intentionally does not masquerade as valid Lua.
            self.assertFalse(li.check_source(text.encode(), luac)['syntax_valid'])


if __name__ == '__main__':
    unittest.main()
