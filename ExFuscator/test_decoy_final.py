import unittest

from cleanup import cleanup


class FinalDecoySweepTests(unittest.TestCase):
    def test_final_output_has_no_unresolved_decoy_errors(self):
        source = '''local prototype_0
prototype_0 = function()
  error("UNRESOLVED: DECOY_1 at instruction 1")
  return
end
error("UNRESOLVED: DECOY_2 at instruction 2")
prototype_0()
'''
        output, report = cleanup(source)
        self.assertNotRegex(output, r'error\("UNRESOLVED: DECOY_')
        self.assertEqual(report['decoys_removed'], 2)


if __name__ == '__main__':
    unittest.main()
