# SPDX-License-Identifier: AGPL-3.0-only
import os
import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import bytecode_tools
import image
import profile_inference
import source_candidate
import readable_candidate


class BytecodeToolTests(unittest.TestCase):
    def test_requires_output_and_valid_timeout(self):
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / 'input.lua'
            src.write_text('return 1\n')
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(bytecode_tools.main([str(src)]), 1)
                self.assertEqual(bytecode_tools.main([str(src), '--bytecode-out', str(Path(tmp) / 'x'), '--timeout', '0']), 1)

    def test_rejects_same_paths_and_hardlinks(self):
        with tempfile.TemporaryDirectory() as tmp:
            source, hardlink = Path(tmp) / 'source', Path(tmp) / 'hardlink'
            source.write_bytes(b'return 1')
            os.link(source, hardlink)
            with self.assertRaises(image.InvalidImage):
                bytecode_tools._check_paths([source], [source])
            with self.assertRaises(image.InvalidImage):
                bytecode_tools._check_paths([source], [hardlink])
            with self.assertRaises(image.InvalidImage):
                bytecode_tools._check_paths([source], [Path(tmp) / 'out', Path(tmp) / 'out'])

    def test_external_tool_timeout(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaisesRegex(image.InvalidImage, 'timed out'):
                bytecode_tools._execute([sys.executable, '-c', 'import time; time.sleep(2)'], None,
                                        root / 'out', root / 'err', 0.1)

    @unittest.skipUnless(os.environ.get('LUAC51'), 'set LUAC51 to a trusted Lua 5.1 compiler')
    def test_luac_compiles_but_never_executes_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, result = root / 'error.lua', root / 'out.luac'
            source.write_text('error("this must never execute")\n')
            self.assertEqual(bytecode_tools.main([str(source), '--luac', os.environ['LUAC51'],
                                                  '--bytecode-out', str(result)]), 0)
            self.assertTrue(result.read_bytes().startswith(b'\x1bLua\x51'))

    @unittest.skipUnless(os.environ.get('LUAC51'), 'set LUAC51 to a trusted Lua 5.1 compiler')
    def test_compilation_failure_preserves_destination(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, result = root / 'invalid.lua', root / 'out.luac'
            source.write_text('local = ! invalid\n')
            result.write_bytes(b'keep')
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(bytecode_tools.main([str(source), '--luac', os.environ['LUAC51'],
                                                      '--bytecode-out', str(result)]), 1)
            self.assertEqual(result.read_bytes(), b'keep')

    @unittest.skipUnless(os.environ.get('LUAC51') and os.environ.get('JAVA'), 'set LUAC51 and JAVA')
    def test_invalid_unluac_jar_does_not_overwrite_outputs(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, jar, chunk, result = (root / 'source.lua', root / 'invalid.jar',
                                           root / 'out.luac', root / 'result.lua')
            source.write_text('return 1\n')
            jar.write_bytes(b'not a jar')
            chunk.write_bytes(b'original bytecode')
            result.write_bytes(b'original source')
            with contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(bytecode_tools.main([str(source), '--luac', os.environ['LUAC51'],
                                '--java', os.environ['JAVA'], '--unluac-jar', str(jar),
                                '--unluac-out', str(result), '--bytecode-out', str(chunk)]), 1)
            self.assertEqual(chunk.read_bytes(), b'original bytecode')
            self.assertEqual(result.read_bytes(), b'original source')

    @unittest.skipUnless(os.environ.get('LUAC51') and os.environ.get('JAVA') and os.environ.get('LUA51'),
                         'set LUAC51, JAVA and LUA51 for trusted synthetic differential testing')
    def test_real_unluac_roundtrip_preserves_selected_vm_traces(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            result, chunk = root / 'unluac.lua', root / 'out.luac'
            source = ROOT / 'examples' / 'nested_break.optimized.lua'
            self.assertEqual(bytecode_tools.main([str(source), '--luac', os.environ['LUAC51'],
                            '--java', os.environ['JAVA'], '--unluac-out', str(result),
                            '--bytecode-out', str(chunk)]), 0)
            self.assertIn('Unverified unluac', result.read_text())
            image.parse_source(result.read_bytes())
            lua, harness = os.environ['LUA51'], ROOT / 'tests' / 'loop_harness.lua'
            vm = ROOT / 'tests' / 'fixtures' / 'loop_nested_break.obfuscated.lua'
            for case in ('positive', 'break', 'break_later'):
                for custom in (False, True):
                    with self.subTest(case=case, custom=custom):
                        def trace(path):
                            command = [lua, str(harness), str(path), case]
                            if custom:
                                command.append('custom-unpack')
                            return subprocess.run(command, capture_output=True, check=True, timeout=5).stdout
                        self.assertEqual(trace(vm), trace(result))


    @unittest.skipUnless(os.environ.get('LUAC51') and os.environ.get('JAVA') and os.environ.get('LUA51'),
                         'set LUAC51, JAVA and LUA51 for trusted synthetic differential testing')
    def test_unluac_roundtrip_dynamic_and_metamethod_scenarios(self):
        fixture = ROOT / 'tests' / 'fixtures' / 'loop_dynamic.obfuscated.lua'
        source = fixture.read_bytes()
        profile = profile_inference.infer_profile(source)
        raw = source_candidate.recover(source, profile, image.decode_image(image.extract_candidate(source), profile))
        optimized = readable_candidate.render(raw, 'optimized')[0]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            input_path, output = root / 'candidate.lua', root / 'unluac.lua'
            input_path.write_text(optimized)
            self.assertEqual(bytecode_tools.main([str(input_path), '--luac', os.environ['LUAC51'],
                            '--java', os.environ['JAVA'], '--unluac-out', str(output)]), 0)
            harness = ROOT / 'tests' / 'loop_harness.lua'
            for case in ('positive', 'negative', 'empty', 'meta', 'meta_step', 'badstep'):
                with self.subTest(case=case):
                    def trace(path):
                        return subprocess.run([os.environ['LUA51'], str(harness), str(path), case],
                                              capture_output=True, check=True, timeout=5).stdout
                    self.assertEqual(trace(fixture), trace(output))



    @unittest.skipUnless(os.environ.get('LUAC51') and os.environ.get('JAVA') and os.environ.get('LUA51'),
                         'set LUAC51, JAVA and LUA51 for trusted synthetic corpus testing')
    def test_unluac_roundtrip_on_sixty_sample_corpus(self):
        corpus = ROOT / 'tests' / 'corpus'
        manifest = json.loads((corpus / 'manifest.json').read_text())
        harness = ROOT / 'tests' / 'loop_harness.lua'
        accepted = [item for item in manifest['samples'] if item['status'] == 'candidate']
        self.assertEqual(len(accepted), 57)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            input_path, output = root / 'candidate.lua', root / 'unluac.lua'
            for item in accepted:
                with self.subTest(sample=item['sample']):
                    vm = corpus / (item['sample'] + '.obfuscated.lua')
                    source = vm.read_bytes()
                    profile = profile_inference.infer_profile(source)
                    chunk = image.decode_image(image.extract_candidate(source), profile)
                    raw = source_candidate.recover(source, profile, chunk)
                    input_path.write_text(readable_candidate.render(raw, 'optimized')[0])
                    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                        status = bytecode_tools.main([str(input_path), '--luac', os.environ['LUAC51'],
                                  '--java', os.environ['JAVA'], '--unluac-out', str(output)])
                    self.assertEqual(status, 0)
                    for case in ('positive', 'break', 'break_later'):
                        for mode in (None, 'custom-unpack', 'custom-unpack-nil'):
                            def trace(path):
                                command = [os.environ['LUA51'], str(harness), str(path), case]
                                if mode:
                                    command.append(mode)
                                return subprocess.run(command, capture_output=True, check=True, timeout=5).stdout
                            self.assertEqual(trace(vm), trace(output), (item['sample'], case, mode))



if __name__ == '__main__':
    unittest.main()
