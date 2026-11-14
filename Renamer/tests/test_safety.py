import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]


class SafetyTests(unittest.TestCase):
    def test_cli_treats_input_as_data_and_keeps_original(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            marker = root / "SHOULD_NOT_EXIST"
            source = root / "untrusted.lua"
            source.write_text(f"local L0_1 = os.execute('touch {marker}')\nprint(L0_1)\n", encoding="utf-8")
            run = subprocess.run([sys.executable, str(PROJECT / "Renamer.py"), str(source)],
                                 cwd=PROJECT, capture_output=True, text=True, timeout=10)
            self.assertEqual(run.returncode, 0, run.stderr)
            self.assertFalse(marker.exists())
            self.assertIn("local L0_1", source.read_text(encoding="utf-8"))
            self.assertTrue((root / "untrusted_renamed.lua").exists())

    def test_cli_refuses_input_path_as_output(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "input.lua"
            source.write_text("local L0_1 = 1\n", encoding="utf-8")
            before = source.read_bytes()
            run = subprocess.run([sys.executable, str(PROJECT / "Renamer.py"), str(source), "-o", str(source)],
                                 cwd=PROJECT, capture_output=True, text=True, timeout=10)
            self.assertEqual(run.returncode, 2)
            self.assertEqual(source.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
