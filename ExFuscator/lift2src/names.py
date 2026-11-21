import re

def run(proto, report):
    # Keep names deterministic; broad register renaming is intentionally
    # deferred until liveness and scope proofs exist.
    report.setdefault('registers_renamed', 0)
    return proto
