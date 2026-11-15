"""Input detection for the decompiler pipeline.

Classifies raw script input before any VM analysis runs, so unsupported or
corrupted files are rejected with a clear reason instead of a confusing
decompiler failure deep inside the pipeline. Detection combines structural
evidence (printability, NUL bytes, packed-container signatures) rather than
searching for fixed obfuscator keywords alone. A Lua/Luau source verdict is a
hint only: the rbx.lol loader itself is parsed as Lua, so a source verdict is
never used to reject input.
"""

PRINTABLE_SAMPLE = 8192


def _printable_ratio(text):
    sample = text[:PRINTABLE_SAMPLE]
    if not sample:
        return 1.0
    good = sum(1 for ch in sample if ch in '\n\r\t' or 32 <= ord(ch) < 127 or ord(ch) >= 128)
    return good / len(sample)


def classify_input(src):
    """Classify raw input text.

    Returns a dict with:
      kind       -- one of 'empty', 'binary', 'packed_rbxo_container',
                    'lua_source', 'unknown'
      confidence -- 0..1 trust level in the verdict
      evidence   -- list of human-readable reasons
      fatal      -- True when the pipeline must refuse the input
    """
    if src is None:
        return {'kind': 'unknown', 'confidence': 0.0,
                'evidence': ['no input was provided'], 'fatal': True}
    if isinstance(src, bytes):
        try:
            src = src.decode('latin1')
        except Exception as exc:
            return {'kind': 'binary', 'confidence': 0.9,
                    'evidence': ['input bytes could not be decoded (%s)' % exc],
                    'fatal': True}
    if not src.strip():
        return {'kind': 'empty', 'confidence': 1.0,
                'evidence': ['input is empty or whitespace only'], 'fatal': True}

    evidence = []
    # Packed rbx.lol container: structural signature, not a keyword match.
    # Checked BEFORE the binary test because the packed format can legitimately
    # contain NUL and other non-printable bytes.
    try:
        from vmsem import _looks_like_rbx_packed_bytecode
        if _looks_like_rbx_packed_bytecode(src):
            return {'kind': 'packed_rbxo_container', 'confidence': 0.95,
                    'evidence': ['packed rbx.lol bytecode container signature matched'],
                    'fatal': False}
    except ImportError:
        evidence.append('vmsem unavailable; packed-container check skipped')

    nul = src.count('\x00')
    ratio = _printable_ratio(src)
    if nul > 0 or ratio < 0.9:
        reasons = []
        if nul:
            reasons.append('%d NUL byte(s) found' % nul)
        if ratio < 0.9:
            reasons.append('only %d%% of the leading bytes are printable' % round(ratio * 100))
        return {'kind': 'binary', 'confidence': 0.9 if nul else 0.85,
                'evidence': reasons, 'fatal': True}

    # Lua/Luau source hint (never fatal: VM loaders are themselves Lua source).
    tokens = 0
    for kw in ('local ', 'function', 'then', 'end', 'return', 'nil', 'repeat', 'until', 'elseif'):
        if kw in src:
            tokens += 1
            evidence.append('source keyword %r present' % kw.rstrip())
    if tokens >= 3:
        return {'kind': 'lua_source', 'confidence': min(0.55 + 0.05 * tokens, 0.85),
                'evidence': evidence, 'fatal': False}
    return {'kind': 'unknown', 'confidence': 0.2,
            'evidence': evidence + ['no strong structural evidence for any known format'],
            'fatal': False}
