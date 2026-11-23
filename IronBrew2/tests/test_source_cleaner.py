# SPDX-License-Identifier: AGPL-3.0-only
"""Trusted synthetic inputs only; no user-provided Lua is executed."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import readable_candidate


class CleanerTests(unittest.TestCase):
    def render(self, source):
        return readable_candidate.render(source, 'optimized')

    def test_local_table_environment_and_proven_unpack_are_both_removed(self):
        text = ('local print = print\nlocal flag = true\n'
                'local _env = {print = print, ["flag"] = flag}\n'
                'local _unpack = function(t, start, stop) return t[1], t[2] end\n'
                '_env.print(_unpack({"one", nil}, 1, 2))\n'
                'if _env.flag then _env.print("flag") end\nreturn\n')
        out, report = self.render(text)
        self.assertIn('print("one", nil)', out)
        self.assertIn('if flag then', out)
        self.assertNotIn('_env', out)
        self.assertNotIn('_unpack', out)
        self.assertEqual(report['optimizations']['proven_local_environment_reads_inlined'], 3)
        self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 1)
        self.assertEqual(report['optimizations']['trailing_empty_return_removed'], 1)
        self.assertEqual(readable_candidate.render(text, 'raw')[0], text)

    def test_non_local_or_mutable_bindings_prevent_environment_removal(self):
        cases = (
            'local _env = {print=print}\n_env.print("hi")\n',
            'local print = print\nlocal _env = {print=print}\nprint = other\n_env.print("hi")\n',
            'local print = print\nlocal _env = {print=print}\nlocal f = function(print) return _env.print end\n',
            'local print = print\nlocal _env = {print=print}\ndo local print = other; _env.print("hi") end\n',
        )
        for source in cases:
            with self.subTest(source=source):
                out, report = self.render(source)
                self.assertEqual(report['optimizations']['proven_local_environment_reads_inlined'], 0)
                self.assertIn('_env', out)

    def test_escapes_mutation_dynamic_or_unknown_keys_prevent_removal(self):
        setup = 'local print = print\nlocal _env = {print = print}\n'
        cases = ('other(_env)\n_env.print("x")\n',
                 '_env.print = other\n_env.print("x")\n',
                 '_env[key]("x")\n',
                 '_env.missing()\n',
                 'local _env = other\n_env.print("x")\n',
                 'setmetatable(_env, {})\n_env.print("x")\n')
        for suffix in cases:
            with self.subTest(suffix=suffix):
                out, report = self.render(setup + suffix)
                self.assertEqual(report['optimizations']['proven_local_environment_reads_inlined'], 0)
                self.assertIn('_env', out)

    def test_rebound_and_nonliteral_unpack_are_preserved(self):
        for alias in ('unpack', 'table.unpack', 'custom'):
            with self.subTest(alias=alias):
                out, report = self.render(f'local _unpack = {alias}\nprint(_unpack({{1, nil}}, 1, 2))\n')
                self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 0)
                self.assertIn('_unpack(', out)

    def test_uncleaned_calls_keep_the_local_unpack_declaration(self):
        source = ('local _unpack = function(t,a,b) return t[1] end\n'
                  'print(_unpack({1},1,1))\nprint(_unpack({side()},1,1))\n')
        out, report = self.render(source)
        self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 1)
        self.assertIn('local _unpack', out)
        self.assertIn('_unpack({ side() }', out)
        self.assertIn('print(1)', out)

    def test_empty_return_only_at_chunk_end(self):
        for source in ('return 1\n', 'while true do break end\nreturn 1\n'):
            out, report = self.render(source)
            self.assertEqual(report['optimizations']['trailing_empty_return_removed'], 0)
            self.assertIn('return 1', out)
        out, report = self.render('if flag then return end\nreturn\n')
        self.assertEqual(report['optimizations']['trailing_empty_return_removed'], 1)
        self.assertIn('return', out)

    def test_candidate_scaffold_is_preserved_when_environment_unknown(self):
        raw = (ROOT / 'examples' / 'nested_break.recovered.lua').read_text()
        out, report = self.render(raw)
        self.assertIn('local _env =', out)
        self.assertIn('local _unpack = unpack', out)
        self.assertIn('_env.print(_unpack(', out)
        self.assertEqual(report['optimizations']['proven_local_environment_reads_inlined'], 0)
        self.assertEqual(report['optimizations']['proven_unpack_wrappers_inlined'], 0)

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_cleaned_result_and_nil_arity_match_trusted_lua51(self):
        source = ('local effects = {}\n'
                  'local print = function(...) effects[#effects+1] = select("#", ...) .. ":" .. tostring(select(2, ...)) end\n'
                  'local flag = true\nlocal _env = {print=print, flag=flag}\n'
                  'local _unpack = function(t,a,b) return t[1], t[2], t[3] end\n'
                  '_env.print(_unpack({"A", nil},1,3))\n'
                  'if _env.flag then _env.print("B", "C") end\n'
                  '_G.print(table.concat(effects, "|"))\nreturn\n')
        out, report = self.render(source)
        self.assertEqual(report['optimizations']['proven_local_environment_reads_inlined'], 3)
        self.assertNotIn('_env', out)
        self.assertNotIn('_unpack', out)
        traces = []
        with tempfile.TemporaryDirectory() as tmp:
            for i, text in enumerate((source, out)):
                file = Path(tmp) / f'{i}.lua'
                file.write_text(text)
                traces.append(subprocess.run([os.environ['LUA51'], str(file)], check=True, capture_output=True, timeout=5).stdout)
        self.assertEqual(traces[0], traces[1])
        self.assertEqual(traces[0], b'3:nil|2:C\n')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 for trusted synthetic fixtures only')
    def test_chunk_empty_return_preserves_zero_results(self):
        raw = 'print("hello")\nreturn\n'
        out, _ = self.render(raw)
        with tempfile.TemporaryDirectory() as tmp:
            files = [Path(tmp) / 'a.lua', Path(tmp) / 'b.lua']
            files[0].write_text(raw)
            files[1].write_text(out)
            harness = Path(tmp) / 'test.lua'
            harness.write_text('local f=assert(loadfile(arg[1])); print("arity",select("#",f()))\n')
            results = [subprocess.run([os.environ['LUA51'], str(harness), str(file)], capture_output=True, check=True).stdout for file in files]
        self.assertEqual(results[0], results[1])
        self.assertIn(b'arity\t0', results[0])


if __name__ == '__main__':
    unittest.main()
