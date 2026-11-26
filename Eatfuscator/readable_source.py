# SPDX-License-Identifier: AGPL-3.0-only
"""Source-like presentation pass; synthetic names, no constant folding."""

from cleaner import strip_comments
from semantic_reconstruction import (
    A,
    CanonicalLexer,
    MAX_BYTES,
    parse,
    print_block,
    rename,
    validate,
)


def readable(source):
    # Refuse comments rather than dropping them, while allowing their marker
    # inside string literals. The cleaner is lexical and never executes input.
    data = source.encode("utf8")
    if len(data) > MAX_BYTES:
        return source, "input limit or possible comment"
    try:
        _, comments = strip_comments(data)
        if comments:
            return source, "input limit or possible comment"
        CanonicalLexer(source).tokenize()
        block = parse(source, strict=True)
        reserved = validate(block, allow_tables=True)
        statements = list(block.stmts)
        if (
            statements
            and isinstance(statements[-1], A.Return)
            and not statements[-1].values
        ):
            statements.pop()
        return print_block(A.Block(rename(statements, reserved, prefix="v"))), None
    except Exception as error:
        return source, type(error).__name__
