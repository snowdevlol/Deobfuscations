"""Apply identifier-only edits; all untouched bytes remain exactly as supplied."""
from __future__ import annotations
from .model import Analysis


def apply_renames(analysis: Analysis, renames: dict[int, str]) -> str:
    by_start = {token.start: token for token in analysis.tokens}
    edits: list[tuple[int, int, str]] = []
    for start, replacement in renames.items():
        token = by_start.get(start)
        if token is None or token.kind != "IDENT":
            raise ValueError(f"rename target at offset {start} is not an identifier token")
        edits.append((token.start, token.end, replacement))
    edits.sort(key=lambda edit: edit[0], reverse=True)
    result = analysis.source
    previous_start = len(result) + 1
    for start, end, replacement in edits:
        if end > previous_start:
            raise ValueError("overlapping source edits refused")
        result = result[:start] + replacement + result[end:]
        previous_start = start
    return result
