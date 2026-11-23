# SPDX-License-Identifier: AGPL-3.0-only
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import readable_candidate


class CleanupTests(unittest.TestCase):
    def test_adjacent_call_setup_is_shortened_but_lookup_and_unpack_remain(self):
        text = ('local r0, r1, r2, r3\n'
                'r0 = _env["print"]\nr1 = "hello"\nr2 = r3\n'
                'r0(_unpack({r1,r2},1,2))\n'
                'r0 = 1\nr1 = 2\nr2 = 3\nreturn\n')
        output, report = readable_candidate.render(text, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 1)
        self.assertIn('_env.print(_unpack({ "hello", ib_slot_3 }, 1, 2))', output)
        self.assertNotIn('ib_slot_1 = "hello"', output)
        image.parse_source(output.encode())

    def test_no_inline_when_setup_or_lifetime_is_ambiguous(self):
        prefix = ('local r0, r1, r2, r3\nr0 = _env["print"]\n'
                  'r1 = "hello"\nr2 = r3\nr0(_unpack({r1,r2},1,2))\n')
        cases = {
            'read after call': prefix + 'print(r1)\nreturn\n',
            'argument source overwritten': prefix.replace('r2 = r3', 'r2 = r1') + 'return\n',
            'effectful argument setup': prefix.replace('r2 = r3', 'r2 = f()') + 'return\n',
            'unpack count mismatch': prefix.replace('},1,2)', '},1,1)') + 'return\n',
            'duplicate argument register': prefix.replace('{r1,r2}', '{r1,r1}') + 'return\n',
            'intervening call': prefix.replace('r2 = r3\n', 'r2 = r3\nf()\n') + 'return\n',
        }
        for label, source in cases.items():
            with self.subTest(label=label):
                output, report = readable_candidate.render(source, 'optimized')
                self.assertEqual(report['optimizations']['global_call_setups_inlined'], 0)
                self.assertIn('_unpack(', output)

    def test_bounded_lookahead_does_not_guess_that_a_later_read_is_dead(self):
        prefix = ('local r0, r1\nr0 = _env["print"]\nr1 = "hello"\n'
                  'r0(_unpack({r1},1,1))\n')
        source = prefix + ('r2 = 0\n' * (readable_candidate.MAX_INLINE_LOOKAHEAD + 1)) + 'return r1\n'
        _, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 0)

    def test_nested_loop_requires_unconditional_overwrite(self):
        source = ('local r0, r1\nwhile true do\n'
                  'r0 = _env["print"]\nr1 = "hello"\nr0(_unpack({r1},1,1))\n'
                  'if flag then break end\nr0 = 1\nr1 = 2\nend\nreturn\n')
        _, report = readable_candidate.render(source, 'optimized')
        self.assertEqual(report['optimizations']['global_call_setups_inlined'], 0)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_optimized_example_matches_vm_effects_and_custom_unpack(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'loop_harness.lua'
        vm = ROOT / 'tests' / 'fixtures' / 'loop_nested_break.obfuscated.lua'
        optimized = ROOT / 'examples' / 'nested_break.optimized.lua'
        unluac = ROOT / 'examples' / 'nested_break.unluac.lua'
        for case in ('positive', 'break', 'break_later'):
            for mode in (None, 'custom-unpack', 'custom-unpack-nil'):
                with self.subTest(case=case, mode=mode):
                    def trace(path):
                        command = [lua, str(harness), str(path), case]
                        if mode:
                            command.append(mode)
                        return subprocess.run(command, capture_output=True, check=True, timeout=5).stdout
                    self.assertEqual(trace(vm), trace(optimized))
                    self.assertEqual(trace(vm), trace(unluac))
            default_trace = subprocess.run([lua, str(harness), str(vm), case], capture_output=True, check=True, timeout=5).stdout
            changed_trace = subprocess.run([lua, str(harness), str(vm), case, 'custom-unpack-nil'], capture_output=True, check=True, timeout=5).stdout
            self.assertNotEqual(default_trace, changed_trace)


if __name__ == '__main__':
    unittest.main()
