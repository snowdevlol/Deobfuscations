#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Offline exhaustive u32 seed search. Never execute the submitted artifact.

Potentially hours of CPU time; intentionally not used by the Discord bot.
The results are key-consistency evidence, not authentication or VM proof.
"""
import argparse
import json
import sys
from pathlib import Path

import inspect_eat as outer
from inner_image import InvalidImage, constants
from seed_profile import find_seed_range

CHUNK = 1_000_000


def main(argv=None):
    parser = argparse.ArgumentParser(description='Offline CPU search of a half-open uint32 seed range; full range can take hours.')
    parser.add_argument('input', help='Eatfuscator outer artifact')
    parser.add_argument('--start', type=int, default=0, help='first seed, inclusive')
    parser.add_argument('--end', type=int, default=2**32, help='last seed, exclusive (up to 4294967296)')
    args = parser.parse_args(argv)
    if not 0 <= args.start <= args.end <= 2**32:
        parser.error('expected 0 <= start <= end <= 4294967296')
    try:
        with Path(args.input).open('rb') as f:
            data = f.read(outer.MAX_INPUT + 1)
        loader, info = outer.extract(data)
        vals = constants(loader)
        print('Offline seed search: potentially hours of CPU time; Ctrl-C to stop.', file=sys.stderr, flush=True)
        for start in range(args.start, args.end, CHUNK):
            end = min(start + CHUNK, args.end)
            seed = find_seed_range(vals, start, end)
            if seed is not None:
                print(json.dumps({'seed': seed, 'input_sha256': info['input_sha256'],
                                  'searched_start': args.start, 'searched_end_exclusive': seed + 1,
                                  'warning': 'Matches six embedded parameters; does not authenticate input or prove runtime dispatch or behavior.'}))
                return 0
            print('Searched through %d; resume with --start %d' % (end - 1, end), file=sys.stderr, flush=True)
        print(json.dumps({'seed': None, 'input_sha256': info['input_sha256'],
                          'searched_start': args.start, 'searched_end_exclusive': args.end}))
        return 1
    except (InvalidImage, outer.InvalidEnvelope, OSError) as exc:
        print('Seed search failed: ' + str(exc), file=sys.stderr)
        return 2
    except KeyboardInterrupt:
        print('\nInterrupted; resume from the last reported boundary.', file=sys.stderr)
        return 130


if __name__ == '__main__':
    sys.exit(main())
