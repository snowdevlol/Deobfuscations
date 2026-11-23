#!/usr/bin/env python3
"""Run selected cross-engine regressions; never execute submitted Lua.

--lua opts into executing only fixed, synthetic test programs produced by the
selected test methods. Optional Luraph fixtures are read statically, hash
checked by their tests, and are not executed.
"""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]


def counts(output, kind):
    if kind == 'python':
        found = re.search(r'Ran (\d+) tests? in ', output)
        skipped = re.search(r'\bskipped=(\d+)', output)
        return (int(found.group(1)) if found else None, int(skipped.group(1)) if skipped else 0)
    found = re.search(r'^# tests (\d+)\s*$', output, re.M)
    skipped = re.search(r'^# skipped (\d+)\s*$', output, re.M)
    return (int(found.group(1)) if found else None, int(skipped.group(1)) if skipped else 0)


def run_case(name, args, env, kind, timeout=90):
    start = time.monotonic()
    try:
        result = subprocess.run(args, cwd=ROOT, env=env, capture_output=True, text=True,
                                encoding='utf8', errors='replace', timeout=timeout)
        output = result.stdout + '\n' + result.stderr
        total, skipped = counts(output, kind)
        ok = result.returncode == 0 and total is not None and total > skipped
        item = {'case':name, 'status':'passed' if ok else 'failed', 'tests':total,
                'skipped':skipped, 'duration_ms':round((time.monotonic()-start)*1000)}
        if not ok:
            item['diagnostic'] = output[-6000:]
        return item
    except (OSError, subprocess.TimeoutExpired) as error:
        return {'case':name, 'status':'failed', 'tests':None, 'skipped':0,
                'duration_ms':round((time.monotonic()-start)*1000), 'diagnostic':str(error)}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--lua', help='trusted Lua 5.1-compatible executable for fixed synthetic tests only')
    parser.add_argument('--luraph-samples', help='directory of pinned v1.lua, v2.lua, v3.lua, v4.lua, v5.1.lua (read, never executed)')
    args = parser.parse_args(argv)
    # Avoid enabling optional runtime/corpus tests through the caller's ambient
    # environment. Only explicit flags can enable the selected extra cases.
    env = {key:os.environ[key] for key in ('PATH','HOME','TMPDIR','TEMP','SYSTEMROOT','NODE_PATH','PYTHONPATH') if key in os.environ}
    env['PYTHONDONTWRITEBYTECODE'] = '1'
    python_path = os.pathsep.join([str(ROOT/'ExFuscator'), str(ROOT/'Hercules/tests'), str(ROOT/'Hercules/deobfuscator'), env.get('PYTHONPATH','')])
    env['PYTHONPATH'] = python_path
    if args.lua:
        lua = str(Path(args.lua).resolve())
        env['HERCULES_TEST_LUA51'] = lua
        env['EXF_TRUSTED_LUA'] = lua
    if args.luraph_samples:
        sample_dir = Path(args.luraph_samples).resolve()
        env['LURAPH_V1_SAMPLE'] = str(sample_dir/'v1.lua')
        env['LURAPH_LEGACY_SAMPLES'] = str(sample_dir)
        if (sample_dir/'v6.3.lua').is_file():
            env['LURAPH_V63_SAMPLE'] = str(sample_dir/'v6.3.lua')
    py = [sys.executable, '-m', 'unittest']
    cases = [
        ('exfuscator decoded source and control flow', py + ['test_source_reconstruction'], 'python'),
        ('hercules closure/capture and control flow', py + [
            'test_reconstruction.FlowTests.test_self_capturing_closure_candidate_and_other_unknown_capture',
            'test_reconstruction.FlowTests.test_self_captures_share_updates_until_close',
            'test_reconstruction.FlowTests.test_closures_share_mutable_cells_and_close_splits_register_reuse',
            'test_reconstruction.FlowTests.test_nested_closure_inherits_upvalue_cell_from_parent',
            'test_reconstruction.FlowTests.test_closures_in_numeric_loop_close_each_iteration',
            'test_reconstruction.FlowTests.test_nested_loops_branch_and_join_match_reference',
            'test_reconstruction.FlowTests.test_loadnil_uses_inclusive_destination_range',
            'test_readable_cleanup.CleanupTests.test_literal_table_fold_is_liveness_checked'], 'python'),
        ('luraph constant profiles and wrapper diagnostics', ['node', '--test',
            'DiscordBot/test/luraph-constant-dumper.test.js',
            'DiscordBot/test/luraph-legacy-dumper.test.js', 'Luraph/tests/wrapper-diff.test.js'], 'node'),
    ]
    results = [run_case(name, command, env, kind) for name, command, kind in cases]
    report = {'schema':'deobfuscator-regression-1', 'scope':'selected static and decoded-model tests; not proof of full deobfuscation or equivalence',
              'trusted_synthetic_runtime_enabled':bool(args.lua), 'luraph_pinned_samples_enabled':bool(args.luraph_samples),
              'cases':results, 'status':'passed' if all(r['status'] == 'passed' for r in results) else 'failed'}
    print(json.dumps(report, indent=2))
    return 0 if report['status'] == 'passed' else 1

if __name__ == '__main__':
    raise SystemExit(main())
