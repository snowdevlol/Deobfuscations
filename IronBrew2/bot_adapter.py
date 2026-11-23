#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Bounded-process protocol for the bot. Parses input as data; never runs Lua."""
import json
import sys
from pathlib import Path

import image
from profile_inference import infer_profile
from source_candidate import recover
from readable_candidate import render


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
        report['status'] = 'candidate'
        # Emit only the three bounded artifacts, not the decoded image/prototype.
        print(json.dumps({'raw': raw, 'optimized': optimized, 'report': report}, ensure_ascii=True))
        return 0
    except (OSError, ValueError, RecursionError) as exc:
        print('Unsupported or invalid IronBrew candidate: ' + str(exc)[:500], file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
