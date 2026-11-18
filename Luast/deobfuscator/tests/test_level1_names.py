"""Evidence and safety checks for descriptive (not original) local names."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from luastdeob.level1_names import infer_local_names
from luastdeob.parser import parse


class SemanticNamesTest(unittest.TestCase):
    def names(self, source, original=''):
        tree = parse(source)
        return infer_local_names(tree, parse(original or source))

    def test_explicit_globals_fields_and_service(self):
        names = self.names('''local Arena1 = print
local Arena2 = game
local Arena3 = Arena2:GetService("Players")
local Arena4 = Arena3.LocalPlayer
local Arena5 = Arena2
''')
        self.assertEqual(names, {'Arena1': 'printRef', 'Arena2': 'gameRef',
                                 'Arena3': 'playersService', 'Arena4': 'localPlayer',
                                 'Arena5': 'gameRef2'})

    def test_explicit_receiver_call_can_be_named_without_resugaring(self):
        names = self.names('''local Arena1 = game
local Arena2 = Arena1.GetService(Arena1, "Players")
''')
        self.assertEqual(names, {'Arena1': 'gameRef', 'Arena2': 'playersService'})

    def test_never_confuse_reassignment_with_original_value(self):
        names = self.names('''local Arena1 = game
Arena1 = other
local Arena2 = source.Name
Arena2 = nil
local Arena3 = nil
Arena3 = game
local Arena4 = nil
Arena4 = nil
Arena4 = source.Name
''')
        self.assertNotIn('Arena1', names)
        self.assertNotIn('Arena2', names)
        self.assertEqual(names['Arena3'], 'gameRef')
        self.assertEqual(names['Arena4'], 'nameRef')

    def test_conditional_loop_closure_and_compound_writes_are_neutral(self):
        names = self.names('''local Arena1 = game
if flag then Arena1 = other end
local Arena2 = game
while flag do Arena2 = other end
local Arena3 = game
local Arena4 = function() Arena3 = other end
local Arena5 = game
Arena5 += 1
''')
        for name in ('Arena1', 'Arena2', 'Arena3', 'Arena5'):
            self.assertNotIn(name, names)

    def test_ambiguous_multiple_returns_and_dynamic_service_remain_neutral(self):
        names = self.names('''local Arena1, Arena2 = fn()
local Arena3 = obj:GetService(serviceName)
local Arena4 = obj:GetService("not a name")
''')
        self.assertEqual(names, {})

    def test_avoid_original_global_and_local_names(self):
        source = 'local Arena1 = print\nlocal Arena2 = game\n'
        names = self.names(source, 'printRef = 1\nlocal gameRef = 2\n')
        self.assertEqual(names, {'Arena1': 'printRef2', 'Arena2': 'gameRef2'})

    def test_method_name_and_untrusted_string_are_not_identifiers(self):
        names = self.names('''local Arena1 = source["not-valid"]
local Arena2 = obj:GetService("a-b")
local Arena3 = source["while"]
''')
        self.assertEqual(names, {})

    def test_alias_cycles_and_duplicate_bindings_have_no_guess(self):
        names = self.names('''local Arena1 = Arena2
local Arena2 = Arena1
''')
        self.assertEqual(names, {})
        names = self.names('''local Arena1 = game
do local Arena1 = print end
''')
        self.assertEqual(names, {})


if __name__ == '__main__':
    unittest.main()
