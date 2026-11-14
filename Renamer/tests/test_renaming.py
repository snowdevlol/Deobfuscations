import unittest
from renamer.variable_renamer import rename_source


class RenamingTests(unittest.TestCase):
    def test_roblox_service_chain(self):
        src = "local L0_1 = game:GetService(\"Players\")\nlocal L1_1 = L0_1.LocalPlayer\nlocal L2_1 = L1_1.Name\nprint(L2_1)\n"
        result = rename_source(src)
        self.assertIn("local Players = game:GetService(\"Players\")", result.source)
        self.assertIn("local LocalPlayer = Players.LocalPlayer", result.source)
        self.assertIn("local PlayerName = LocalPlayer.Name", result.source)
        self.assertIn("print(PlayerName)", result.source)

    def test_name_collision_uses_suffix(self):
        src = "local Players = {}\nlocal L0_1 = game:GetService('Players')\nprint(Players, L0_1)\n"
        result = rename_source(src)
        self.assertIn("local Players_2 = game:GetService('Players')", result.source)

    def test_unknown_name_is_explicit_neutral(self):
        src = "local v1 = mysteryCall()\nprint(v1)\n"
        result = rename_source(src)
        self.assertIn("local UnknownVariable1 = mysteryCall()", result.source)

    def test_strings_and_comments_are_byte_preserved(self):
        src = "-- L0_1 comment\nlocal L0_1 = 'L0_1 string' -- trailing L0_1\nprint(L0_1)\n"
        result = rename_source(src)
        self.assertIn("-- L0_1 comment", result.source)
        self.assertIn("'L0_1 string'", result.source)
        self.assertIn("-- trailing L0_1", result.source)
        self.assertIn("print(UnknownVariable1)", result.source)

    def test_preserve_names_disables_changes(self):
        src = "local L0_1 = 1\nprint(L0_1)\n"
        result = rename_source(src, preserve_names=True)
        self.assertEqual(result.source, src)
        self.assertFalse(result.renames)

    def test_rename_all_eligible_includes_readable_locals(self):
        src = "local player = game.Players.LocalPlayer\nprint(player)\n"
        result = rename_source(src, rename_all=True)
        self.assertNotIn("local player", result.source)
        self.assertEqual(result.analysis.symbols[0].use_count, 1)


if __name__ == "__main__":
    unittest.main()
