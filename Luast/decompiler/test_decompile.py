import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "deobfuscator"))
sys.path.insert(0, str(ROOT / "decompiler"))

from luastdeob.parser import parse
from luastdeob.pipeline import deobfuscate
from decompile import clean_source


def test_clean_recovered_level1_source():
    fixture = ROOT / "deobfuscator" / "tests" / "fixtures" / "level1_real_v113.lua"
    recovered, report = deobfuscate(
        fixture.read_text(encoding="utf-8"),
        emit_static_data=False,
        source_only=True,
    )
    assert report.static_recovery == "v1.1.3-level1-dispatch-unrolled"
    cleaned, stats = clean_source(recovered)
    parse(cleaned)
    assert not re.search(r"\b[A-Za-z_]\w*\[\d+\]", cleaned)
    assert stats["do_blocks_removed"] > 0
    assert stats["state_loops_removed"] >= 1
    assert "GetPlayers" in cleaned
    assert "GenerateReport" in cleaned


if __name__ == "__main__":
    test_clean_recovered_level1_source()
    print("Luast standalone decompiler: OK")
