# SPDX-License-Identifier: AGPL-3.0-only
"""Assumption-based bot cleanup; execute only trusted synthetic Lua fixtures."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import readable_candidate


class BotStandardCleanupTests(unittest.TestCase):
    def clean(self, text):
        optimized, report = readable_candidate.render(text, 'optimized')
        if report['presentation_fallback'] is not None:
            return readable_candidate.strip_bot_candidate_header(optimized)
        return readable_candidate.render_bot_clean(optimized, report['inferred_variables'])

    def test_standard_scaffold_removed_in_bot_output(self):
        text = ('local _unpack = unpack\nlocal _env = (getfenv or function() return _ENV end)()\n'
                '_env.print(_unpack({"a", nil, 3}, 1, 3))\n')
        out = self.clean(text)
        self.assertIn('print("a", nil, 3)', out)
        self.assertNotIn('_env', out)
        self.assertNotIn('_unpack', out)
        self.assertNotIn('Assumes standard', out)
        conservative = readable_candidate.render(text, 'optimized')[0]
        self.assertIn('_env.print(_unpack(', conservative)

    def test_custom_and_reassigned_bindings_remain(self):
        for text in ('local _unpack = custom\nf(_unpack({1},1,1))\n',
                     'local unpack = custom\nlocal _unpack = unpack\nf(_unpack({1},1,1))\n',
                     'local _unpack = unpack\n_unpack = custom\nf(_unpack({1},1,1))\n',
                     'local _env = custom\n_env.print(1)\n',
                     'local _env = (getfenv or function() return _ENV end)()\n'
                     '_env = custom\n_env.print(1)\n'):
            with self.subTest(text=text):
                out = self.clean(text)
                self.assertTrue('_env' in out or '_unpack' in out)

    def test_unsafe_unpack_shapes_keep_call_and_binding(self):
        calls = ('f(_unpack({side()},1,1))', 'f(_unpack({1,2},1,n))',
                 'f(_unpack({1,2},1,3))', 'f(_unpack({1,2},2,2))',
                 'f(_unpack({[1]=1},1,1))', 'f(_unpack({1},1,1), 2)',
                 'f(_unpack({many()},1,1))')
        for call in calls:
            with self.subTest(call=call):
                out = self.clean('local _unpack = unpack\n' + call + '\n')
                self.assertIn('local _unpack = unpack', out)
                self.assertIn('_unpack(', out)

    def test_nil_arity_zero_and_return_are_spliced(self):
        cases = (('f(_unpack({1,nil,3},1,3))', 'f(1, nil, 3)'),
                 ('f(_unpack({},1,0))', 'f()'),
                 ('return _unpack({1,nil},1,2)', 'return 1, nil'))
        for text, expected in cases:
            with self.subTest(text=text):
                out = self.clean('local _unpack = unpack\n' + text + '\n')
                self.assertIn(expected, out)
                self.assertNotIn('_unpack', out)

    def test_environment_escapes_shadowing_and_unknown_keys_are_retained(self):
        prefix = 'local _env = (getfenv or function() return _ENV end)()\n'
        for suffix in ('do local print = other; _env.print(1) end\n',
                       'f(_env)\n_env.print(1)\n',
                       '_env[key](1)\n',
                       'local f = function() return _env.print end\n'):
            with self.subTest(suffix=suffix):
                out = self.clean(prefix + suffix)
                self.assertIn('_env', out)

    @unittest.skipUnless(os.environ.get('LUA51'), 'trusted Lua 5.1 only')
    def test_standard_environment_nil_arity_and_evaluation_order(self):
        source = ('local _unpack = unpack\nlocal _env = (getfenv or function() return _ENV end)()\n'
                  'local f = function(...) print(select("#", ...), tostring(select(2, ...))) end\n'
                  'f(_unpack({"a",nil,3},1,3))\n_env.print("done")\n')
        out = self.clean(source)
        self.assertNotIn('_unpack', out)
        traces = []
        with tempfile.TemporaryDirectory() as tmp:
            for i, text in enumerate((source, out)):
                file = Path(tmp) / f'{i}.lua'
                file.write_text(text)
                traces.append(subprocess.run([os.environ['LUA51'], str(file)], capture_output=True,
                                              check=True, timeout=5).stdout)
        self.assertEqual(traces[0], traces[1])
        self.assertEqual(traces[0], b'3\tnil\ndone\n')

    @unittest.skipUnless(os.environ.get('LUA51'), 'trusted Lua 5.1 only')
    def test_standard_bot_cleanup_on_57_trusted_corpus_cases(self):
        corpus = ROOT / 'tests' / 'corpus'
        manifest = json.loads((corpus / 'manifest.json').read_text())
        with tempfile.TemporaryDirectory() as tmp:
            for item in manifest['samples']:
                if item['status'] == 'refused':
                    continue
                with self.subTest(sample=item['sample']):
                    source = (corpus / (item['sample'] + '.obfuscated.lua')).read_bytes()
                    import image, profile_inference, source_candidate
                    profile = profile_inference.infer_profile(source)
                    raw = source_candidate.recover(source, profile,
                          image.decode_image(image.extract_candidate(source), profile))
                    out = self.clean(raw)
                    path = Path(tmp) / 'cleaned.lua'
                    path.write_text(out)
                    harness = ROOT / 'tests' / 'loop_harness.lua'
                    for case in ('positive', 'break', 'break_later'):
                        def trace(file):
                            return subprocess.run([os.environ['LUA51'], str(harness), str(file), case],
                                                  check=True, capture_output=True, timeout=5).stdout
                        self.assertEqual(trace(corpus / (item['sample'] + '.obfuscated.lua')), trace(path))

    @unittest.skipUnless(os.environ.get('LUA51'), 'trusted Lua 5.1 only')
    def test_custom_getfenv_intentionally_changes_result_under_assumption(self):
        source = ('local _env = (getfenv or function() return _ENV end)()\n'
                  '_env.print(42)\n')
        out = self.clean(source)
        self.assertNotIn('_env', out)
        with tempfile.TemporaryDirectory() as tmp:
            files = [Path(tmp) / 'original.lua', Path(tmp) / 'cleaned.lua']
            files[0].write_text(source)
            files[1].write_text(out)
            harness = Path(tmp) / 'harness.lua'
            harness.write_text('getfenv=function() return {print=function() _G.print("custom") end} end; assert(loadfile(arg[1]))()\n')
            traces = [subprocess.run([os.environ['LUA51'], str(harness), str(f)], capture_output=True,
                                     check=True, timeout=5).stdout for f in files]
        self.assertEqual(traces, [b'custom\n', b'42\n'])

    @unittest.skipUnless(os.environ.get('LUA51'), 'trusted Lua 5.1 only')
    def test_custom_unpack_intentionally_changes_result_under_assumption(self):
        source = ('local _unpack = unpack\nprint(_unpack({1,2},1,2))\n')
        out = self.clean(source)
        with tempfile.TemporaryDirectory() as tmp:
            files = [Path(tmp) / 'original.lua', Path(tmp) / 'cleaned.lua']
            files[0].write_text(source)
            files[1].write_text(out)
            harness = Path(tmp) / 'harness.lua'
            harness.write_text('unpack=function(t,a,b) return "custom" end; assert(loadfile(arg[1]))()\n')
            traces = [subprocess.run([os.environ['LUA51'], str(harness), str(f)], capture_output=True,
                                     check=True, timeout=5).stdout for f in files]
        self.assertEqual(traces, [b'custom\n', b'1\t2\n'])


if __name__ == '__main__':
    unittest.main()
