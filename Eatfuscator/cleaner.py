#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Eatfuscator output cleaner. This is presentation only, never deobfuscation.

Lexically removes Lua comments without interpreting or executing the input.
Generated pseudocode needs its own metadata-preserving mode. Unsupported or
ambiguous lexical forms fail closed instead of risking a changed program.
"""
import argparse
import os
from pathlib import Path
import re
import sys

MAX_INPUT = 8 * 1024 * 1024
DIAGNOSTIC = re.compile(rb'\b(?:UNLIFTED\w*|UNRESOLVED\w*|AUX_WORD|UNVERIFIED)\b|unknown frontier|unknown opcode|non-executable', re.I)


class CleanError(ValueError):
    pass


def strip_comments(data, *, reject_diagnostics=True):
    """Remove Lua comments from bytes, preserving every non-comment byte.

    Long strings and quoted strings (including escaped newlines and Lua's
    whitespace-eating \\z) are copied verbatim. A removed comment is replaced
    by a space and its original line breaks, so tokens never merge. Backtick
    interpolation is deliberately unsupported. Diagnostic comments are refused
    unless a caller has already converted their content to explicit markers.
    """
    if not isinstance(data, bytes) or len(data) > MAX_INPUT:
        raise CleanError('input exceeds cleaner size limit')
    if b'\x00' in data:
        raise CleanError('NUL byte in text input')
    n, i, start, removed = len(data), 0, 0, 0
    out = []

    def long_opener(pos):
        if pos >= n or data[pos] != 91:
            return None
        j = pos + 1
        while j < n and data[j] == 61:
            j += 1
        return j if j < n and data[j] == 91 else None

    def long_end(pos, opener, label):
        closing = b']' + b'=' * (opener - pos - 1) + b']'
        end = data.find(closing, opener + 1)
        if end < 0:
            raise CleanError('unterminated long ' + label)
        return end + len(closing)

    # Lua treats a leading hashbang as a line directive, not Lua source.
    if data.startswith(b'#!'):
        while i < n and data[i] not in (10, 13):
            i += 1
    while i < n:
        if data.startswith(b'--', i):
            opening = long_opener(i + 2)
            if opening is None:
                end = i + 2
                while end < n and data[end] not in (10, 13):
                    end += 1
            else:
                end = long_end(i + 2, opening, 'comment')
            comment = data[i:end]
            if reject_diagnostics and DIAGNOSTIC.search(comment):
                raise CleanError('diagnostic comment requires generated-pseudocode mode or manual review')
            out.append(data[start:i])
            # Preserve CR/LF byte sequence and a separator between tokens.
            out.append(b' ' + bytes(c for c in comment if c in (10, 13)))
            removed += 1
            i = start = end
        elif data[i] in (34, 39):
            quote = data[i]
            i += 1
            closed = False
            while i < n:
                c = data[i]
                if c == quote:
                    i += 1
                    closed = True
                    break
                if c == 92:
                    i += 1
                    if i >= n:
                        break
                    if data[i] == 122:  # Lua/Luau \\z consumes all whitespace.
                        i += 1
                        while i < n and data[i] in b' \t\r\n\v\f':
                            i += 1
                    elif data[i] == 13 and i + 1 < n and data[i+1] == 10:
                        i += 2
                    else:
                        i += 1
                elif c in (10, 13):
                    raise CleanError('unescaped newline in quoted string')
                else:
                    i += 1
            if not closed:
                raise CleanError('unterminated quoted string')
        elif data[i] == 91:
            opening = long_opener(i)
            i = long_end(i, opening, 'string') if opening is not None else i + 1
        elif data[i] == 96:
            raise CleanError('backtick interpolation is unsupported')
        else:
            i += 1
    out.append(data[start:])
    return b''.join(out), removed


def validate_pseudocode_diagnostics(data):
    """Fail closed on unrecognized diagnostic-only prototype annotations."""
    first = re.search(rb'^-- prototype \d+:', data, re.M)
    if not first:
        raise CleanError('expected prototype metadata')
    for line in data[first.start():].splitlines():
        if line.startswith(b'  -- ') and DIAGNOSTIC.search(line):
            supported = (line == b'  -- unknown frontier: continuation not inferred'
                         or line.startswith(b'  -- possible source-like call (unverified): ')
                         or line.startswith(b'  -- UNRESOLVED successors: ')
                         or re.fullmatch(rb'  -- AUX_WORD\(\d+\): [a-z-]+ [0-9a-f]{8} \(not assumed executable\)', line))
            if not supported:
                raise CleanError('unsupported pseudocode diagnostic comment')


def clean_generated_pseudocode(data):
    """Apply the existing metadata-preserving renderer to our verbose output."""
    if not isinstance(data, bytes) or len(data) > MAX_INPUT:
        raise CleanError('input exceeds cleaner size limit')
    headers = (b'-- UNVERIFIED CANDIDATE PSEUDOCODE, NOT ORIGINAL OR EXECUTABLE LUA.',
               b'-- UNVERIFIED LUA 5.1 PSEUDOCODE; NOT ORIGINAL OR EXECUTABLE LUA.')
    if not data.startswith(headers):
        raise CleanError('expected verbose pseudocode generated by Eatfuscator tools')
    validate_pseudocode_diagnostics(data)
    try:
        text = data.decode('utf-8')
        from pseudo_source import _clean
        result = _clean(text).encode('utf-8')
        # Ensure no comments remain without touching quoted marker-like strings.
        result, _ = strip_comments(result)
        return result
    except (UnicodeError, ValueError) as error:
        raise CleanError('invalid generated pseudocode') from error


def main(argv=None):
    parser = argparse.ArgumentParser(description='Clean Eatfuscator output without executing or verifying it.')
    parser.add_argument('input', help='text output to clean; never a protected loader')
    parser.add_argument('-o', '--output', help='new output path; existing files are never overwritten')
    parser.add_argument('--generated-pseudo', action='store_true', help='preserve diagnostic markers from verbose pseudocode generated by Eatfuscator')
    args = parser.parse_args(argv)
    try:
        with open(args.input, 'rb') as source:
            data = source.read(MAX_INPUT + 1)
        if args.generated_pseudo:
            result = clean_generated_pseudocode(data)
            warning = 'non-executable pseudocode; unknown code and control flow may remain unresolved'
        else:
            result, _ = strip_comments(data)
            warning = 'text-only cleanup; not deobfuscation or proof of equivalence'
        if args.output:
            # Exclusive creation prevents overwrites, including the input itself.
            fd = os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            try:
                with os.fdopen(fd, 'wb') as output:
                    output.write(result)
            except BaseException:
                Path(args.output).unlink(missing_ok=True)
                raise
        else:
            sys.stdout.buffer.write(result)
        print('Warning: ' + warning + '.', file=sys.stderr)
        return 0
    except (OSError, CleanError) as error:
        print(f'Eatfuscator cleaner failed: {error}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
