# SPDX-License-Identifier: AGPL-3.0-only
import copy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import image
import profile_inference
import source_candidate
from luastdeob import ast_nodes as A

FIXTURES = ROOT / 'tests' / 'fixtures'


def candidate(name):
    source = (FIXTURES / (name + '.obfuscated.lua')).read_bytes()
    profile = profile_inference.infer_profile(source)
    chunk = image.decode_image(image.extract_candidate(source), profile)
    return source_candidate.recover(source, profile, chunk)


class SourceCandidateTests(unittest.TestCase):
    def test_small_samples_generate_parseable_candidates(self):
        for name in ('simple', 'unminified', 'b', 'math', 'metatable', 'results', 'results_args', 'jump', 'super_jump'):
            with self.subTest(name=name):
                text = candidate(name)
                block = image.parse_source(text.encode())
                self.assertIsInstance(block.stmts[-1], A.Return)
                self.assertIn('Unverified source candidate', text)
        self.assertIn('"a\\000b"', candidate('b'))
        self.assertIn('false', candidate('b'))
        self.assertIn('local _left, _right', candidate('math'))
        self.assertIn('["value"]', candidate('metatable'))

    def test_superoperator_binary_followed_by_jump_regression(self):
        import dispatch
        source = (FIXTURES / 'super_jump.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        tree = image.parse_source(source)
        roles, root = source_candidate.roles_for(tree)
        enum, _ = dispatch.find_dispatch(tree)
        kinds = source_candidate.split_superoperator(
            dispatch.select_handler(root, enum, chunk['instructions'][1]['virtual_opcode']), roles)
        self.assertEqual(kinds, ['ADD_RK', 'GETGLOBAL', 'MOVE', 'CALL_NORESULT', 'JMP'])
        self.assertIn('return', candidate('super_jump'))

    def test_unknown_control_flow_and_children_are_rejected(self):
        for name in ('nested', 'lines', 'infinite', 'partial'):
            with self.subTest(name=name), self.assertRaises(image.InvalidImage):
                candidate(name)

    def test_all_declared_handler_templates_classify_uniquely(self):
        roles = {name: name for name in ('Stk', 'Inst', 'Const', 'Env', 'Instr', 'Top', 'Unpack', 'InstrPoint')}
        for kind, template in source_candidate.TEMPLATE_AST.items():
            with self.subTest(kind=kind):
                self.assertEqual(source_candidate.classify(template.stmts, roles, set()), kind)

    def test_only_exact_handler_ast_is_accepted(self):
        roles = {'Stk': 's', 'Inst': 'i', 'Const': 'k', 'Env': 'e', 'Instr': 'f', 'Top': 't', 'Unpack': 'u', 'InstrPoint': 'p'}
        block = image.parse_source(b's[i[2]]=k[i[3]]')
        self.assertEqual(source_candidate.classify(block.stmts, roles, set()), 'LOADK')
        tampered = image.parse_source(b's[i[2]]=k[i[3]]; side_effect()')
        with self.assertRaises(image.InvalidImage):
            source_candidate.classify(tampered.stmts, roles, set())
        # An unrelated local collision must not be silently treated as a VM role.
        with self.assertRaises(image.InvalidImage):
            source_candidate.split_superoperator(image.parse_source(b'local s; s[i[2]]=k[i[3]]'), roles)

    def test_modified_scaffold_side_effects_fail_closed(self):
        original = (FIXTURES / 'unminified.obfuscated.lua').read_bytes()
        variants = [
            original.replace(b'local function gFloat()', b'local function gFloat() side_effect()', 1),
            original.replace(b'local function Deserialize()', b'local function Deserialize() side_effect()', 1),
            b'side_effect(); ' + original,
        ]
        for source in variants:
            self.assertNotEqual(source, original)
            with self.subTest(prefix=source[:50]), self.assertRaises(image.InvalidImage):
                profile = profile_inference.infer_profile(source)
                chunk = image.decode_image(image.extract_candidate(source), profile)
                source_candidate.recover(source, profile, chunk)

    def test_malformed_operands_fail_closed(self):
        source = (FIXTURES / 'simple.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        bad = copy.deepcopy(chunk)
        bad['instructions'][0]['b'] = 100000
        with patch.object(image, 'decode_image', return_value=bad), self.assertRaises(image.InvalidImage) as err:
            source_candidate.recover(source, profile, bad)
        self.assertNotIn('prototype does not match', str(err.exception))
        bad = copy.deepcopy(chunk)
        bad['instructions'] = bad['instructions'][:1]
        with patch.object(image, 'decode_image', return_value=bad), self.assertRaises(image.InvalidImage) as err:
            source_candidate.recover(source, profile, bad)
        self.assertNotIn('prototype does not match', str(err.exception))

    def test_cannot_supply_a_forged_decoded_prototype(self):
        source = (FIXTURES / 'simple.obfuscated.lua').read_bytes()
        profile = profile_inference.infer_profile(source)
        chunk = image.decode_image(image.extract_candidate(source), profile)
        chunk['instructions'][0]['b'] = 100000
        with self.assertRaisesRegex(image.InvalidImage, 'prototype does not match'):
            source_candidate.recover(source, profile, chunk)

    def test_cli_refusal_keeps_existing_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'out.lua'
            out.write_bytes(b'keep me')
            proc = subprocess.run([sys.executable, str(ROOT / 'image.py'), str(FIXTURES / 'partial.obfuscated.lua'),
                                   '--infer-profile', '--source', str(out)], capture_output=True, check=False)
            self.assertNotEqual(proc.returncode, 0)
            self.assertEqual(out.read_bytes(), b'keep me')

    @unittest.skipUnless(os.environ.get('LUA51'), 'set LUA51 to a Lua 5.1 interpreter for synthetic differential tests')
    def test_synthetic_differential_and_metamethods(self):
        lua = os.environ['LUA51']
        harness = ROOT / 'tests' / 'harness.lua'
        # These are trusted local synthetic fixtures only, never user scripts.
        with tempfile.TemporaryDirectory() as tmp:
            for name in ('simple', 'b', 'math', 'metatable', 'results', 'results_args', 'jump', 'control', 'super_jump'):
                with self.subTest(name=name):
                    path = Path(tmp) / (name + '.lua')
                    path.write_text(candidate(name))
                    traces = [subprocess.run([lua, str(harness), str(p)], capture_output=True, check=True).stdout
                              for p in (FIXTURES / (name + '.lua'), FIXTURES / (name + '.obfuscated.lua'), path)]
                    self.assertEqual(traces[0], traces[1])
                    self.assertEqual(traces[0], traces[2])
                    # A replaced global unpack is observable in the VM but
                    # not in the original source; compare candidate to VM.
                    altered = [subprocess.run([lua, str(harness), str(p), 'custom-unpack'], capture_output=True, check=True).stdout
                               for p in (FIXTURES / (name + '.obfuscated.lua'), path)]
                    self.assertEqual(altered[0], altered[1])


if __name__ == '__main__':
    unittest.main()
