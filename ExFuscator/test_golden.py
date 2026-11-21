"""Golden runtime regression for the ExFuscator recovery pipeline."""
from pathlib import Path
import subprocess
import unittest

from cleanup import PASSES, cleanup

ROOT = Path(__file__).parent
FIXTURES = ROOT / "tests" / "fixtures"


class GoldenRuntimeTests(unittest.TestCase):
    def test_clean_reference_matches_expected_output_exactly(self):
        actual = subprocess.run(
            ["lua5.4", str(FIXTURES / "golden.lua")],
            check=True,
            capture_output=True,
            text=True,
        ).stdout
        expected = (FIXTURES / "expected_output.txt").read_text(encoding="utf-8")
        self.assertEqual(actual, expected)

    def test_each_cleanup_pass_preserves_golden_runtime(self):
        source = (FIXTURES / "golden.lua").read_text(encoding="utf-8")
        expected = (FIXTURES / "expected_output.txt").read_text(encoding="utf-8")
        names = {name for name, _ in PASSES}
        for name, _ in PASSES:
            with self.subTest(pass_name=name):
                transformed, _ = cleanup(source, disabled=names - {name})
                candidate = FIXTURES / (".golden-" + name + ".lua")
                candidate.write_text(transformed, encoding="utf-8")
                try:
                    actual = subprocess.run(
                        ["lua5.4", str(candidate)],
                        check=True,
                        capture_output=True,
                        text=True,
                    ).stdout
                finally:
                    candidate.unlink(missing_ok=True)
                self.assertEqual(actual, expected)


if __name__ == "__main__":
    unittest.main()
