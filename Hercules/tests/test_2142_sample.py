"""Sample-specific bytecode regressions. Never execute the unknown input."""
import hashlib
import os
import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deobfuscator'))
from deobfhercules import deobfuscate
from deobfhercules.vm_analysis import analyse_tree


@unittest.skipUnless(os.environ.get('HERCULES_2142_SAMPLE'), 'pinned 2142 sample not configured')
class Sample2142(unittest.TestCase):
    def test_root_rk_and_empty_wire_constant_remain_distinct(self):
        raw = Path(os.environ['HERCULES_2142_SAMPLE']).read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), 'e931ad2b9f3c390c1b71c5852c79ecf3791ee16966622f6bb33b9a3e0a55193f')
        result = deobfuscate(raw.decode('utf-8'))
        self.assertFalse(result.success)
        self.assertEqual(result.status, 'PARTIAL_SUCCESS')
        self.assertEqual(result.stats['unresolved_constants'], 0)
        self.assertEqual(result.stats['prototypes'], 15)
        self.assertEqual(result.stats['total_instructions'], 762)
        self.assertEqual(result.stats['recovered_prototypes'], 14)
        c = result.chunk
        analysis = analyse_tree(c)[0]
        title = c.Instructions[140]
        self.assertIn(140, analysis.reachable)
        self.assertEqual((title.opname, title.A, title.s, c.Constants[title.B - 256]), ('SETTABLE', 8, True, 'Title'))
        default = c.Instructions[208]
        self.assertEqual((default.opname, default.A, default.s, default.a), ('SETTABLE', 13, True, True))
        self.assertEqual((c.Constants[default.B - 256], c.Constants[default.C - 256]), ('Default', ''))
        self.assertIn('empty string constant semantics', result.stats['prototype_failures'][0]['reason'])
