import unittest

from luauvmp.cli import diagnostics
from luauvmp.decompile import Dec, Proto
from luauvmp.devirt import decrypt_strings
from luauvmp.spec import Spec


def proto(code, children=()):
    return {'code': code, 'k': [], 'numparams': 0, 'nups': 0, 'protos': list(children)}


class IncompleteTests(unittest.TestCase):
    def test_unknown_instruction_invalidates_symbolic_state(self):
        spec = Spec()
        dec = Dec(Proto(proto([{'op': 250}])), spec)
        dec.reg = {0: 'previous_value'}
        dec.namecall = {0: ('previous_object', 'method')}
        dec.top = (0, 'previous_call()')
        dec.simple(1, 0)
        self.assertEqual(dec.r(0), 'r0')
        self.assertEqual(dec.namecall, {})
        self.assertIsNone(dec.top)
        self.assertEqual(dec.out, ['-- unhandled OP250 at 1'])

    def test_unresolved_string_decrypt_is_not_silently_ignored(self):
        spec = Spec()
        spec.ops[1] = 'DECSTR'
        dec = Dec(Proto(proto([{'op': 1}])), spec)
        dec.reg[0] = 'stale'
        dec.simple(1, 0)
        self.assertEqual(dec.out, ['-- unhandled DECSTR at 1'])
        self.assertEqual(dec.r(0), 'r0')

    def test_import_decryption_is_atomic(self):
        dec = {'op': 1, 'KN': 2, 'K': b'k', 'K1': b'key'}
        target = {'op': 2, 'K': b'abc', 'K1': None}
        p = proto([dec, target])
        self.assertEqual(decrypt_strings(p, set(), {1}, b'', {'DECIMPORT': 0}), 0)
        self.assertEqual(target['K'], b'abc')
        self.assertNotIn('meta', dec)
        target['K1'] = b'xyz'
        self.assertEqual(decrypt_strings(p, set(), {1}, b'', {'DECIMPORT': 0}), 1)
        self.assertEqual(target['K'], bytes(v ^ ord('k') for v in b'abc'))
        self.assertIn('meta', dec)

    def test_empty_key_does_not_crash_or_mark_decrypted(self):
        dec = {'op': 1, 'K': b''}
        p = proto([dec, {'op': 2, 'K': b'abc'}])
        self.assertEqual(decrypt_strings(p, {1}, set(), b''), 0)
        self.assertNotIn('meta', dec)

    def test_counts_nested_prototypes_and_ignores_auxiliary_words(self):
        spec = Spec()
        spec.ops[1] = 'MOVE'
        p = proto([{'op': 1}, None, {'op': 9}], [proto([{'op': 10}])])
        self.assertEqual(diagnostics(p, spec), {'instructions': 3, 'unmapped': 2, 'unresolved_decryptions': 0})
        spec.ops[10] = 'DECSTR'
        self.assertEqual(diagnostics(p, spec)['unresolved_decryptions'], 1)


if __name__ == '__main__':
    unittest.main()
