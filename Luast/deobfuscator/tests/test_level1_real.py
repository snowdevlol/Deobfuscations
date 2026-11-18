from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path(__file__).resolve().parent / "fixtures" / "level1_real_v113.lua"


class RealLevel1RecoveryTest(unittest.TestCase):
    def test_real_v113_level1_dispatch_is_recovered(self):
        sys.path.insert(0, str(ROOT / "deobfuscator"))
        from luastdeob.parser import parse
        from luastdeob.pipeline import deobfuscate

        source = FIXTURE.read_text(encoding="utf-8")
        output, report = deobfuscate(source, emit_static_data=False)
        self.assertEqual(report.static_recovery, "v1.1.3-level1-dispatch-unrolled")
        self.assertGreater(len(output), 1000)
        self.assertNotIn("while true do\n    I", output)
        parse(output)
        self.assertIn("GetPlayers", output)
        self.assertIn("GenerateReport", output)

    def test_bot_adapter_writes_source_for_real_v113_level1(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "recovered.lua"
            proc = subprocess.run(
                [sys.executable, str(ROOT / "deobfuscator" / "bot_adapter.py"),
                 str(FIXTURE), str(output)],
                text=True, capture_output=True, check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            self.assertIn("LUAST_V1:MODE=source", proc.stdout)
            self.assertTrue(output.exists())
            self.assertGreater(output.stat().st_size, 1000)

    def test_source_only_expands_constant_pool_reads(self):
        sys.path.insert(0, str(ROOT / "deobfuscator"))
        from luastdeob.pipeline import deobfuscate

        source = FIXTURE.read_text(encoding="utf-8")
        output, report = deobfuscate(source, emit_static_data=False, source_only=True)
        self.assertEqual(report.output_kind, "source")
        self.assertEqual(report.static_recovery, "v1.1.3-level1-dispatch-unrolled")
        self.assertEqual(re.findall(r"\b[A-Za-z_]\w*\[\d+\]", output), [])
        self.assertNotRegex(output, r"\bM\b")
        from luastdeob.parser import parse
        parse(output)


if __name__ == "__main__":
    unittest.main()
