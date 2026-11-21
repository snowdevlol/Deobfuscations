"""Wrapper syntax evidence only. These tests parse Lua; they never execute it."""
import os
from pathlib import Path
import unittest

from exfuscator import _parse
from wrapper_evidence import MAX_CANDIDATES, analyze_wrapper


class WrapperEvidenceTests(unittest.TestCase):
    def test_recognizes_shapes_without_claiming_bindings(self):
        text = '''local env = getfenv and getfenv(1) or _G
function factory(proto, upvalues)
  return function(...) return runner(proto, upvalues, proto.st, ...) end
end
local entry = load(1, state)
return factory(entry, {})(...)
'''
        evidence = analyze_wrapper(_parse(text))
        self.assertEqual(evidence['candidate_counts'], {'entry': 1, 'environment': 1, 'factory': 1, 'resolver': 0, 'print_pin': 0})
        self.assertEqual(evidence['entry_candidates'][0]['loader'], 'load')
        self.assertEqual(evidence['entry_candidates'][0]['loader_argument'], 1)
        self.assertEqual(evidence['environment_candidates'][0]['local'], 'env')
        self.assertEqual(evidence['factory_candidates'][0]['runner'], 'runner')
        self.assertIn('unverified', evidence['status'])
        self.assertTrue(any('not proven' in s for s in evidence['limitations']))

    def test_lexical_entry_route_and_rebinding_rejections(self):
        source = '''return (function(...)
          do
            local loader
            local factory
            function loader(index,state) return something(index,state) end
            function factory(proto,upvalues)
              return function(...) return runner(proto,upvalues,proto.st,...) end
            end
            local state={}
            local entry=loader(1,state)
            return factory(entry,{})(...)
          end
        end)(...)'''
        route = analyze_wrapper(_parse(source))['lexical_entry_route']
        self.assertIsNotNone(route)
        self.assertEqual((route['loader'], route['factory'], route['runner']), ('loader', 'factory', 'runner'))
        self.assertTrue(route['outer_call_returns_result'])
        alterations = (
            source.replace('local entry=loader(1,state)', 'loader=evil; local entry=loader(1,state)'),
            source.replace('local entry=loader(1,state)', 'do local factory=evil end; local entry=loader(1,state)'),
            source.replace('local entry=loader(1,state)', 'local function evil(loader) end; local entry=loader(1,state)'),
            source.replace('local entry=loader(1,state)', 'if x then return end; local entry=loader(1,state)').replace('return (function', '(function', 1),
            source.replace('local loader\n', 'local loader=evil\n'),
            source.replace('function loader(index,state)', 'local function loader(index,state)'),
            source.replace('return factory(entry,{})(...)', 'return factory(entry,{1})(...)'),
        )
        for altered in alterations:
            with self.subTest(altered=altered):
                result = analyze_wrapper(_parse(altered))['lexical_entry_route']
                # An earlier conditional return is not part of the recognized
                # tail; route claims are explicitly conditional on reaching it.
                if 'if x then return end' in altered:
                    self.assertIsNotNone(result)
                    self.assertFalse(result['outer_call_returns_result'])
                else:
                    self.assertIsNone(result)

    def test_different_environment_and_entry_shapes_are_not_matched(self):
        for text in (
            'local env = other and other(1) or _G',
            'local env = getfenv and getfenv(2) or _G',
            'local env = getfenv and getfenv(1) or another',
        ):
            with self.subTest(text=text):
                self.assertFalse(analyze_wrapper(_parse(text))['environment_candidates'])
        for text in (
            'local entry=loader(2,state); return factory(entry,{})(...)',
            'local entry=loader(1,state); return factory(entry,{5})(...)',
            'local entry=loader(1,state); return factory(entry,{})(42)',
            'local entry=loader(1,state); entry=evil(); return factory(entry,{})(...)',
            'local entry=loader(1,state); return factory(other,{})(...)',
            'function factory(proto,upvalues) return function(...) return runner(proto,upvalues,proto.other,...) end end',
        ):
            with self.subTest(text=text):
                found = analyze_wrapper(_parse(text))
                self.assertFalse(found['entry_candidates'])
                self.assertFalse(found['factory_candidates'])

    def test_global_cache_resolver_shape_is_only_syntactic_evidence(self):
        source = '''function env_lookup(key,frame)
          local state=frame.st
          local cache=state.gm
          if not cache then cache={} state.gm=cache end
          local value=cache[key]
          if value~=nil then return value[1] end
          value=pins[key] cache[key]={value} return value
        end'''
        found = analyze_wrapper(_parse(source))
        self.assertEqual(found['candidate_counts']['resolver'], 1)
        self.assertEqual(found['resolver_candidates'][0]['pin_table'], 'pins')
        self.assertIn('unverified', found['status'])
        for replacement in ('state.other', 'state["gm"]'):
            with self.subTest(replacement=replacement):
                altered = source.replace('state.gm', replacement)
                self.assertEqual(analyze_wrapper(_parse(altered))['candidate_counts']['resolver'], 0)
        altered = source.replace('value=pins[key]', 'sideeffect() value=pins[key]')
        self.assertEqual(analyze_wrapper(_parse(altered))['candidate_counts']['resolver'], 0)

    def test_print_pin_observation_accepts_decoded_escaped_key_but_not_other_keys(self):
        text = r'''do local q9=environment local t9=pins
          t9["\112\114\105\110\116"] = q9["print"] end'''
        evidence = analyze_wrapper(_parse(text))
        self.assertEqual(evidence['candidate_counts']['print_pin'], 1)
        self.assertEqual(evidence['print_pin_candidates'][0]['environment'], 'environment')
        self.assertEqual(evidence['print_pin_candidates'][0]['pin_table'], 'pins')
        self.assertEqual(analyze_wrapper(_parse(text.replace('"print"', '"other"')))['candidate_counts']['print_pin'], 0)

    def test_shadowing_and_rebinding_do_not_authorize_output(self):
        # These candidate shapes can occur in unreachable or unrelated scopes.
        text = '''local getfenv = false
local function unused(...)
  local env = getfenv and getfenv(1) or _G
  local entry = fake(1, state)
  return factory(entry, {})(...)
end
local function other()
  function factory(proto,upvalues) return function(...) return runner(proto,upvalues,proto.st,...) end end
end
'''
        evidence = analyze_wrapper(_parse(text))
        self.assertEqual(evidence['candidate_counts'], {'entry': 1, 'environment': 1, 'factory': 1, 'resolver': 0, 'print_pin': 0})
        self.assertIn('unverified', evidence['status'])
        self.assertTrue(any('lexical scopes' in item for item in evidence['limitations']))

    def test_candidates_are_bounded_and_ambiguity_is_counted(self):
        text = '\n'.join('do local e%d=getfenv and getfenv(1) or _G end' % n
                         for n in range(MAX_CANDIDATES + 4))
        evidence = analyze_wrapper(_parse(text))
        self.assertTrue(evidence['truncated'])
        self.assertEqual(evidence['candidate_counts']['environment'], MAX_CANDIDATES + 4)
        self.assertEqual(len(evidence['environment_candidates']), MAX_CANDIDATES)

    @unittest.skipUnless(os.environ.get('EXF_DECOMPILER_SAMPLE'), 'optional public sample not supplied')
    def test_public_vm_observations_do_not_unlock_source(self):
        from decompiler import reconstruct
        text = Path(os.environ['EXF_DECOMPILER_SAMPLE']).read_text()
        output, _, report = reconstruct(text, input_kind='vm')
        evidence = report['wrapper_evidence']
        self.assertEqual(evidence['candidate_counts'], {'entry': 1, 'environment': 1, 'factory': 1, 'resolver': 1, 'print_pin': 1})
        self.assertEqual(evidence['entry_candidates'][0]['loader_argument'], 1)
        self.assertEqual(report['status'], 'unavailable')
        self.assertNotIn('print(', output)
        self.assertEqual(report['decoded_entry_prototype'], 0)


if __name__ == '__main__':
    unittest.main()
