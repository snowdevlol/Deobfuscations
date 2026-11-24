#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded-process protocol for the bot. Parses input as data; never runs Lua."""
import sys
from pathlib import Path

import image
from profile_inference import infer_profile
from source_candidate import recover
from readable_candidate import render, render_bot_clean, strip_bot_candidate_header


def main():
    if len(sys.argv) != 2:
        return 2
    try:
        with Path(sys.argv[1]).open('rb') as stream:
            source = stream.read(image.MAX_SOURCE + 1)
        if len(source) > image.MAX_SOURCE:
            raise image.InvalidImage('input exceeds limit')
        blob = image.extract_candidate(source)
        profile = infer_profile(source)
        chunk = image.decode_image(blob, profile)
        raw = recover(source, profile, chunk)
        optimized, report = render(raw, 'optimized')
        if report['presentation_fallback'] is None:
            optimized = render_bot_clean(optimized, report['inferred_variables'])
        else:
            optimized = strip_bot_candidate_header(optimized)
        # Return one source file only, without diagnostic sidecars.
        sys.stdout.buffer.write(optimized.encode('utf-8'))
        return 0
    except (OSError, ValueError, RecursionError) as exc:
        print('Unsupported or invalid IronBrew candidate: ' + str(exc)[:500], file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
