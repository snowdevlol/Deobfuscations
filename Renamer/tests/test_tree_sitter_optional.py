import unittest
from pathlib import Path

try:
    import tree_sitter_luau
    from tree_sitter import Language, Parser
except ImportError:
    tree_sitter_luau = None

from renamer.variable_renamer import rename_source


@unittest.skipIf(tree_sitter_luau is None, "optional tree-sitter-luau dependency is not installed")
class OptionalTreeSitterTests(unittest.TestCase):
    def test_examples_parse_before_and_after(self):
        project = Path(__file__).resolve().parents[1]
        parser = Parser(Language(tree_sitter_luau.language()))
        for relative in ("examples/roblox_before.lua", "examples/typed_before.luau"):
            source = (project / relative).read_text(encoding="utf-8")
            for candidate in (source, rename_source(source).source):
                tree = parser.parse(candidate.encode("utf-8"))
                self.assertFalse(tree.root_node.has_error, f"syntax error while checking {relative}")


if __name__ == "__main__":
    unittest.main()
