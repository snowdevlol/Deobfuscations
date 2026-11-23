# SPDX-License-Identifier: AGPL-3.0-only
import hashlib
import json
import os
from pathlib import Path
import subprocess
import unittest

CORPUS = Path(__file__).resolve().parents[2] / "tests/eatfucator"


class ReadableCorpusTests(unittest.TestCase):
    def test_v2_manifest_and_candidates(self):
        root = CORPUS / "v2"
        rows = json.loads((root / "manifest.json").read_text())["samples"]
        self.assertEqual(len(rows), 130)
        self.assertEqual([r["id"] for r in rows], [f"{i:03}" for i in range(130)])
        self.assertEqual(sum(r["status"] == "candidate" for r in rows), 112)
        self.assertEqual(sum(r["status"] == "rejected" for r in rows), 18)
        candidates = set()
        for row in rows:
            with self.subTest(sample=row["id"]):
                original = (root / row["original"]).resolve()
                self.assertTrue(
                    original.is_relative_to((CORPUS / "v1/original").resolve())
                )
                self.assertEqual(
                    hashlib.sha256(original.read_bytes()).hexdigest(),
                    row["original_sha256"],
                )
                if row["status"] == "candidate":
                    path = (root / row["candidate"]).resolve()
                    self.assertTrue(path.is_relative_to((root / "recovered").resolve()))
                    self.assertEqual(
                        hashlib.sha256(path.read_bytes()).hexdigest(),
                        row["candidate_sha256"],
                    )
                    candidates.add(path)
                else:
                    self.assertNotIn("candidate", row)
                    self.assertIn("Eatfuscator image extraction failed:", row["reason"])
        self.assertEqual(
            candidates, {p.resolve() for p in (root / "recovered").glob("*.txt")}
        )
        self.assertEqual(
            (root / "recovered/001.source-candidate.txt").read_text(),
            'local v1 = "XYZ0X3Y3a21"\nprint(#v1, v1, v1)\n',
        )

    @unittest.skipUnless(
        os.environ.get("LUAC51"), "set LUAC51 to a trusted Lua 5.1 compiler"
    )
    def test_candidate_syntax_without_execution(self):
        for path in sorted((CORPUS / "v2/recovered").glob("*.txt")):
            with self.subTest(sample=path.name):
                p = subprocess.run(
                    [os.environ["LUAC51"], "-p", "-"],
                    input=path.read_bytes(),
                    capture_output=True,
                    timeout=10,
                )
                self.assertEqual(p.returncode, 0, p.stderr)


if __name__ == "__main__":
    unittest.main()
