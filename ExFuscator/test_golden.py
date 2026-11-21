"""Golden runtime regression for the ExFuscator recovery pipeline."""
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from cleanup import PASSES, cleanup, report_text

ROOT = Path(__file__).parent
FIXTURES = ROOT / "tests" / "fixtures"


class GoldenRuntimeTests(unittest.TestCase):
    @unittest.skipUnless(
        shutil.which("lua5.4"),
        "lua5.4 is missing; raw-lift golden runtime test skipped",
    )
    def test_raw_lift_pipeline_matches_expected_output_byte_for_byte(self):
        raw_lift = (FIXTURES / "raw_lift.lua").read_text(encoding="utf-8")
        generated, _ = cleanup(raw_lift)
        expected = (FIXTURES / "expected_output.txt").read_bytes()
        with tempfile.TemporaryDirectory(prefix="exf-raw-golden-") as temp:
            script = Path(temp) / "raw-lift-cleaned.lua"
            script.write_text(generated, encoding="utf-8")
            result = subprocess.run(
                ["lua5.4", str(script)],
                capture_output=True,
                check=False,
            )
        self.assertEqual(result.returncode, 0, result.stderr.decode("utf-8", "replace"))
        self.assertEqual(result.stdout, expected)

    def test_state_dispatcher_pass_has_an_independent_flag_and_counter(self):
        raw_lift = (FIXTURES / "raw_lift.lua").read_text(encoding="utf-8")
        transformed, report = cleanup(raw_lift)
        unchanged, disabled_report = cleanup(raw_lift, disabled={"states"})
        self.assertEqual(report["state_machines_unflattened"], 2)
        self.assertEqual(disabled_report["state_machines_unflattened"], 0)
        self.assertNotEqual(transformed, unchanged)
        self.assertIn("while true do", transformed)

    def test_loop_pass_has_an_independent_flag_and_rebuild_counters(self):
        raw_lift = (FIXTURES / "raw_lift.lua").read_text(encoding="utf-8")
        transformed, report = cleanup(raw_lift)
        without_loops, disabled_report = cleanup(raw_lift, disabled={"loops"})
        self.assertEqual(report["generic_loops_rebuilt"], 1)
        self.assertEqual(report["numeric_loops_rebuilt"], 0)
        self.assertIn("generic loops rebuilt=1", report_text(report))
        self.assertIn("numeric loops rebuilt=0", report_text(report))
        self.assertEqual(disabled_report["generic_loops_rebuilt"], 0)
        self.assertEqual(disabled_report["numeric_loops_rebuilt"], 0)
        self.assertNotEqual(transformed, without_loops)

    def test_expression_pass_has_an_independent_flag_and_dot_field_counter(self):
        source = 'local value = object["field"]\n'
        transformed, report = cleanup(source)
        unchanged, disabled_report = cleanup(source, disabled={"expressions"})
        self.assertIn("object.field", transformed)
        self.assertEqual(report["dot_fields"], 1)
        self.assertEqual(disabled_report["dot_fields"], 0)
        self.assertEqual(unchanged, source)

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
