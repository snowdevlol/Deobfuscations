#!/usr/bin/env python3
"""Test external, untrusted sample bytes with the static reader; never run Lua.

Populate samples/<version>/<name> from the pinned corpus-manifest, then pass a
built engine executable. Sample contents are deliberately not distributed here.
"""
import argparse
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

MANIFEST = Path(__file__).with_name('corpus-manifest.json')
HEADER = b'-- LURAPH STATIC CANDIDATE: UNVERIFIED, INSPECTION ONLY\ndo error("Luraph candidate is unverified; do not execute") end\n'

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--samples', required=True, type=Path)
    parser.add_argument('--engine', required=True, type=Path)
    parser.add_argument('--report', required=True, type=Path)
    parser.add_argument('--jobs', type=int, default=3, choices=range(1, 5))
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text())
    engine = args.engine.resolve(strict=True)
    root = args.samples.resolve(strict=True)
    env = {'PATH': '/usr/bin:/bin', 'HOME': '/tmp', 'TMPDIR': '/tmp', 'LANG': 'C.UTF-8',
           'DOTNET_CLI_TELEMETRY_OPTOUT': '1', 'DOTNET_GCHeapHardLimit': '0x20000000'}
    if os.environ.get('DOTNET_ROOT'):
        env['DOTNET_ROOT'] = os.environ['DOTNET_ROOT']
    def run(item):
        source = root / item['version'] / item['name']
        result = dict(item)
        if not source.is_file() or source.is_symlink():
            return {**result, 'status':'missing'}
        data = source.read_bytes()
        digest = hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()
        if len(data) != item['size'] or digest != item['git_blob']:
            return {**result, 'status':'hash-mismatch'}
        with tempfile.TemporaryDirectory(prefix='luraph-corpus-') as temp:
            out = Path(temp)/'candidate.txt'
            try:
                with tempfile.TemporaryFile() as errors:
                    process = subprocess.run(['/usr/bin/prlimit', '--fsize=8388608', '--cpu=21', '--', str(engine),
                        'decompile', str(source), '--output', str(out), '--no-cache'], cwd=temp, env=env,
                        stdout=subprocess.DEVNULL, stderr=errors, timeout=20)
                    errors.seek(0)
                    message = errors.read(2048).decode('utf8','replace')
            except subprocess.TimeoutExpired:
                return {**result, 'status':'timeout'}
            if process.returncode == 0:
                if out.is_file() and not out.is_symlink() and 0 < out.stat().st_size <= 8388608 and out.read_bytes().startswith(HEADER):
                    return {**result, 'status':'guarded-candidate-unverified'}
                return {**result, 'status':'invalid-candidate'}
            if 'UNRESOLVED' in message: status = 'unresolved'
            elif 'No LPH VM marker' in message: status = 'no-marker'
            elif 'Deserialization failed' in message: status = 'deserialize-failed'
            else: status = 'failed'
            return {**result, 'status':status, 'exit':process.returncode}
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as executor:
        rows = list(executor.map(run, manifest['samples']))
    report = {'schema':'luraph-corpus-1', 'repository':manifest['repository'], 'commit':manifest['commit'],
              'selection':manifest['selection'], 'samples':rows}
    args.report.write_text(json.dumps(report,indent=2)+'\n')
    counts = {}
    for row in rows: counts[row['status']] = counts.get(row['status'],0)+1
    print(json.dumps(counts,sort_keys=True))
    return 1 if any(row['status'] in ('missing','hash-mismatch','invalid-candidate','timeout') for row in rows) else 0

if __name__ == '__main__':
    raise SystemExit(main())
