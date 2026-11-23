# SPDX-License-Identifier: AGPL-3.0-only
"""Source-like presentation pass; synthetic names, no constant folding."""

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
    # As in the optimizer, preserve uncertain comments and spellings verbatim.
    if len(source.encode("utf8")) > MAX_BYTES or "--" in source:
        return source, "input limit or possible comment"
    try:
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
