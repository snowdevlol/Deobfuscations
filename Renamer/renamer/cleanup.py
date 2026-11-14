"""Only remove side-effect-free, uninitialized, wholly unused local declarations."""
from collections import defaultdict
from .model import Analysis


def cleanup_unused_empty_locals(analysis: Analysis) -> tuple[str, int, list[str]]:
    groups = defaultdict(list)
    for symbol in analysis.symbols:
        if symbol.kind == "local":
            groups[(symbol.statement_start, symbol.statement_end)].append(symbol)
    edits = []
    warnings = []
    for (start, end), symbols in groups.items():
        if end <= start:
            continue
        if all(not s.has_initializer and s.use_count == 0 for s in symbols):
            edits.append((start, end))
    result = analysis.source
    for start, end in sorted(edits, reverse=True):
        result = result[:start] + result[end:]
    if edits:
        warnings.append("cleanup removed only unused local declarations without initializers; runtime reflection is outside static analysis")
    return result, len(edits), warnings
