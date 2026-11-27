"""Guard-specialization evidence tests. Lua is parsed, never executed."""
import unittest
from types import SimpleNamespace

from exfuscator import _parse
from guarded_handler import dispatch_chain_check, guarded_copy_observations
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

    def test_nop_handler_source_requires_same_slot_false_guard_and_binding(self):
        body = 'if (i[6]*7+2)%13 == 0 then return -1 end r[m[i[6]]]=r[m[i[6]]] return p'
        def check(code, a=14):
            return self.analyze('local h={[162]=function(fr,r,m,i,p) ' + code + ' end}', a)['nop_checks'][0]
        result = check(body)
        self.assertEqual(result['classification'], 'UNRESOLVED')
        self.assertEqual(result['conditional_candidate'], 'NOP')
        self.assertIn('dispatch binding', result['failed_condition'])
        self.assertEqual((result['guard_left'], result['guard_right']), (9, 0))
        self.assertEqual(check(body, a=9)['failed_condition'], 'guard evaluates true')
        self.assertEqual(check(body.replace('r[m[i[6]]] return p', 'r[m[i[5]]] return p'))['failed_condition'], 'not a same-slot register copy')
        self.assertEqual(check(body.replace('(i[6]*7+2)%13', 'effect(i[6])'))['failed_condition'], 'pure arithmetic guard or decoded operand')
        self.assertEqual(check(body.replace('return -1', 'side() return -1'))['failed_condition'], 'guard return')
        self.assertEqual(check(body.replace(' return p', ' side() return p'))['failed_condition'], 'handler effects')
        self.assertEqual(check(body.replace('r[m[i[6]]]=r[m[i[6]]]', 'local v=r[m[i[6]]]'))['failed_condition'], 'unused read effects unverified')
        duplicate = 'local a={[162]=function(fr,r,m,i,p) ' + body + ' end} local b={[162]=function() end}'
        self.assertEqual(self.analyze(duplicate)['nop_checks'][0]['failed_condition'], 'handler key is absent or ambiguous')

    def test_false_guard_with_unmodeled_body_is_only_conditional_copy_evidence(self):
        body = '''local h={[162]=function(fr,r,m,i,p)
          if (i[6]*7+2)%13 == 0 then alarm() end
          r[m[i[6]]] = r[m[i[5]]] return p end}'''
        check = self.analyze(body)['nop_checks'][0]
        self.assertEqual(check['classification'], 'UNRESOLVED')
        self.assertEqual(check['failed_condition'], 'guard return')
        candidate = check['conditional_copy_observation']
        self.assertEqual(candidate['conditional_candidate'], 'same-register copy')
        self.assertEqual((candidate['guard_left'], candidate['guard_right'], candidate['register']), (9, 0, 14))
        self.assertIn('not a NOP or rewrite', candidate['caveat'])
        self.assertNotIn('conditional_copy_observation', self.analyze(body, a=9)['nop_checks'][0])
        self.assertNotIn('conditional_copy_observation', self.analyze(body, a=10)['nop_checks'][0])
        self.assertNotIn('conditional_copy_observation', self.analyze(body.replace('alarm()', 'alarm() else side()'))['nop_checks'][0])
        self.assertNotIn('conditional_copy_observation', self.analyze(body.replace('(i[6]*7+2)%13', 'effect(i[6])'))['nop_checks'][0])

    def test_two_guard_not_is_evidence_not_rewrite(self):
        inventory = SimpleNamespace(entries=(SimpleNamespace(canonical=194, randomized_id=134,
                                  slots=(3, 6, 2, 5, 4), layout=5),))
        ins = Instruction(422, 194, 134, 40, 39, 38, 0, 0, None)
        body = """local h={[134]=function(f,r,m,i,p)
          if (i[3]*993660-7922931+4*10111139)%10111139==6473935 then alarm() end
          if (i[5]*580511+1444086)%10111139==2465681 then alarm() end
          r[m[i[3]]]=not r[m[i[6]]] return p end}"""
        def check(text, entry=inventory.entries[0], instruction=ins):
            result = guarded_copy_observations(_parse(text), SimpleNamespace(entries=(entry,)),
                                                (SimpleNamespace(instructions=(instruction,)),))
            return result['nop_checks'][0]
        item = check(body)
        self.assertEqual(item['classification'], 'UNRESOLVED')
        observation = item['conditional_not_observation']
        self.assertEqual((observation['destination'], observation['source']), (40,39))
        self.assertEqual(observation['false_guards'], [{'left':1490052,'right':6473935},
                                                        {'left':1444086,'right':2465681}])
        self.assertIn('not a rewrite', observation['caveat'])
        self.assertNotIn('conditional_not_observation', check(body.replace('2465681', '1444086')))
        self.assertNotIn('conditional_not_observation', check(body.replace('alarm() end', 'alarm() else side() end',1)))
        self.assertNotIn('conditional_not_observation', check(body.replace('return p', 'effect() return p')))
        self.assertNotIn('conditional_not_observation', check(body.replace('i[5]*580511', 'call(i[5])')))
        no_layout = SimpleNamespace(canonical=194, randomized_id=134, slots=(3,6,2,5,4), layout=4)
        self.assertNotIn('conditional_not_observation', check(body, no_layout))
        duplicate = body + ' local other={[134]=function() end}'
        self.assertNotIn('conditional_not_observation', check(duplicate))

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

    def test_dispatch_chain_ast_observations_are_fail_closed(self):
        source = '''
          for key=1,214 do
            local variants=ev[key]
            if variants then on[permutation[order[key]]]=variants[1]
            else on[permutation[order[key]]]=bz[key] end
          end
          local function decoder() return {[7]=op,[8]=on[age[encoded]]} end
          local function loop(sw,frame,regs,map,pc) sw[8](frame,regs,map,sw,pc) end
        '''
        result = dispatch_chain_check(_parse(source))
        self.assertEqual(result['same_key_fill_loop_count'], 1)
        self.assertTrue(result['decoder_slot8_from_fill_table'])
        self.assertTrue(result['slot8_called_with_instruction'])
        self.assertEqual(result['other_indexed_writes_to_decoder_table'], 0)
        mutated = dispatch_chain_check(_parse(source + '\non[123]=evil on[1][2]=other'))
        self.assertEqual(mutated['other_indexed_writes_to_decoder_table'], 2)
        self.assertEqual(mutated['status'], 'UNRESOLVED')
        self.assertEqual(result['status'], 'UNRESOLVED')
        self.assertEqual(result['precondition'], 3)
        for changed, field in (
            (source.replace('bz[key]', 'bz[other]'), 'decoder_slot8_from_fill_table'),
            (source.replace('ev[key]', 'ev[other]'), 'decoder_slot8_from_fill_table'),
            (source.replace('on[permutation[order[key]]]=bz', 'on[other]=bz'), 'decoder_slot8_from_fill_table'),
            (source.replace('[8]=on[age[encoded]]', '[8]=other[age[encoded]]'), 'decoder_slot8_from_fill_table'),
            (source.replace('sw[8](frame,regs,map,sw,pc)', 'sw[9](frame,regs,map,sw,pc)'), 'slot8_called_with_instruction'),
            (source.replace('map,sw,pc)', 'map,other,pc)'), 'slot8_called_with_instruction'),
        ):
            with self.subTest(field=field, source=changed):
                checked = dispatch_chain_check(_parse(changed))
                self.assertFalse(checked[field])
                self.assertEqual(checked['status'], 'UNRESOLVED')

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
