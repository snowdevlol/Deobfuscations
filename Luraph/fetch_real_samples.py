#!/usr/bin/env python3
"""Fetch the pinned public v14.7 research files; no sample is executed.

Requires gh and access to github.com. The source repository has no declared
license; obtain permission before redistributing its files.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output_dir', type=Path)
    args = parser.parse_args()
    manifest = json.loads(Path(__file__).with_name('real-large-corpus.json').read_text())
    args.output_dir.mkdir(parents=True, exist_ok=True)
    for sample in manifest['samples']:
        name = sample['file']
        if Path(name).name != name or not name.endswith('.lua'):
            raise ValueError('invalid sample name in manifest')
        output = args.output_dir / name
        if output.exists():
            data = output.read_bytes()
        else:
            response = subprocess.run([
                'gh', 'api', '-H', 'Accept: application/vnd.github.raw+json',
                'repos/terrorlua/obfuscator-samples/git/blobs/' + sample['git_blob_sha1'],
            ], stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60, check=True)
            data = response.stdout
        git_blob = hashlib.sha1(b'blob ' + str(len(data)).encode('ascii') + b'\0' + data).hexdigest()
        if (len(data) != sample['bytes'] or hashlib.sha256(data).hexdigest() != sample['sha256']
                or git_blob != sample['git_blob_sha1']):
            raise ValueError('sample hash or size mismatch: ' + name)
        if not output.exists():
            with output.open('xb') as handle:
                handle.write(data)
        print(name, len(data), sample['sha256'])
    print('Validated', len(manifest['samples']), 'pinned public samples. None was executed.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print('Failed to fetch or verify samples:', error, file=sys.stderr)
        sys.exit(1)
