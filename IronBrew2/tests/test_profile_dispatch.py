# SPDX-License-Identifier: AGPL-3.0-only
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import profile_inference as profiles
import dispatch

FIXTURES = ROOT / 'tests' / 'fixtures'


class ProfileDispatchTests(unittest.TestCase):
    def test_inferred_profiles_against_instrumented_generator(self):
        for name in ('simple', 'nested', 'control', 'lines', 'unminified', 'b', 'math', 'metatable', 'results', 'results_args', 'jump', 'infinite'):
            with self.subTest(name=name):
                source = (FIXTURES / (name + '.obfuscated.lua')).read_bytes()
                blob = image.extract_candidate(source)
                self.assertEqual(blob, (FIXTURES / (name + '.bin')).read_bytes())
                oracle = json.loads((FIXTURES / (name + '.profile.json')).read_text())
                inferred = profiles.infer_profile(source)
                for key in ('primary_xor_key', 'instruction_xor_key1', 'instruction_xor_key2', 'constant_mapping', 'preserve_line_info'):
                    self.assertEqual(inferred[key], oracle[key], key)
                # StringTable and disabled LineInfo generate no stream bytes:
                # their original position is unrecoverable and immaterial.
                ignored = {'StringTable'} | (set() if oracle['preserve_line_info'] else {'LineInfo'})
                self.assertEqual([x for x in inferred['chunk_steps'] if x not in ignored],
                                 [x for x in oracle['chunk_steps'] if x not in ignored])
                self.assertEqual(image.decode_image(blob, inferred), image.decode_image(blob, oracle))

    def test_unminified_dispatch_against_original_handler_generator(self):
        source = (FIXTURES / 'unminified.obfuscated.lua').read_bytes()
        oracle = json.loads((FIXTURES / 'unminified.handlers.json').read_text())
        enum, root = dispatch.find_dispatch(image.parse_source(source))
        self.assertGreater(len(oracle), 1)
        for opcode, text in enumerate(oracle):
            with self.subTest(opcode=opcode):
                expected = image.parse_source(text.encode())
                actual = dispatch.select_handler(root, enum, opcode)
                self.assertEqual(dispatch.ast_data(actual, [0]), dispatch.ast_data(expected, [0]))

    def test_candidate_dispatch_minified_and_line_info(self):
        for name in ('simple', 'nested', 'control', 'lines'):
            with self.subTest(name=name):
                source = (FIXTURES / (name + '.obfuscated.lua')).read_bytes()
                blob = image.extract_candidate(source)
                chunk = image.decode_image(blob, profiles.infer_profile(source))
                ops = dispatch.prototype_opcodes(chunk)
                result = dispatch.handler_candidates(source, ops)
                self.assertEqual(set(result), {str(x) for x in ops})
                self.assertTrue(all(v['node'] == 'Block' for v in result.values()))

    def test_reject_unrecognized_input_and_preserve_unsupported_predicate(self):
        with self.assertRaises(image.InvalidImage):
            profiles.infer_profile(b'print("not an IronBrew VM")')
        tree = image.parse_source(b'if op <= 2 then if side_effect() then x() end else y() end')
        selected = dispatch.select_handler(tree.stmts[0], 'op', 0)
        self.assertEqual(len(selected.stmts), 1)
        self.assertIsInstance(selected.stmts[0], image.A.If)
        condition = selected.stmts[0].branches[0][0]
        self.assertIsInstance(condition, image.A.Call)
        with self.assertRaises(image.InvalidImage):
            dispatch.select_handler(tree.stmts[0], 'op', 2048)

    def test_cli_infer_handlers(self):
        proc = subprocess.run([sys.executable, str(ROOT / 'image.py'), str(FIXTURES / 'simple.obfuscated.lua'),
                               '--infer-profile', '--handlers'], capture_output=True, check=True)
        data = json.loads(proc.stdout)
        self.assertFalse(data['source_recovered'])
        self.assertTrue(data['handler_ast_candidates'])
        self.assertEqual(data['classification'], 'unverified-compressed-vm-image-candidate')


if __name__ == '__main__':
    unittest.main()
