# SPDX-License-Identifier: AGPL-3.0-only
"""Synthetic Lua only: the pipeline never executes an arbitrary input file."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import profile_inference
import readable_candidate
import source_candidate


class ArithmeticReconstructionTests(unittest.TestCase):
    def render(self, source):
        return readable_candidate.render(source, 'optimized')

    def test_scoped_operands_and_chained_arithmetic(self):
        source = ('local r0, r1\nr0 = 0\nfor i = 1, 5 do\n'
                  'do local a,b = i,7; r1 = a*b end\n'
                  'do local x,y = r1,3; r1 = x+y end\n'
                  'do local a,b = r0,r1; r0 = a+b end\n'
                  'print(i,r1)\nend\nreturn r0\n')
        out, report = self.render(source)
        self.assertIn('ib_value_1 = (i * 7) + 3', out)
        self.assertIn('ib_accumulator_0 = ib_accumulator_0 + ib_value_1', out)
        self.assertNotIn('local a, b', out)
        self.assertNotIn('local x, y', out)
        self.assertEqual(report['optimizations']['arithmetic_operand_snapshots_inlined'], 3)
        self.assertEqual(report['optimizations']['adjacent_arithmetic_writes_chained'], 1)
        roles = {r['register']: r['role'] for r in report['inferred_variables']}
        self.assertEqual(roles, {'r0': 'arithmetic-accumulator', 'r1': 'arithmetic-result'})
        self.assertEqual(report['semantic_equivalence_status'], 'not verified')
        self.assertEqual(readable_candidate.render(source, 'raw')[0], source)

    def test_precedence_and_associativity_are_explicit(self):
        for first, second, expected in [('+', '*', '(x + 2) * 3'),
                                        ('-', '^', '(x - 2) ^ 3'),
                                        ('^', '^', '(x ^ 2) ^ 3'),
                                        ('/', '-', '(x / 2) - 3')]:
            source = ('local r0\nlocal x = 10\n'
                      f'do local l,r=x,2; r0=l {first} r end\n'
                      f'do local l,r=r0,3; r0=l {second} r end\nreturn r0\n')
            with self.subTest(first=first, second=second):
                out, report = self.render(source)
                self.assertIn(expected, out)
                self.assertEqual(report['optimizations']['adjacent_arithmetic_writes_chained'], 1)

    def test_unknown_globals_calls_and_lookups_are_not_moved(self):
        for values in ('global_value, 2', 'side(), 2', 'obj.value, 2', '1, side()'):
            source = f'local r0\ndo local l,r={values}; r0=l+r end\nreturn r0\n'
            with self.subTest(values=values):
                out, report = self.render(source)
                self.assertEqual(report['optimizations']['arithmetic_operand_snapshots_inlined'], 0)
                self.assertIn('local l, r', out)

    def test_extra_uses_swapped_operands_or_temporary_target_are_not_eliminated(self):
        bodies = ('local l,r=1,2; r0=r+l',
                  'local l,r=1,2; r0=l+r; print(l)',
                  'local l,r=1,2; l=l+r',
                  'local l,l=1,2; r0=l+l',
                  'local l,r=1,2; r0=l and r')
        for body in bodies:
            with self.subTest(body=body):
                _, report = self.render(f'local r0\ndo {body} end\nreturn r0\n')
                self.assertEqual(report['optimizations']['arithmetic_operand_snapshots_inlined'], 0)

    def test_no_chaining_across_reassignment_calls_or_nonliteral_operand(self):
        for middle, rhs in (('print("effect")\n', '3'), ('r0 = 8\n', '3'), ('', 'other')):
            source = ('local r0\nlocal other = 4\n'
                      'do local l,r=1,2; r0=l+r end\n' + middle +
                      f'do local l,r=r0,{rhs}; r0=l*r end\nreturn r0\n')
            with self.subTest(middle=middle, rhs=rhs):
                _, report = self.render(source)
                self.assertEqual(report['optimizations']['adjacent_arithmetic_writes_chained'], 0)

    def test_nested_loop_uses_current_lexical_locals(self):
        source = ('local r0\nfor i=1,2 do for j=1,2 do\n'
                  'do local x,y=i,j; r0=x*y end\nprint(r0)\nend end\n')
        out, report = self.render(source)
        self.assertIn('ib_value_0 = i * j', out)
        self.assertEqual(report['optimizations']['arithmetic_operand_snapshots_inlined'], 1)

    def test_scope_and_captured_register_force_conservative_fallback(self):
        cases = ('local r0\nlocal f=function() return r0 end\n'
                 'do local l,r=1,2; r0=l+r end\nreturn f()\n',
                 'local r0\ndo local r0=1; do local l,r=r0,2; r0=l+r end end\nreturn r0\n')
        for source in cases:
            with self.subTest(source=source):
                out, report = self.render(source)
                self.assertEqual(out, source)
                self.assertEqual(report['presentation_fallback'], 'raw: incomplete register flow')
                self.assertEqual(report['optimizations']['arithmetic_operand_snapshots_inlined'], 0)

    def test_mixed_register_roles_and_name_collision_keep_neutral_names(self):
        source = ('local r0,r1\nlocal ib_value_1 = 9\n'
                  'do local l,r=1,2; r1=l+r end\nr0 = r1\nr0 = "reused"\nreturn r0,r1,ib_value_1\n')
        out, report = self.render(source)
        self.assertIn('ib_slot_1 = 1 + 2', out)
        self.assertIn('ib_slot_0 = "reused"', out)
        self.assertTrue(all(r['role'] == 'vm-register-slot' for r in report['inferred_variables']))

    def test_dead_literal_locals_are_removed_but_effects_and_captures_remain(self):
        source = ('local dead = 12\nlocal empty\nlocal effect = side()\n'
                  'local captured = 8\nlocal f = function() return captured end\n'
                  'return f()\n')
        out, report = self.render(source)
        self.assertNotIn('local dead', out)
        self.assertNotIn('local empty', out)
        self.assertIn('local effect = side()', out)
        self.assertIn('local captured = 8', out)
        self.assertEqual(report['optimizations']['unused_literal_local_declarations_removed'], 2)

    def test_new_ironbrew_sample_is_reconstructed_by_real_pipeline(self):
        data = (ROOT / 'examples' / 'bot-test-new.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(data)
        chunk = image.decode_image(image.extract_candidate(data), profile)
        raw = source_candidate.recover(data, profile, chunk)
        out, report = self.render(raw)
        self.assertIn('ib_value_5 = (i * 7) + 3', out)
        self.assertIn('ib_accumulator_0 = ib_accumulator_0 + ib_value_5', out)
        self.assertIn('_env.print(_unpack(', out)
        self.assertEqual(report['optimizations']['arithmetic_operand_snapshots_inlined'], 3)
        self.assertEqual(report['optimizations']['adjacent_arithmetic_writes_chained'], 1)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_trusted_differential_nested_loops_and_metamethod_effect_order(self):
        sources = [
            ('local r0,r1\nr0=0\nfor i=1,3 do for j=1,2 do\n'
             'do local a,b=i,j; r1=a*b end\ndo local a,b=r1,3; r1=a+b end\n'
             'do local a,b=r0,r1; r0=a+b end\nend end\nprint(r0)\n'),
            ("local r0\nlocal events={}\n"
             "local obj=setmetatable({}, {__mul=function(a,b) events[#events+1]='mul'; "
             "return setmetatable({}, {__add=function(a,b) events[#events+1]='add'; return 37 end}) end})\n"
             "do local a,b=obj,2; r0=a*b end\ndo local a,b=r0,3; r0=a+b end\n"
             "print(r0, table.concat(events,','))\n"),
            ('local r0\nlocal x=10\ndo local a,b=x,2; r0=a-b end\n'
             'do local a,b=r0,3; r0=a^b end\nprint(r0)\n'),
            ('local r0\nlocal upvalue=5\n'
             'local obj=setmetatable({}, {__mul=function(a,b) upvalue=9; return 4 end})\n'
             'do local a,b=obj,upvalue; r0=a*b end\n'
             'do local a,b=r0,upvalue; r0=a+b end\nprint(r0,upvalue)\n')]
        with tempfile.TemporaryDirectory() as tmp:
            for index, source in enumerate(sources):
                with self.subTest(index=index):
                    out, report = self.render(source)
                    self.assertGreater(report['optimizations']['arithmetic_operand_snapshots_inlined'], 0)
                    results = []
                    for suffix, text in (('original', source), ('optimized', out)):
                        path = Path(tmp) / f'{index}-{suffix}.lua'
                        path.write_text(text)
                        results.append(subprocess.run([os.environ['LUA51'], str(path)], check=True,
                                                      capture_output=True, timeout=5).stdout)
                    self.assertEqual(results[0], results[1])


if __name__ == '__main__':
    unittest.main()
