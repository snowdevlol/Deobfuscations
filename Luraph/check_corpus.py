"""Verify a locally obtained, pinned public sample set without executing Lua."""
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path
from unpack_147 import Unsupported, unpack


def main(directory):
    manifest = json.loads(Path(__file__).with_name('corpus-manifest.json').read_text())
    counts = Counter()
    for item in manifest['samples']:
        source = (Path(directory) / item['file']).read_bytes()
        if hashlib.sha256(source).hexdigest() != item['input_sha256']:
            raise ValueError('input hash mismatch: ' + item['file'])
        try:
            result, digest, length, mode = unpack(source)
            if source not in result:
                raise ValueError('original wrapper missing: ' + item['file'])
        except Unsupported:
            digest, length, mode = None, None, 'unchanged'
        if (mode, digest, length) != (item['mode'], item['data_sha256'], item['data_bytes']):
            raise ValueError('extraction mismatch: ' + item['file'])
        counts[mode] += 1
    print(dict(counts))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('usage: python3 check_corpus.py <directory of pinned .lua files>')
    main(sys.argv[1])
