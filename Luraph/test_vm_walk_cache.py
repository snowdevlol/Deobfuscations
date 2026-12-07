"""Synthetic regressions for incomplete VM request walks and caching."""
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent / 'archive147' / 'engine'))
from obfuscators.luraph_v15 import devirt as D
from luasym import LTable, Unsupported


class RequestWalkTests(unittest.TestCase):
    def walk(self, *, abort=False, node_error=False, restart=False, incomplete=False, requests=()):
        old_buffer, old_table = D.PatchLog(), D.PatchLog()
        dump = SimpleNamespace(buf_patch=old_buffer, tab_patch=old_table, misses={})
        child = LTable(tid=2)
        lifter = SimpleNamespace(requests=set(requests), children=[SimpleNamespace(proto=child)], walk_only=False)
        def run(*args):
            lifter.walk_incomplete = incomplete
            if abort:
                raise Unsupported('incomplete decode')
            return None, [(('state', 1), SimpleNamespace(error='unsupported' if node_error else None))], restart
        prog = SimpleNamespace(dump=dump, globals=None, _walk=run)
        proto = LTable(tid=1)
        with patch.object(D, 'ProtoLifter', return_value=lifter), \
             patch.object(D, 'make_stepper', return_value=object()), \
             patch.object(D, 'stable_patches', return_value=({'patch': 3}, {})):
            result = D._walk_one(prog, object(), object(), proto, {1:'root', 2:'child'})
        self.assertIs(dump.buf_patch, old_buffer)
        self.assertIs(dump.tab_patch, old_table)
        return result

    def test_failed_walk_preserves_discovered_requests_and_children_but_never_caches(self):
        result = self.walk(abort=True, requests={'0,key,7'})
        self.assertEqual(result['requests'], {'0,key,7'})
        self.assertEqual(result['children'], ['child'])
        self.assertEqual(result['errors'], 1)
        self.assertFalse(result['clean'])
        self.assertEqual(result['bw'], {'patch': 3})

    def test_walk_with_error_nodes_is_never_cached_even_without_requests(self):
        result = self.walk(node_error=True)
        self.assertEqual(result['errors'], 1)
        self.assertFalse(result['clean'])

    def test_restart_exhaustion_preserves_requests_but_cannot_be_cached(self):
        result = self.walk(restart=True, requests={'0,key,8'})
        self.assertEqual(result['requests'], {'0,key,8'})
        self.assertEqual(result['errors'], 1)
        self.assertFalse(result['clean'])

    def test_actual_graph_walker_marks_expired_budget_incomplete(self):
        prog = D.Program.__new__(D.Program)
        prog.walk_seconds = 0
        state = SimpleNamespace(key=lambda _link: (0, 1))
        stepper = SimpleNamespace(initial=lambda:state)
        vm = SimpleNamespace(kstack_link=None)
        lifter = SimpleNamespace(walk_only=True)
        _, order, restart = prog._walk(vm, lifter, stepper, 10)
        self.assertEqual(order, [])
        self.assertFalse(restart)
        self.assertTrue(lifter.walk_incomplete)

    def test_time_limited_walk_without_error_nodes_is_not_cached(self):
        result = self.walk(incomplete=True)
        self.assertEqual(result['errors'], 1)
        self.assertFalse(result['clean'])

    def test_clean_walk_without_requests_can_still_be_cached(self):
        result = self.walk()
        self.assertEqual(result['errors'], 0)
        self.assertTrue(result['clean'])
        self.assertEqual(result['children'], ['child'])

    def test_failed_lifter_initialization_is_reported_without_bogus_data(self):
        old_buffer, old_table = D.PatchLog(), D.PatchLog()
        dump = SimpleNamespace(buf_patch=old_buffer, tab_patch=old_table, misses={})
        prog = SimpleNamespace(dump=dump, globals=None)
        with patch.object(D, 'ProtoLifter', side_effect=Unsupported('bad proto')), \
             patch.object(D, 'stable_patches', return_value=({}, {})):
            result = D._walk_one(prog, object(), object(), LTable(tid=1), {})
        self.assertEqual(result['errors'], 1)
        self.assertFalse(result['clean'])
        self.assertEqual(result['requests'], set())
        self.assertIs(dump.buf_patch, old_buffer)
        self.assertIs(dump.tab_patch, old_table)

if __name__ == '__main__':
    unittest.main()
