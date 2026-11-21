import unittest

from cleanup import cleanup


class CloseMarkerTests(unittest.TestCase):
    SOURCE = '''local prototype_0
prototype_0 = function()
  ::loop_header::
  error("UNRESOLVED: CLOSE at instruction 392")
  goto loop_header
end
prototype_0()
'''

    def test_close_marker_is_preserved_before_loop_goto(self):
        output, report = cleanup(self.SOURCE, quarantine={'close'})
        self.assertIn('error("UNRESOLVED: CLOSE', output)
        self.assertEqual(report['close_markers_removed'], 0)

    def test_no_close_preserves_marker(self):
        output, report = cleanup(self.SOURCE, disabled={'close'})
        self.assertIn('error("UNRESOLVED: CLOSE at instruction 392")', output)
        self.assertEqual(report['close_markers_removed'], 0)

    def test_close_without_loop_target_is_preserved(self):
        source = self.SOURCE.replace('::loop_header::\n', '::other::\n')
        output, report = cleanup(source)
        self.assertIn('error("UNRESOLVED: CLOSE at instruction 392")', output)
        self.assertEqual(report['close_markers_removed'], 0)


if __name__ == '__main__':
    unittest.main()
