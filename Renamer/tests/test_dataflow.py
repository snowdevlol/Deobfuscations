import unittest

from renamer.variable_renamer import rename_source


class AssignmentAwareAnalysisTests(unittest.TestCase):
    def test_later_assignment_supplies_semantic_evidence(self):
        src = 'local L0_1\nL0_1 = game:GetService("Players")\nprint(L0_1)\n'
        result = rename_source(src)
        self.assertIn('local Players', result.source)
        self.assertIn('print(Players)', result.source)
        symbol = result.analysis.symbols[0]
        self.assertEqual(symbol.inferred_type, "RobloxService")
        self.assertTrue(symbol.assignment_tokens)

    def test_register_reuse_with_conflicting_known_types_is_conservative(self):
        src = "local L0_1 = 0\nL0_1 = 'text'\nprint(L0_1)\n"
        result = rename_source(src)
        symbol = result.analysis.symbols[0]
        self.assertEqual(result.source, src)
        self.assertTrue(symbol.flow_conflicted)
        self.assertFalse(result.renames)

    def test_compound_update_and_repeat_until_are_recorded_without_condition_bleed(self):
        src = "local L0_1 = 0\nrepeat\n L0_1 += 1\nuntil L0_1 > 2\nreturn L0_1\n"
        result = rename_source(src)
        symbol = result.analysis.symbols[0]
        self.assertIn("Count += 1", result.source)
        self.assertIn("until Count > 2", result.source)
        self.assertIn("return Count", result.source)
        self.assertEqual(symbol.inferred_type, "Number")
        self.assertIn("numeric-comparison", symbol.semantic_signals)

    def test_method_and_chained_member_evidence_is_static_only(self):
        src = (
            'local L0_1\n'
            'L0_1 = game:GetService("Players")\n'
            'local L1_1\n'
            'L1_1 = L0_1.LocalPlayer\n'
            'print(L1_1.Character.Name)\n'
        )
        result = rename_source(src)
        self.assertIn("local Players", result.source)
        self.assertIn("local LocalPlayer", result.source)
        self.assertIn("Players.LocalPlayer", result.source)
        self.assertIn("LocalPlayer.Character.Name", result.source)

    def test_multiple_return_assignment_keeps_positioned_bindings(self):
        src = "local function values() return 7, 'text' end\nlocal L0_1\nlocal L1_1\nL0_1, L1_1 = values()\nprint(L0_1, L1_1)\n"
        result = rename_source(src)
        symbols = result.analysis.symbols[1:]
        self.assertEqual([symbol.inferred_type for symbol in symbols], ["Number", "String"])
        self.assertTrue(all(symbol.assignment_tokens for symbol in symbols))

    def test_nested_branches_and_shadowing_keep_bindings_separate(self):
        src = "local L0_1 = 0\nif true then\n local L0_1 = 'inner'\n print(L0_1)\nelse\n L0_1 += 1\nend\nprint(L0_1)\n"
        result = rename_source(src)
        symbols = [symbol for symbol in result.analysis.symbols if symbol.original_name == "L0_1"]
        self.assertEqual(len(symbols), 2)
        self.assertNotEqual(symbols[0].scope, symbols[1].scope)
        self.assertIn("print(Count)", result.source)
        self.assertIn("print(L0_1)", result.source)

    def test_closure_capture_and_mutation_remain_visible_after_reassignment(self):
        src = "local L0_1\nL0_1 = 0\nlocal function bump() L0_1 += 1; return L0_1 end\n"
        result = rename_source(src)
        symbol = result.analysis.symbols[0]
        self.assertTrue(symbol.captured)
        self.assertTrue(symbol.mutated_in_closure)
        self.assertGreaterEqual(symbol.read_count, 1)
        self.assertGreaterEqual(symbol.write_count, 2)

    def test_both_rename_modes_use_the_same_conservative_semantics(self):
        src = "local tmp\ntmp = game.Players.LocalPlayer\nprint(tmp)\n"
        normal = rename_source(src)
        all_eligible = rename_source(src, rename_all=True)
        self.assertEqual(normal.source, src)
        self.assertIn("local LocalPlayer", all_eligible.source)
        self.assertIn("print(LocalPlayer)", all_eligible.source)

    def test_uncertain_external_call_is_preserved(self):
        src = "local L0_1\nL0_1 = mysteryCall()\nprint(L0_1)\n"
        result = rename_source(src, rename_all=True)
        self.assertEqual(result.source, src)
        self.assertEqual(result.analysis.symbols[0].semantic_confidence, "low")

    def test_roblox_method_identifier_is_not_renamed(self):
        src = "local L0_1\nL0_1 = game.HttpGet\nprint(L0_1)\n"
        result = rename_source(src, rename_all=True)
        self.assertIn("game.HttpGet", result.source)
        self.assertEqual(result.analysis.symbols[0].inferred_type, "Function")


if __name__ == "__main__":
    unittest.main()
