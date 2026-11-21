"""Guard-specialization evidence tests. Lua is parsed, never executed."""
import unittest
from types import SimpleNamespace

from exfuscator import _parse
from guarded_handler import guarded_copy_observations
from source_reconstruction import reconstruct_program
from vm_instructions import DecodedPrototype, Instruction


class GuardedHandlerTests(unittest.TestCase):
    def analyze(self, handler, a=14):
        inventory = SimpleNamespace(entries=(SimpleNamespace(canonical=151, randomized_id=162,
                                                            slots=(6, 4, 5, 2, 3)),))
        ins = Instruction(15, 151, 162, a, 15, 14, 0, 0, None)
        proto = SimpleNamespace(instructions=(ins,))
        return guarded_copy_observations(_parse(handler), inventory, (proto,))

    def test_sample_shaped_guard_is_specialized_as_evidence_only(self):
        handler = '''local handlers={[162]=function(sk,aar,sf,sw,afq)
            if ((sw[6]*964431+18364645)%60344749+23896225)%60344749==37428343 then return -1 end
            aar[sf[sw[6]]]=aar[sf[sw[5]]] return afq end}'''
        result = self.analyze(handler)
        self.assertEqual(result['count'], 1)
        item = result['observations'][0]
        self.assertEqual((item['guard_left'], item['guard_right']), (55762904, 37428343))
        self.assertFalse(item['guard_taken'])
        self.assertEqual((item['copy_destination'], item['copy_source']), (14, 14))
        self.assertIn('dispatch binding', item['caveat'])
        self.assertIn('remains unresolved', item['caveat'])

    def test_different_modulus_and_operand_slots_are_not_hard_coded(self):
        inventory = SimpleNamespace(entries=(SimpleNamespace(canonical=153, randomized_id=71,
                                                            slots=(2, 5, 3, 6, 4)),))
        ins = Instruction(8, 153, 71, 4, 9, 3, 0, 0, None)
        text = '''local h={[71]=function(fr,r,m,i,p)
            if (i[5]*7+2)%13 == 0 then return -1 end
            r[m[i[2]]]=r[m[i[3]]] return p end}'''
        result = guarded_copy_observations(_parse(text), inventory, (SimpleNamespace(instructions=(ins,)),))
        item = result['observations'][0]
        self.assertTrue(item['guard_taken'])
        self.assertEqual((item['copy_destination'], item['copy_source']), (4, 3))
        self.assertIn('remains unresolved', item['caveat'])

    def test_observations_never_promote_reachable_unknowns_to_move(self):
        # These are fail-closed regressions, NOT a binding/decoder verifier.
        # In particular the syntactic observer may still find a candidate when
        # the surrounding tables or dispatch have been changed.
        body = 'if i[6] % 13 == 0 then return -1 end r[m[i[6]]] = r[m[i[5]]] return p'
        template = 'local bz={[162]=function(fr,r,m,i,p) ' + body + ' end} '
        cases = (
            ('duplicate-key', template + 'local other={[162]=function() end}', 14, 0),
            ('variant-reassignment', template + 'local ev={} ev[162]={function() end}', 14, 1),
            ('handler-wrapping', template + 'bz[162]=function(...) return 1 end', 14, 1),
            ('table-replacement', template + 'bz={}', 14, 1),
            ('table-escape', template + 'external(bz)', 14, 1),
            ('snapshot-replacement', template + 'local di={} di[162]=bz[162] di={}', 14, 1),
            ('decoder-key-mismatch', template + 'local opcode=163 local dispatch=bz[opcode]', 14, 1),
            ('impure-guard', 'local bz={[162]=function(fr,r,m,i,p) if effect(i[6]) == 0 then return -1 end r[m[i[6]]] = r[m[i[5]]] return p end}', 14, 0),
            ('guard-true-other-modulus', template, 13, 1),
            ('guard-false-other-modulus', template, 14, 1),
        )
        inventory = SimpleNamespace(entries=(SimpleNamespace(canonical=151, randomized_id=162,
                                                            slots=(6, 4, 5, 2, 3)),))
        for label, text, a, expected_count in cases:
            with self.subTest(case=label):
                ins = Instruction(1, 151, 162, a, 15, a, 0, 0, None)
                end = Instruction(2, 96, 99, 0, 0, 0, 0, 0, None)
                proto = DecodedPrototype((0, 1, 0, 0, 32, 0, 0, 2, 0), (), (), (), (ins, end), ())
                evidence = guarded_copy_observations(_parse(text), inventory, (proto,))
                self.assertEqual(evidence['count'], expected_count)
                if label.startswith('guard-'):
                    self.assertEqual(evidence['observations'][0]['guard_taken'], label.startswith('guard-true'))
                program = SimpleNamespace(prototypes=(proto,), pool=(), decoy_writes=(),
                                          guarded_handler_evidence=evidence)
                source, report = reconstruct_program(program)
                self.assertIsNone(source)
                self.assertEqual(report['failure'], {'reason': 'unsupported reachable operation 151', 'instruction': 1})
                unknown = report['decoded_cfg']['unresolved_instructions'][0]
                self.assertTrue(unknown['unknown_successors'])

    def test_unsupported_guard_effects_and_ambiguity_not_approximated(self):
        for body in (
            'if foo(i[6]) == 3 then return -1 end r[m[i[6]]] = r[m[i[5]]] return p',
            'if i[2] == 3 then return -1 end r[m[i[6]]] = r[m[i[5]]] return p',
            'if i[6] == 3 then side() return -1 end r[m[i[6]]] = r[m[i[5]]] return p',
            'if i[6] == 3 then return -1 end r[m[i[6]]] = r[m[i[5]]] side() return p',
            'if i[6]*9007199254740992 == 3 then return -1 end r[m[i[6]]] = r[m[i[5]]] return p',
            'if i[6] == 3 then return -1 end r[m[i[6]]] = r[m[i[5]]] return other',
        ):
            with self.subTest(body=body):
                text = 'local h={[162]=function(fr,r,m,i,p) ' + body + ' end}'
                self.assertEqual(self.analyze(text)['count'], 0)
        duplicate = '''local h={[162]=function(fr,r,m,i,p)
            if i[6]==3 then return -1 end r[m[i[6]]]=r[m[i[5]]] return p end}
            local j={[162]=function(fr,r,m,i,p) return p end}'''
        self.assertEqual(self.analyze(duplicate)['count'], 0)


if __name__ == '__main__': unittest.main()
