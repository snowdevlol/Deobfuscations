"""Automatic file discovery, batch processing and content-based result cache."""
from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import json
import os
import re
import sys
import tempfile
import time
from pathlib import Path
from collections import Counter

from luaparser.ast import SyntaxException
from lupa.lua54 import LuaError
from lupa.lua52 import LuaError as Lua52Error

ROOT = Path(__file__).resolve().parent
_ENTRY = re.compile(r'\breturn\s*\(\s*\{')


def discover(paths):
    """Explicit files are always attempted; folders include nested Lua/text files."""
    found = {}
    for path in paths:
        if path.is_dir():
            for candidate in sorted(path.rglob('*')):
                if (not candidate.is_file() or candidate.suffix.lower() not in ('.lua', '.txt')
                        or candidate.name.lower().endswith(('.deobfuscated.lua', '.registers.lua'))):
                    continue
                text = candidate.read_text(encoding='utf-8-sig', errors='replace')
                if _ENTRY.search(text):
                    found.setdefault(candidate.resolve(), candidate)
        elif path.is_file():
            found.setdefault(path.resolve(), path)
        else:
            raise OSError(f'Input does not exist: {path}')
    return list(found.values())


def engine_digest():
    digest = hashlib.sha256()
    for name in ('deobf.py', 'lifter.py', 'readable.py', 'readable_cleanup.py',
                 'lua_parse.py', 'runner.py', 'flow.py', 'scope_limit.py', 'sandbox.lua', 'requirements.txt'):
        digest.update(name.encode())
        digest.update((ROOT / name).read_bytes())
    digest.update(str(sys.version_info[:3]).encode())
    for dependency in ('lupa', 'luaparser', 'antlr4-python3-runtime'):
        digest.update(importlib.metadata.version(dependency).encode())
    return digest.hexdigest()


def atomic_write(path, text):
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent,
                                         prefix='.' + path.name + '.', suffix='.tmp',
                                         delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(text)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


class Cache:
    def __init__(self, directory, engine):
        self.directory, self.engine = directory, engine

    def key(self, data, register_ir):
        digest = hashlib.sha256(self.engine.encode())
        digest.update(b'ir' if register_ir else b'source')
        digest.update(data)
        return digest.hexdigest()

    def read(self, key):
        try:
            entry = json.loads((self.directory / (key + '.json')).read_text(encoding='utf-8'))
            result, report = entry['result'], entry['report']
            if (entry['key'] == key and isinstance(result, str) and isinstance(report, dict)
                    and report.get('syntax_checked') is True
                    and entry['result_sha256'] == hashlib.sha256(result.encode()).hexdigest()):
                return result, report
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            pass
        return None

    def write(self, key, result, report):
        try:
            self.directory.mkdir(exist_ok=True, parents=True)
            entry = {'key': key, 'result': result, 'report': report,
                     'result_sha256': hashlib.sha256(result.encode()).hexdigest()}
            atomic_write(self.directory / (key + '.json'), json.dumps(entry, ensure_ascii=True))
        except OSError:
            # A read-only cache must never prevent an otherwise valid output.
            pass


def deobfuscate(text, timeout, register_ir):
    from deobf import Analyzer, Unsupported
    from lifter import lift

    analyzer = Analyzer(text, timeout=timeout)
    analyzer.capture()
    intermediate, report = lift(analyzer)
    if register_ir:
        result = intermediate
        report['output_kind'] = 'register_ir'
    else:
        from readable import reconstruct
        result, readable_report = reconstruct(analyzer, intermediate)
        report.update(readable_report)
    valid, error = analyzer.lua.eval(
        b'function(s)local f,e=load(s,"@deobfuscated","t",{});return f~=nil,e end')(result.encode())
    if not valid:
        raise Unsupported('Generated Lua failed syntax validation: ' + str(error))
    report['syntax_checked'] = True
    report['output_lines'] = len(result.splitlines())
    return result, report


def process(path, output, cache, timeout=45, register_ir=False, force=False):
    started = time.monotonic()
    data = path.read_bytes()
    key = cache.key(data, register_ir)
    cached = None if force else cache.read(key)
    if cached is None:
        result, report = deobfuscate(data.decode('utf-8-sig'), timeout, register_ir)
        report['analysis_seconds'] = round(time.monotonic() - started, 3)
        cache.write(key, result, report)
    else:
        result, report = cached
    report = dict(report, cache_hit=cached is not None,
                  input_sha256=hashlib.sha256(data).hexdigest(), engine_sha256=cache.engine)
    atomic_write(output, result)
    report['elapsed_seconds'] = round(time.monotonic() - started, 3)
    atomic_write(output.with_suffix('.report.json'), json.dumps(report, indent=2))
    return report


def main(argv=None):
    from deobf import Unsupported

    parser = argparse.ArgumentParser(description='Automatic Lua VM deobfuscator: files or folders, no per-sample settings.')
    parser.add_argument('inputs', type=Path, nargs='*', help='Files or folders; defaults to this folder and its subfolders.')
    parser.add_argument('-o', '--output', type=Path, help='Output path for a single input.')
    parser.add_argument('--timeout', type=float, default=45)
    parser.add_argument('--register-ir', action='store_true', help='Write the intermediate register representation for debugging.')
    parser.add_argument('--force', action='store_true', help='Reanalyse even when an unchanged result is cached.')
    args = parser.parse_args(argv)
    if args.timeout <= 0:
        parser.error('--timeout must be greater than zero.')
    try:
        inputs = discover(args.inputs or [Path.cwd()])
    except OSError as exc:
        parser.error(str(exc))
    if not inputs:
        parser.error('No table-based VM inputs found (.lua or .txt).')
    if args.output and len(inputs) != 1:
        parser.error('--output requires exactly one input file.')
    suffix='.registers.lua' if args.register_ir else '.deobfuscated.lua'
    outputs = [args.output or p.with_suffix(suffix) for p in inputs]
    counts=Counter(p.resolve() for p in outputs)
    outputs=[source.with_name(source.name+suffix) if counts[target.resolve()]>1 else target
             for source,target in zip(inputs,outputs)]
    input_paths = {p.resolve() for p in inputs}
    destinations = [p.resolve() for p in outputs]
    if any(p in input_paths for p in destinations) or any(p.with_suffix('.report.json').resolve() in input_paths for p in outputs):
        parser.error('An output would overwrite an input file.')
    if len(set(destinations)) != len(destinations):
        parser.error('Multiple inputs share an output path; process them separately using --output.')
    cache = Cache(ROOT / '.deobf-cache', engine_digest())
    started, failed, hits = time.monotonic(), 0, 0
    for index, (path, output) in enumerate(zip(inputs, outputs), 1):
        print(f'[{index}/{len(inputs)}] {path}', flush=True)
        try:
            report = process(path, output, cache, args.timeout, args.register_ir, args.force)
            hits += report['cache_hit']
            print(f'  {output} | {report["elapsed_seconds"]:.3f}s' + (' (cache)' if report['cache_hit'] else ''), flush=True)
        except (Unsupported, LuaError, Lua52Error, SyntaxException, ValueError, OSError, MemoryError, RecursionError,
                StopIteration, KeyError, TypeError, AttributeError, IndexError) as exc:
            failed += 1
            print(f'  Failed: {exc or type(exc).__name__}', file=sys.stderr, flush=True)
    print(f'{len(inputs)-failed}/{len(inputs)} completed, {hits} cached, {time.monotonic()-started:.3f}s total.', flush=True)
    return 1 if failed else 0
