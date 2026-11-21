import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

EXFUSCATOR = Path(__file__).resolve().parents[1]
REPO = EXFUSCATOR.parent
sys.path.insert(0, str(EXFUSCATOR))
from cleanup import cleanup  # noqa: E402

RAW_LIFT = EXFUSCATOR / 'tests' / 'fixtures' / 'raw_lift.lua'
EXPECTED = EXFUSCATOR / 'tests' / 'fixtures' / 'expected_output.txt'


def build_source():
    source, report = cleanup(RAW_LIFT.read_text(encoding='utf8'))
    return source, report


def run_lua(source):
    with tempfile.TemporaryDirectory(prefix='exf-upvalue-test-') as temp:
        script = Path(temp) / 'output.lua'
        script.write_text(source, encoding='utf8')
        return subprocess.run(
            ['lua5.4', str(script)], capture_output=True, text=True, timeout=10,
            check=False,
        )


class SharedUpvalueCellTests(unittest.TestCase):
    def test_generated_counter_shares_total_and_stats_cells(self):
        source, _ = build_source()
        result = run_lua(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        expected_lines = EXPECTED.read_text(encoding='utf8').splitlines()
        actual_lines = result.stdout.splitlines()
        self.assertEqual(actual_lines, expected_lines)
        self.assertIn('acc=42,51 hits=1 misses=1', actual_lines)

    def test_fmt_keeps_child_arg2_and_appends_to_its_captured_log(self):
        source, _ = build_source()
        # Replace only the pipeline's final entry invocation in this isolated
        # test copy.  This exercises prototype_2 directly without editing either
        # fixture or the production pipeline output.
        marker = 'prototype_0(...)\n'
        self.assertEqual(source.count(marker), 1)
        harness = '''local fmt_log = {}
local formatted = prototype_2({{fmt_log}}, "seed", 3)
assert(formatted == "seed-***", "fmt result: " .. tostring(formatted))
assert(fmt_log[1] == #formatted, "fmt did not append its result length")
print("fmt=" .. formatted .. " log=" .. fmt_log[1])
'''
        source = source.replace(marker, harness, 1)
        result = run_lua(source)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('fmt=seed-*** log=8', result.stdout.splitlines())


if __name__ == '__main__':
    unittest.main()
