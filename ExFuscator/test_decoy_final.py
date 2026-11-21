import unittest

from cleanup import cleanup


class FinalDecoySweepTests(unittest.TestCase):
    def test_unknown_decoys_are_not_removed(self):
        source = '''local prototype_0
prototype_0 = function()
  error("UNRESOLVED: DECOY_1 at instruction 1")
  return
end
error("UNRESOLVED: DECOY_2 at instruction 2")
prototype_0()
'''
        output, report = cleanup(source, quarantine={'decoy'})
        self.assertIn('UNRESOLVED: DECOY_1', output)
        self.assertIn('UNRESOLVED: DECOY_2', output)
        self.assertEqual(report['decoys_removed'], 0)


if __name__ == '__main__':
    unittest.main()
