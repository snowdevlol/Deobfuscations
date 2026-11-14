#!/usr/bin/env python3
"""Offline, conservative Lua/Luau local renamer. Input is always treated as data."""
from __future__ import annotations
import argparse
import sys
import time
from pathlib import Path

from renamer.lexer import LexError
from renamer.variable_renamer import rename_source


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Conservatively rename obfuscated Lua/Luau locals without executing input code.",
        epilog="By default writes <input>_renamed.<ext>; use --preserve-names to make no renaming edits.",
    )
    parser.add_argument("input", type=Path, help="Lua/Luau input file (read only)")
    parser.add_argument("-o", "--output", type=Path, help="output file (never overwritten if it is the input file)")
    parser.add_argument("--preserve-names", action="store_true", help="analyze but do not rename identifiers")
    parser.add_argument("--rename-registers", action="store_true", help="rename detected obfuscated local/register names (default behavior)")
    parser.add_argument("--rename-all-eligible", action="store_true", help="also rename generic locals when confidence is high; preserve meaningful function/parameter names")
    parser.add_argument("--cleanup", action="store_true", help="remove only unused local declarations without initializers")
    parser.add_argument("--verbose", action="store_true", help="show each proposed binding and source line")
    parser.add_argument("--version", action="version", version="Renamer 0.1.0 (conservative structural parser)")
    return parser


def main(argv: list[str] | None = None) -> int:
    if argv is None:
        argv = sys.argv[1:]
    if argv and argv[0].lower() == ".rename":
        argv = argv[1:]
    args = build_parser().parse_args(argv)
    source_path = args.input.expanduser()
    if not source_path.exists():
        print(f"error: input file does not exist: {source_path}", file=sys.stderr)
        return 2
    if not source_path.is_file():
        print(f"error: input is not a regular file: {source_path}", file=sys.stderr)
        return 2
    if args.output and args.output.expanduser().resolve() == source_path.resolve():
        print("error: output path equals input path; in-place edits are intentionally disabled", file=sys.stderr)
        return 2
    start = time.perf_counter()
    try:
        source = source_path.read_text(encoding="utf-8")
        result = rename_source(
            source,
            preserve_names=args.preserve_names,
            rename_registers=True,
            rename_all=args.rename_all_eligible,
            cleanup=args.cleanup,
        )
    except (OSError, UnicodeError) as exc:
        print(f"error: cannot read input: {exc}", file=sys.stderr)
        return 2
    except LexError as exc:
        print(f"error: lexical analysis failed: {exc}", file=sys.stderr)
        return 3
    except Exception as exc:
        print(f"error: analysis failed safely: {exc}", file=sys.stderr)
        return 3
    if not result.validated:
        for error in result.validation_errors or result.warnings or ["unknown validation failure"]:
            print(f"error: validation failed: {error}", file=sys.stderr)
        print("No output was written; the original source was preserved.", file=sys.stderr)
        return 3
    output_path = args.output.expanduser() if args.output else source_path.with_name(source_path.stem + "_renamed" + source_path.suffix)
    try:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(result.source, encoding="utf-8", newline="")
    except (OSError, UnicodeError) as exc:
        print(f"error: cannot write output: {exc}", file=sys.stderr)
        return 2
    elapsed = time.perf_counter() - start
    print(f"Analyzed locals/parameters: {len(result.analysis.symbols)}")
    print(f"Renamed bindings: {len({v for v in result.renames.values()})} names / {len(result.renames)} identifier occurrences")
    if result.cleanup_count:
        print(f"Cleaned unused empty declarations: {result.cleanup_count}")
    print(f"Output: {output_path}")
    print(f"Elapsed: {elapsed:.4f}s")
    for warning in result.warnings or []:
        print(f"warning: {warning}", file=sys.stderr)
    if args.verbose:
        for symbol in result.analysis.symbols:
            replacement = result.renames.get(symbol.token.start)
            if replacement:
                print(f"line {symbol.token.line}: {symbol.kind} {symbol.original_name} -> {replacement} ({symbol.inferred_type}, uses={symbol.use_count})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
