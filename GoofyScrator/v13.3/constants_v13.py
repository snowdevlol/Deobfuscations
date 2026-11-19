#!/usr/bin/env python3
"""Sample-schema candidate constants, not recovered source or verified values.

Only bounded static data transforms are used. No input Lua or output is run.
The candidate relationships and standard-library assumptions are unproved.
"""
import argparse
import contextlib
import io
import json
import os
from pathlib import Path
import sys

from candidate_listing import extract_candidate_data
from inspect_v13 import MAX_DECODED, MAX_INPUT, Unsupported, inspect, resource_limits

HEADER = ('GOOFY V13.3 - PARTIAL UNVERIFIED CANDIDATE CONSTANTS\n'
          'Not recovered source, not an executable program.\n'
          'Sample-specific hypotheses; values and types may differ from runtime.\n'
          'Numbers and booleans are raw bytes, not evaluated values.\n'
          'Lazy and unknown values are not inferred. Slot IDs are VM indices.\n\n')


def format_records(records):
    if not isinstance(records, dict) or len(records) > 100_000:
        raise Unsupported('invalid candidate records')
    lines, size = [HEADER], len(HEADER)
    for slot, item in sorted(records.items()):
        if (type(slot) is not int or not 1 <= slot <= 100_000
                or not isinstance(item, tuple) or len(item) != 3):
            raise Unsupported('invalid candidate record')
        kind, tag, data = item
        if kind not in ('string', 'number', 'boolean', 'unknown-tag', 'unresolved-lazy') or not isinstance(data, bytes):
            raise Unsupported('invalid candidate value')
        if kind == 'unresolved-lazy':
            if tag is not None or data:
                raise Unsupported('invalid unresolved candidate')
            line = f'L{slot}: unresolved lazy value\n'
        else:
            if type(tag) is not int or not 0 <= tag <= 255:
                raise Unsupported('invalid candidate tag')
            try:
                value = 'text=' + json.dumps(data.decode('utf-8'), ensure_ascii=True)
            except UnicodeDecodeError:
                value = 'bytes_hex=' + data.hex()
            label = {'string': 'candidate string', 'number': 'raw numeric text',
                     'boolean': 'raw boolean bytes', 'unknown-tag': 'unknown type'}[kind]
            line = f'L{slot}: {label} tag={tag} {value}\n'
        size += len(line)
        if size > MAX_DECODED:
            raise Unsupported('candidate output limit exceeded')
        lines.append(line)
    return ''.join(lines)


def constants_for_candidate(text):
    _, _, records = extract_candidate_data(text)
    return format_records(records)


def legacy_v11_shape(text):
    """Check only the legacy entry shape before permitting the v11 fallback.

    This is a structural preflight, not a safety proof or a Lua evaluation.
    The legacy sandbox and analyzer still perform their own validation.
    """
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from lua_parse import parse
    from luaparser import astnodes as N
    try:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            tree = parse(text)
        statements = tree.body.body
        if len(statements) != 1 or not isinstance(statements[0], N.Return):
            return False
        values = statements[0].values
        return (len(values) == 1 and isinstance(values[0], N.Invoke)
                and isinstance(values[0].source, N.Table))
    except Unsupported:
        raise
    except Exception:
        return False


def main(argv=None):
    parser = argparse.ArgumentParser(description='Static unverified constants; not deobfuscated source.')
    parser.add_argument('input', type=Path)
    parser.add_argument('-o', '--output', type=Path, required=True)
    parser.add_argument('--accept-unverified-candidates', action='store_true', required=True)
    parser.add_argument('--bot-probe', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args(argv)
    try:
        resource_limits()
        with args.input.open('rb') as source:
            raw = source.read(MAX_INPUT + 1)
        if not raw or len(raw) > MAX_INPUT:
            raise Unsupported('input size limit exceeded')
        try:
            text = raw.decode('ascii')
        except UnicodeDecodeError:
            if args.bot_probe:
                try:
                    legacy_text = raw.decode('utf-8')
                except UnicodeDecodeError:
                    raise Unsupported('unsupported input encoding') from None
                if legacy_v11_shape(legacy_text):
                    print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                    return 2
            raise Unsupported('non-ASCII input is unsupported') from None
        if args.bot_probe:
            try:
                inspect(text)
            except Unsupported as exc:
                if str(exc) == 'inspection time limit exceeded':
                    raise
                if legacy_v11_shape(text):
                    print('GOOFY_V13_UNRECOGNIZED', file=sys.stderr)
                    return 2
                raise Unsupported('neither supported v13 nor a legacy entry shape') from None
        output = constants_for_candidate(text)
        fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(fd, 'w', encoding='ascii', newline='\n') as f:
                f.write(output)
        except BaseException:
            try:
                args.output.unlink()
            except OSError:
                pass
            raise
        print('Wrote partial, unverified candidate constants; not recovered source.')
        return 0
    except Exception:
        # Never reveal submitted data, filenames or parser diagnostics in logs.
        print('Candidate constant extraction failed or is unsupported.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
