"""The candidate renderer never runs Lua; it preserves uncertainty and syntax."""
import contextlib
import copy
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

from luaparser import ast
import luau_candidate
from inspect_v13 import Unsupported


def ir(kind, value=None, children=None):
    return {'kind': kind, 'value': value, 'children': children or []}


def fixture():
    stmt = {'kind': 'assign', 'value': 1, 'expressions': [ir('target-register', 4),
             ir('constant-string', {'$bytes_hex': b'hello\n"world'.hex()})], 'children': []}
    block = {'pc_label': 9, 'instruction_slot': 3, 'opcode_candidate': 77,
             'compiler_symbol_candidate': 'op\nerror("injected")', 'operand_slot_refs': [4],
             'referenced_constant_slots_candidate': [4], 'metadata': None,
             'successor_labels_raw': [10], 'statement_ir_candidate': {'status': 'candidate', 'statement': stmt}}
    block2 = dict(block, pc_label=10, instruction_slot=4, successor_labels_raw=[],
                  statement_ir_candidate={'status': 'unmodeled'})
    proto = {'prototype_id': 1, 'entry_pc_label': 9, 'parameter_slots': [], 'upvalue_cell_ids': [],
             'vararg_candidate': False, 'child_prototypes_candidate': [],
             'blocks_sorted_by_label_not_execution_order': [block, block2]}
    vm = {'entry_prototype_id': 1, 'prototypes': [proto]}
    const = [{'slot': 4, 'candidate_type': 'string', 'candidate_value_hex': b'hello'.hex(), 'tag': 69},
             {'slot': 5, 'candidate_type': 'unresolved-lazy', 'candidate_value_hex': None, 'tag': None}]
    return {'schema':'goofy-v13-vm-export-v1','status':'unverified_static_candidates_not_decompiled',
            'vm_stages': {name: {'vm': copy.deepcopy(vm)} for name in ('bootstrap', 'stage_0_candidate', 'stage_1_candidate')},
            'constants_bootstrap_candidate': copy.deepcopy(const),
            'constants_stage_0_candidate': copy.deepcopy(const), 'constants_stage_1_candidate': copy.deepcopy(const)}


def syntax(source):
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        ast.parse(source)


class CandidateTests(unittest.TestCase):
    def test_synthetic_candidate_is_disabled_lua_syntax_and_preserves_unknowns(self):
        source = luau_candidate.render(fixture())
        syntax(source)
        self.assertTrue(source.startswith(luau_candidate.HEADER + '\n'))
        self.assertIn('do error("Unverified candidate listing:', source)
        self.assertIn('R[4] = "hello\\010\\"world"', source)
        self.assertIn('pc = 10 -- candidate edge', source)
        self.assertIn('unknown("unmodeled instruction at slot 4")', source)
        self.assertIn('kind = "unresolved-lazy", raw_candidate_bytes = nil', source)
        # Newlines from adversarial metadata remain escaped inside a comment.
        self.assertNotIn('\nerror("injected")', source)

    def test_missing_assignment_values_stay_unknown_not_fabricated_nil(self):
        doc = fixture()
        block = doc['vm_stages']['stage_0_candidate']['vm']['prototypes'][0]['blocks_sorted_by_label_not_execution_order'][0]
        block['statement_ir_candidate']['statement']['expressions'] = [ir('target-register', 4)]
        source = luau_candidate.render(doc)
        syntax(source)
        self.assertIn('R[4] = unknown("missing assignment values")', source)

    def test_rejects_bad_schema_duplicate_labels_and_excess_output(self):
        doc = fixture()
        doc['schema'] = 'something else'
        with self.assertRaises(Unsupported): luau_candidate.render(doc)
        doc = fixture()
        doc['vm_stages']['bootstrap']['vm']['prototypes'][0]['blocks_sorted_by_label_not_execution_order'][1]['pc_label'] = 9
        with self.assertRaises(Unsupported): luau_candidate.render(doc)
        with mock.patch.object(luau_candidate, 'MAX_OUTPUT', 20):
            with self.assertRaises(Unsupported): luau_candidate.render(fixture())

    def test_cli_json_no_overwrite_and_rejects_wrong_extension(self):
        with tempfile.TemporaryDirectory() as d:
            inp, out = Path(d)/'input.json', Path(d)/'output.luau'
            inp.write_text(json.dumps(fixture()))
            cmd = [sys.executable, str(Path(luau_candidate.__file__)), '--from-vm-json',
                   '--accept-unverified-candidates', str(inp), '-o', str(out)]
            result = subprocess.run(cmd, capture_output=True, timeout=30)
            self.assertEqual(result.returncode, 0)
            syntax(out.read_text())
            content = out.read_bytes()
            self.assertNotEqual(subprocess.run(cmd, capture_output=True, timeout=30).returncode, 0)
            self.assertEqual(out.read_bytes(), content)
            self.assertNotEqual(subprocess.run(cmd[:-1] + [str(Path(d)/'bad.json')], capture_output=True, timeout=30).returncode, 0)
            self.assertFalse((Path(d)/'bad.json').exists())

    @unittest.skipUnless(os.environ.get('GOOFY_VM_JSON'), 'private VM data not supplied')
    def test_private_vm_data_parses_without_execution(self):
        doc = json.loads(Path(os.environ['GOOFY_VM_JSON']).read_bytes())
        source = luau_candidate.render(doc)
        syntax(source)
        count = sum(len(doc['vm_stages'][name]['vm']['prototypes']) for name in ('bootstrap','stage_0_candidate','stage_1_candidate'))
        self.assertEqual(source.count(' = function(...)'), count)
        self.assertIn('[2692] = {kind = "unresolved-lazy", raw_candidate_bytes = nil', source)
        self.assertIn('unknown("unmodeled instruction', source)


if __name__ == '__main__': unittest.main()
