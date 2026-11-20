"""Non-executing raw VM export tests, including an opt-in private sample."""
import contextlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import vm_export

from candidate_listing import extract_candidate_data
from inspect_v13 import DataReader, Unsupported
from test_lua_subset import fixture
from vm_export import export_document, flatten, raw_value, vm_view


def restore(value):
    if isinstance(value, list):
        return [restore(x) for x in value]
    if isinstance(value, dict):
        if '$bytes_hex' in value:
            return bytes.fromhex(value['$bytes_hex'])
        if '$map' in value:
            return {(key['integer'] if 'integer' in key else bytes.fromhex(key['bytes_hex'])): restore(val)
                    for key, val in value['$map']}
    return value


class RawVmExportTests(unittest.TestCase):
    def test_raw_map_round_trip_preserves_binary_key_types_and_ordered_arrays(self):
        original = {b'1': b'\x00\xff', 1: [True, False, {b'child': [1, 2]}]}
        self.assertEqual(restore(json.loads(json.dumps(raw_value(original)))), original)
        with self.assertRaises(Unsupported):
            raw_value({True: 1})

    def test_synthetic_vm_retains_raw_blocks_slots_and_edges(self):
        root, model = fixture()
        mapping = {name: code for code, name in model.names.items()}
        mapping['ij'] = 50
        items = list(model.slots)
        items[2] = b'encoded descriptor'
        root.update({b'B': items, b'M': model.operands, b'w': model.metadata, b'v': 9})
        view = vm_view(root, mapping, constant_slots={3}, ir_constants=model.constants)
        self.assertEqual(restore(view['raw_root']), root)
        self.assertEqual(len(view['slots']), len(items))
        self.assertEqual(view['slots'][2]['raw_constant_descriptor_hex'], items[2].hex())
        proto = view['prototypes'][0]
        self.assertEqual(proto['entry_pc_label'], 10)
        self.assertEqual(proto['parameter_count'], 1)
        self.assertIsNone(proto['register_count'])
        blocks = {x['pc_label']: x for x in proto['blocks_sorted_by_label_not_execution_order']}
        self.assertEqual(blocks[10]['successor_labels_raw'], [20, 30])
        self.assertEqual(blocks[20]['raw_block'], root[b's'][9][b'G'][20])
        self.assertIn(3, blocks[20]['referenced_constant_slots_candidate'])
        self.assertEqual(blocks[20]['statement_ir_candidate']['status'], 'candidate')
        self.assertEqual(flatten(root, mapping['J'])[0], model.slots)

    def test_bad_input_does_not_create_output_or_overwrite_existing_file(self):
        with tempfile.TemporaryDirectory() as directory:
            src, out = Path(directory) / 'input.lua', Path(directory) / 'data.json'
            src.write_text('return 1', encoding='ascii')
            script = Path(__file__).with_name('vm_export.py')
            cmd = [sys.executable, str(script), '--accept-unverified-candidates', str(src), '-o', str(out)]
            result = subprocess.run(cmd, capture_output=True, timeout=30)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(out.exists())
            out.write_text('unchanged', encoding='ascii')
            result = subprocess.run(cmd, capture_output=True, timeout=30)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(out.read_text(encoding='ascii'), 'unchanged')

    def test_output_limit_removes_partial_file(self):
        with tempfile.TemporaryDirectory() as directory:
            src, out = Path(directory) / 'input.lua', Path(directory) / 'data.json'
            src.write_text('synthetic', encoding='ascii')
            with mock.patch.object(vm_export, 'resource_limits'), \
                 mock.patch.object(vm_export, 'export_document', return_value={'data': 'x' * 100}), \
                 mock.patch.object(vm_export, 'MAX_OUTPUT', 32), \
                 contextlib.redirect_stderr(io.StringIO()):
                result = vm_export.main(['--accept-unverified-candidates', str(src), '-o', str(out)])
            self.assertEqual(result, 1)
            self.assertFalse(out.exists())

    @unittest.skipUnless(os.environ.get('GOOFY_V13_SAMPLE'), 'external sample not provided')
    def test_private_sample_all_roots_and_blocks_round_trip(self):
        text = Path(os.environ['GOOFY_V13_SAMPLE']).read_text(encoding='ascii')
        root, _, records, details = extract_candidate_data(text, include_details=True)
        doc = export_document(text)
        self.assertEqual(doc['status'], 'unverified_static_candidates_not_decompiled')
        self.assertEqual(len(doc['opcode_map']), len(details['opcode_mapping']))
        self.assertEqual(len(doc['constants_stage_0_candidate']), len(records))
        roots = [('bootstrap', details['bootstrap_root']), ('stage_0_candidate', root),
                 ('stage_1_candidate', details['stage_roots'][1])]
        for name, original in roots:
            view = doc['vm_stages'][name]['vm']
            self.assertEqual(restore(view['raw_root']), original)
            self.assertEqual(len(view['prototypes']), len(original[b's']))
            for proto in view['prototypes']:
                expected = original[b's'][proto['prototype_id']]
                actual = {block['pc_label']: block['raw_block'] for block in proto['blocks_sorted_by_label_not_execution_order']}
                self.assertEqual(actual, expected[b'G'])
                self.assertIsNone(proto['register_count'])
        self.assertEqual(DataReader(bytes.fromhex(doc['vm_stages']['bootstrap']['serialized_hex'])).read(), details['bootstrap_root'])
        self.assertEqual(DataReader(bytes.fromhex(doc['vm_stages']['two_root_serialized_hex'])).read(), details['stage_roots'])
        lazy = next(x for x in doc['constants_stage_0_candidate'] if x['slot'] == 2692)
        self.assertEqual(lazy['candidate_type'], 'unresolved-lazy')
        self.assertFalse(lazy['proven_runtime_value'])
        self.assertEqual(lazy['candidate_lazy_result']['length'], 256)
        self.assertTrue(lazy['candidate_lazy_result']['is_permutation_of_0_to_255'])
        self.assertEqual(len(doc['constants_stage_1_candidate']), 15)
        json.dumps(doc)  # JSON serialization only; candidate data is never printed.
        self.assertEqual(len(doc['constants_bootstrap_candidate']), len(details['bootstrap_constants']))
        self.assertEqual(len(doc['constants_stage_1_candidate']), 15)
        # Existing files are never overwritten, even for a supported input.
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory) / 'existing.json'
            out.write_text('unchanged', encoding='ascii')
            cmd = [sys.executable, str(Path(__file__).with_name('vm_export.py')),
                   '--accept-unverified-candidates', os.environ['GOOFY_V13_SAMPLE'], '-o', str(out)]
            result = subprocess.run(cmd, capture_output=True, timeout=30)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(out.read_text(encoding='ascii'), 'unchanged')


if __name__ == '__main__':
    unittest.main()
