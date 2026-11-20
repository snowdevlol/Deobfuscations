"""Synthetic AST discovery tests. Parse only; never evaluate the Lua."""
import os
from pathlib import Path
import random
import unittest
from v11_codecs import EnvelopeSpec, Unsupported
from v11_discover import _LENGTH, _PAIR, discover_envelope


def encode_payload(spec, a, b):
    tag = spec.tag ^ ((len(a) + len(b) + spec.base) % 256)
    values = [tag]
    for i, n in enumerate((len(a), len(b)), 1):
        state = (spec.base + i * spec.step) % 256
        for h in range(1, 5):
            byte = n % 256
            n //= 256
            values.append(byte ^ ((spec.mask_base + state + h * spec.mask_step + i * spec.step) % 256))
            state = (state + byte + spec.feedback + h * i) % 256
    return b''.join(bytes([65 + n // 16, 80 + n % 16]) for n in values) + a + b


def make_source(spec, a=b'first', b=b'second'):
    payload = encode_payload(spec, a, b).decode('ascii').replace('\\', '\\\\')
    return '''return ({blob="%s", entry = function(owner, env)
    local payload = owner.blob
    local bytef = string.byte
    local position, base, step, maskbase, maskstep, feedback = 1, %d, %d, %d, %d, %d
    local function xorf(a, b) return a end
    %s
    local tagvalue = readbyte()
    %s
    local left, right = lengthfn(1), lengthfn(2)
    if tagvalue ~= xorf(%d, (left + right + base) %% 256) then return end
    end}):entry()''' % (payload, spec.base, spec.step, spec.mask_base, spec.mask_step,
                       spec.feedback, _PAIR, _LENGTH, spec.tag)


class DiscoveryTests(unittest.TestCase):
    def test_many_synthetic_parameters_and_renamed_identifiers(self):
        rng = random.Random(9217)
        for i in range(24):
            spec = EnvelopeSpec(*(rng.randrange(256) for _ in range(6)))
            source = make_source(spec)
            if i % 2:
                # These are identifier substitutions, not execution of input.
                for old, new in [('maskbase', 'another_mask'), ('lengthfn', 'calculate_length'),
                                 ('position', 'cursor'), ('readbyte', 'next_byte'), ('blob', 'some_payload')]:
                    source = source.replace(old, new)
            result = discover_envelope(source)
            self.assertEqual(result.spec, spec)
            self.assertEqual(result.sections, (b'first', b'second'))

    def test_unknown_or_ambiguous_fragments_are_rejected(self):
        spec = EnvelopeSpec(7, 18, 26, 4, 91, 33)
        source = make_source(spec)
        bad = [source.replace('counter * maskstep', 'counter + maskstep'),
               source.replace('state + decoded + feedback', 'state - decoded + feedback'),
               source.replace('result = result + decoded * factor', 'effect()\n    result = result + decoded * factor'),
               source.replace('position = position + 2', 'effect()\n    position = position + 2'),
               source.replace('blob="', 'blob="duplicate", blob="', 1),
               source.replace('local tagvalue = readbyte()', 'local tagvalue = 42'),
               source.replace('(left + right + base)', '(left + right + feedback)'),
               source.replace('local left, right = lengthfn(1), lengthfn(2)',
                              'local left, right = lengthfn(2), lengthfn(1)'),
               source.replace('blob="', 'blob="Q', 1),
               'return 1']
        for value in bad:
            with self.subTest(value=value[:90]), self.assertRaises(Unsupported):
                discover_envelope(value)

    @unittest.skipUnless(os.environ.get('GOOFY_FINAL_SAMPLE') and os.environ.get('GOOFY_NEW_PROFILE_SAMPLE'), 'private samples not supplied')
    def test_two_distinct_observed_wrappers_without_hardcoded_names(self):
        for env, expected in [('GOOFY_FINAL_SAMPLE', EnvelopeSpec(128,168,46,143,118,68)),
                              ('GOOFY_NEW_PROFILE_SAMPLE', EnvelopeSpec(52,58,94,254,151,158))]:
            text = Path(os.environ[env]).read_bytes().decode('utf8')
            result = discover_envelope(text)
            self.assertEqual(result.spec, expected)
            self.assertEqual(len(result.sections), 2)

class AlphabetDiscoveryTests(unittest.TestCase):
    @staticmethod
    def make_wrapper(alphabet):
        from v11_discover import _ALPHABET_LOOP, _BASE91_LOOP
        from v11_final_candidate import _lua_bytes
        value = _lua_bytes(alphabet)
        return '''return ({vm=(function()
          local function make(a)
            local functions = { decoder = function(self, input)
              local lookup, radix = self.mapfield, 91
              %s
            end }
            return functions
          end
          return function(self, x, y)
            local alphabet, lookup = %s, {}
            %s
            self.mapfield = lookup
          end
        end)(), entry = function() end}):entry()''' % (_BASE91_LOOP, value, _ALPHABET_LOOP)

    def test_alphabets_randomized_and_renamed(self):
        from v11_discover import discover_alphabet
        rng = random.Random(216)
        # Purely synthetic alphabets, not literals from any sample.
        characters = list(range(33, 124))
        for i in range(12):
            rng.shuffle(characters)
            alpha = bytes(characters)
            source = self.make_wrapper(alpha)
            if i % 2:
                source = source.replace('mapfield', 'mapping_xyz').replace('decoder', 'decode_xyz')
            result = discover_alphabet(source)
            self.assertEqual(result.alphabet, alpha)
            self.assertEqual(result.table_field, 'mapping_xyz' if i % 2 else 'mapfield')
            self.assertEqual(result.decoder_field, 'decode_xyz' if i % 2 else 'decoder')

    def test_alphabet_corruption_and_unrecognized_decoder_rejected(self):
        from v11_discover import discover_alphabet
        source = self.make_wrapper(bytes(range(33, 124)))
        bad = [source.replace('pending % 8192 > 88', 'pending % 8192 > 89'),
               source.replace('bits = bits + 14', 'bits = bits + 12'),
               source.replace('self.mapfield = lookup', 'self.otherfield = lookup'),
               source.replace('local lookup, radix = self.mapfield, 91', 'local lookup, radix = self.mapfield, 92'),
               source.replace('index - 1', 'index + 1'),
               self.make_wrapper(b'A' * 91),
               'return 1']
        for variant in bad:
            with self.subTest(variant=variant[:50]), self.assertRaises(Unsupported):
                discover_alphabet(variant)

    @unittest.skipUnless(os.environ.get('GOOFY_FINAL_SAMPLE') and os.environ.get('GOOFY_NEW_PROFILE_SAMPLE'), 'private samples not supplied')
    def test_two_observed_alphabets_statically(self):
        from v11_discover import discover_alphabet
        from v11_final_static import ALPHABET as previous
        from v11_variant_static import ALPHABET as newer
        for env, alpha in [('GOOFY_FINAL_SAMPLE', previous), ('GOOFY_NEW_PROFILE_SAMPLE', newer)]:
            result = discover_alphabet(Path(os.environ[env]).read_bytes().decode('utf8'))
            self.assertEqual(result.alphabet, alpha)


class CompressionDiscoveryTests(unittest.TestCase):
    @staticmethod
    def make_wrapper(prefix):
        from v11_discover import _COMPRESSION_WRAPPER
        from v11_final_candidate import _lua_bytes
        body = _COMPRESSION_WRAPPER.replace('local function wrapper(self, data)', 'wrapper = function(self, data)')
        body = body.replace('"__V11_PREFIX__"', _lua_bytes(prefix))
        return ("return ({ blockreader=function() end, intreader=function() end, "
                "inflater=function() end, " + body + " }):wrapper()")

    def test_random_prefixes_and_renamed_helpers(self):
        from v11_discover import discover_compression
        rng = random.Random(643)
        for i in range(12):
            prefix = bytes(rng.randrange(33, 127) for _ in range(i + 1))
            source = self.make_wrapper(prefix)
            if i % 2:
                source = source.replace('blockreader', 'readblock_x').replace('inflater', 'unpack_x')
            result = discover_compression(source)
            self.assertEqual(result.prefix, prefix)
            self.assertEqual(result.block_reader_field, 'readblock_x' if i % 2 else 'blockreader')
            self.assertEqual(result.inflater_field, 'unpack_x' if i % 2 else 'inflater')

    def test_incomplete_or_modified_wrapper_is_not_claimed(self):
        from v11_discover import discover_compression
        source = self.make_wrapper(b'synthetic prefix')
        variants = [source.replace('env.string.sub', 'env.string.byte'),
                    source.replace('return result or data', 'return result'),
                    source.replace('expected, position = self.intreader(self, data, position)',
                                   'expected, position = self.blockreader(self, data, position)'),
                    source.replace('inflater=function() end, ', ''),
                    self.make_wrapper(b''),
                    self.make_wrapper(b'x' * 65)]
        for value in variants:
            with self.subTest(value=value[:100]), self.assertRaises(Unsupported):
                discover_compression(value)

    @unittest.skipUnless(os.environ.get('GOOFY_FINAL_SAMPLE') and os.environ.get('GOOFY_NEW_PROFILE_SAMPLE'), 'private samples not supplied')
    def test_two_observed_compression_wrappers(self):
        from v11_discover import discover_compression
        from v11_variant_static import COMPRESSED
        for env, prefix in [('GOOFY_FINAL_SAMPLE', b'XLgOohTJqqA'),
                            ('GOOFY_NEW_PROFILE_SAMPLE', COMPRESSED)]:
            candidate = discover_compression(Path(os.environ[env]).read_bytes().decode('utf8'))
            self.assertEqual(candidate.prefix, prefix)


if __name__ == '__main__':
    unittest.main()
