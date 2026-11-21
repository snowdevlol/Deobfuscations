"""Static semantic observations only; no Lua program is executed."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from cleanup import _checked_parse
from semantic import analyze
from structure import structure

ROOT = Path(__file__).resolve().parent
FIXTURES = ROOT / 'tests' / 'fixtures'


def observe(source):
    return analyze(source, _checked_parse(source))


class SemanticTests(unittest.TestCase):
    def test_user_shaped_source_callback_calls_and_mutable_capture(self):
        source = '''
local function join(...) return table.concat({...}, '') end
local function stamp(word, k) return string.format('%s', word) end
local function uniq(t) return t end
local function makeAcc(seed)
  local total = seed
  return function(delta)
    total = total + delta
    return total
  end
end
local function matMul(a, b) return a, b end
local function matShow(m) return table.concat(m, ',') end
local function rankItems(items)
  table.sort(items, function(x, y) return x.id < y.id end)
  return items
end
local function scrub(s) return s:gsub('x', '_') end
'''
        report = observe(source)
        self.assertEqual(report['analysis'], 'static_only')
        self.assertFalse(report['source_modified'])
        self.assertTrue(any(c['caller'] == 'rankItems' and c['callee'] == 'table.sort'
                            and c['confidence'] == 'MEDIUM' for c in report['callbacks']))
        self.assertTrue(any(p['proposed'] == 'compare_items' and p['kind'] == 'function'
                            and p['confidence'] == 'MEDIUM' and 'not an original name' in p['reason']
                            for p in report['proposals']))
        self.assertTrue(any(c['parent'] == 'makeAcc' and c['name'] == 'total'
                            and c['written_in_child'] and c['confidence'] == 'HIGH'
                            for c in report['captures']))
        self.assertTrue(any(p['function'] == 'makeAcc' and p['pattern'] == 'possible_accumulator_closure'
                            and p['confidence'] == 'LOW' for p in report['patterns']))
        self.assertTrue(any(f['name'] == 'rankItems' and f['parameters'] == ['items'] for f in report['functions']))
        self.assertTrue(any(c['callee'] == 'table.concat' and c['kind'] == 'direct_syntax' for c in report['calls']))
        self.assertTrue(any(c['callee'] == 'string.format' for c in report['calls']))
        self.assertTrue(any(c['callee'] == ':gsub' and c['confidence'] == 'LOW' for c in report['calls']))
        self.assertFalse(any(p.get('applied', False) for p in report['proposals']))

    def test_user_supplied_complete_source_is_analyzed_statically(self):
        path = FIXTURES / 'semantic_source.lua'
        before = path.read_bytes()
        report = observe(before.decode('utf8'))
        self.assertEqual(path.read_bytes(), before)
        names = {f['name'] for f in report['functions']}
        self.assertTrue({'join', 'stamp', 'uniq', 'makeAcc', 'matMul', 'matShow', 'rankItems', 'scrub'} <= names)
        self.assertTrue(any(c['caller'] == 'rankItems' and c['callee'] == 'table.sort'
                            and c['confidence'] == 'MEDIUM' for c in report['callbacks']))
        self.assertTrue(any(c['parent'] == 'makeAcc' and c['name'] == 'total' and c['written_in_child']
                            for c in report['captures']))
        for callee in ('string.format', 'string.rep', 'table.insert', 'table.concat', 'table.sort'):
            self.assertTrue(any(c['callee'] == callee for c in report['calls']), callee)
        self.assertTrue(any(p['function'] == 'scrub' and p['pattern'] == 'possible_string_processing'
                            for p in report['patterns']))
        self.assertTrue(any(p['function'] == 'makeAcc' and p['pattern'] == 'possible_accumulator_closure'
                            for p in report['patterns']))

    def test_golden_is_only_parsed_statically(self):
        text = (FIXTURES / 'golden.lua').read_text(encoding='utf8')
        report = observe(text)
        self.assertTrue(any(c['caller'] == 'rank' and c['callee'] == 'table.sort' for c in report['callbacks']))
        self.assertTrue(any(c['parent'] == 'makeCounter' and c['name'] == 'total' and c['written_in_child']
                            for c in report['captures']))

    def test_vm_wrapper_relationship_is_explicitly_unverified(self):
        text = '''
local prototype_8, prototype_9
prototype_8 = function(arg1)
  local r6, r7, r8
  r8 = function(...) return prototype_9(...) end
  r6 = table.sort
  goto pc_1
  ::pc_1::
  r6(r7, r8)
end
prototype_9 = function(a, b) return a < b end
'''
        report = observe(text)
        match = [x for x in report['callbacks'] if x['callback'] == 'prototype_9']
        self.assertTrue(match)
        self.assertTrue(all(x['confidence'] == 'LOW' for x in match))
        self.assertIn('unverified', ' '.join(match[0]['evidence']))
        self.assertTrue(any(p['original'] == 'prototype_9' and p['proposed'] == 'compare_items'
                            and p['confidence'] == 'LOW' and not p.get('applied', False)
                            for p in report['proposals']))

    def test_standard_name_syntax_and_shadowing_do_not_assert_runtime_identity(self):
        text = '''
local function f(x)
  local a, b, c
  a = table
  b = string
  c = math
  type(x)
  tonumber(x)
  tostring(x)
  pairs(x)
  ipairs(x)
  select(1, x)
  pcall(x)
  assert(x)
  error(x)
  print(x)
end
'''
        report = observe(text)
        called = {x['callee'] for x in report['calls'] if x['kind'] == 'direct_syntax'}
        self.assertTrue({'type', 'tonumber', 'tostring', 'pairs', 'ipairs', 'select',
                         'pcall', 'assert', 'error', 'print'} <= called)
        looked_up = {x['callee'] for x in report['calls'] if x['kind'] == 'lookup_syntax'}
        self.assertTrue({'table', 'string', 'math'} <= looked_up)
        self.assertTrue(all('unverified' in ' '.join(x['evidence']) or 'not proof' in ' '.join(x['evidence'])
                            for x in report['calls']))
        shadowed = observe('local print = callback\nprint(1)')
        self.assertTrue(any(c['callee'] == 'print' and c['confidence'] == 'LOW' for c in shadowed['calls']))
        rebound = observe('print = callback\nprint(1)')
        self.assertTrue(any(c['callee'] == 'print' and c['confidence'] == 'LOW' for c in rebound['calls']))

    def test_shadowed_library_and_named_callback_are_not_claimed_certain(self):
        text = '''
local table = {sort = function() end}
local function callback(a, b) return a < b end
local function run(items)
  table.sort(items, callback)
  table.sort(items, function(a, b) return a < b end)
end
'''
        report = observe(text)
        self.assertTrue(report['callbacks'])
        self.assertTrue(all(x['confidence'] == 'LOW' for x in report['callbacks']))
        self.assertTrue(all(x['confidence'] == 'LOW' for x in report['proposals']))
        self.assertTrue(any('binding' in ' '.join(x['evidence']) for x in report['callbacks']))

    def test_library_mutations_lower_callback_confidence(self):
        for mutation in ("table['sort'] = other", 'function table.sort() end', 'function table:sort() end'):
            with self.subTest(mutation=mutation):
                text = mutation + '\ntable.sort(items, function(a, b) return a < b end)'
                report = observe(text)
                self.assertTrue(report['callbacks'])
                self.assertTrue(all(c['confidence'] == 'LOW' for c in report['callbacks']))

    def test_mutated_environment_and_indexed_capture_are_reported_conservatively(self):
        text = '''
local _ENV = custom
local function outer(seed)
  local cell = {seed}
  return function(delta)
    cell[1] = cell[1] + delta
    return cell[1]
  end
end
local function run(items)
  table.sort(items, function(a, b) return a < b end)
end
'''
        report = observe(text)
        self.assertTrue(any(c['confidence'] == 'LOW' for c in report['callbacks']))
        cell = next(c for c in report['captures'] if c['name'] == 'cell')
        self.assertFalse(cell['written_in_child'])
        self.assertTrue(cell['indexed_write_syntax'])

    def test_method_scope_and_implicit_self_are_not_attributed_to_chunk(self):
        text = '''
function Thing:run(delta)
  local total = delta
  return function(x)
    total = total + x
    return self, total
  end
end
'''
        report = observe(text)
        method = next(f for f in report['functions'] if f['name'] == 'Thing:run')
        self.assertEqual(method['parameters'], ['self', 'delta'])
        self.assertTrue(any(c['parent'] == 'Thing:run' and c['name'] == 'self' for c in report['captures']))
        self.assertTrue(any(c['parent'] == 'Thing:run' and c['name'] == 'total' and c['written_in_child']
                            for c in report['captures']))

    def test_report_records_are_bounded(self):
        report = observe('local function f()\n' + '\n'.join('print(1)' for _ in range(600)) + '\nend')
        self.assertLessEqual(len(report['calls']), 512)
        self.assertIn('record limit reached', report['warnings'])

    def test_indirect_candidate_search_is_bounded(self):
        text = '''local prototype_9
local function f()
  local r1, r2, r3
  r1 = table.sort
  r2 = function(...) return prototype_9(...) end
  r1(r3, r2)
  r1(r3, r2)
  r1(r3, r2)
end'''
        with patch('semantic.MAX_CANDIDATE_CHECKS', 2):
            report = observe(text)
        self.assertIn('callback candidate search limit reached', report['warnings'])
        self.assertTrue(all(c['confidence'] == 'LOW' for c in report['callbacks']))

    def test_local_shadowing_and_nondirect_child_do_not_fabricate_captures(self):
        cases = [
            'local function f() local total=1 return function() local total=2 return total end end',
            'local function f() local total=1 local function total() end return function() return total end end',
            'local function f() local total=1 return {function() return total end} end',
            'local function f() local total=1 return function(x) return x.total end end',
        ]
        for text in cases:
            with self.subTest(text=text):
                self.assertFalse(any(c['name'] == 'total' for c in observe(text)['captures']))

    def test_syntactic_reads_writes_and_unknown_multi_result(self):
        text = '''local function f(arg1)
  local r1, r2, r3
  r1 = arg1
  r2, r3 = unknown()
  return r1, r2
end'''
        report = observe(text)
        entries = {x['name']: x for x in report['variables'] if x['function'] == 'f'}
        self.assertEqual(entries['r1']['writes'], 1)
        self.assertEqual(entries['r1']['reads_approx'], 1)
        self.assertEqual(entries['r2']['writes'], 1)
        self.assertEqual(entries['r3']['writes'], 1)
        self.assertEqual(entries['r2']['value_forms'], ['multi_assignment_or_arity_unknown'])

    def test_cli_semantic_report_is_json_and_does_not_change_output(self):
        text = (FIXTURES / 'raw_lift_rev12.lua').read_text(encoding='utf8')
        with tempfile.TemporaryDirectory() as tmp:
            normal, reported = Path(tmp) / 'normal.readable.lua', Path(tmp) / 'reported.readable.lua'
            for output, flags in ((normal, []), (reported, ['--semantic-report'])):
                run = subprocess.run([sys.executable, str(ROOT / 'structure.py'),
                                      str(FIXTURES / 'raw_lift_rev12.lua'), '-o', str(output), *flags],
                                     capture_output=True, timeout=90)
                self.assertEqual(run.returncode, 0, run.stderr.decode(errors='replace'))
                if flags:
                    report = json.loads(run.stderr)
                    # The preserved unresolved global resolver must not be
                    # silently promoted to a definite table.sort callback.
                    self.assertFalse(any(x['callback'] == 'prototype_9' for x in report['callbacks']))
                    # No entry call is invented when the lift lacks one.
                    self.assertFalse(any(x['original'] == 'prototype_0' and x['applied']
                                         for x in report['proposals']))
                    self.assertTrue(any('UNRESOLVED' in warning for warning in report['warnings']))
            self.assertEqual(normal.read_bytes(), reported.read_bytes())
            self.assertTrue(text)


if __name__ == '__main__':
    unittest.main()
