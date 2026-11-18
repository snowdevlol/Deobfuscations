"""Independent synthetic reference tests; never execute an input Luau script."""
import hashlib
import random
import sys
import unittest
from dataclasses import replace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from luastdeob.key_validation import (IndependentReference, LazyStringCandidate,
                                       validate_lazy_candidate, validate_derived_material)
from luastdeob.level2_material import KnownMaterial, derive_lazy_material

try:
    import lupa
except ImportError:
    lupa = None

# This is a trusted, synthetic Lua program solely for independently computing
# arithmetic vectors. No AST, Luast wrapper, user data or generated source is
# ever passed to Lua. Only bounded integer arrays and synthetic bytes are used.
LUA_REFERENCE = r'''
local M, H = 0xffffffff, 0xffff
local function rot(x, n) return ((x << n) | (x >> (32 - n))) & M end
local function decode(a, b, word)
  local k, t = {a & H}, {(a >> 16) & H, b & H, (b >> 16) & H}
  for i = 0, 20 do
    t[i+4] = (((((t[i+1] >> 7) ~ (t[i+1] << 9)) & H) + k[i+1]) & H) ~ i
    k[i+2] = (((k[i+1] << 2) ~ (k[i+1] >> 14)) & H) ~ t[i+4]
  end
  local x, y = (word >> 16) & H, word & H
  for i = 1, 22 do
    x = (((((x >> 7) ~ (x << 9)) & H) + y) & H) ~ k[i]
    y = (((y << 2) ~ (y >> 14)) & H) ~ x
  end
  return (x << 16) ~ y
end
return function(left, right, seeds, bases, shuffle_keys, shuffle_seeds, words, slots, state, plain)
  local p = {1,2,3,4,5,6,7,8}
  local a, b = decode(left,right,shuffle_keys[1]), decode(left,right,shuffle_keys[2])
  for i = 1, 7 do
    local tail = 9 - i
    local j = 1 + decode(a,b,shuffle_seeds[i]) % tail
    p[tail],p[j] = p[j],p[tail]
  end
  local out = {}
  for i = 1,4 do out[i] = (decode(left,right,bases[i]) + words[p[slots[i]]]) & M end
  local x0,x1 = decode(left,right,seeds[1]), decode(left,right,seeds[2])
  local x = ((state ~ x0) + x1) & M
  x = x ~ (x >> 15)
  x = (x * (((x ~ x0) & 0xfffff) | 1)) & M
  x = x ~ rot(x,13)
  x = (x ~ (x >> 16)) & M
  x = (x + 0x12345678) & M
  x = x ~ (x >> 15)
  x = x ~ ((x << 7) & M)
  x = rot(x, 11)
  local round, rest = {out[1]}, {out[2],out[3],out[4]}
  for i = 0,25 do
    rest[i+4] = ((round[i+1] + rot(rest[i+1],24)) & M) ~ i
    round[i+2] = rot(round[i+1],3) ~ rest[i+4]
  end
  local iv, nonce = 0x13579bdf, 0x2468ace0
  local counter = iv ~ x
  local padded = string.pack('<I2', #plain) .. plain
  padded = padded .. string.rep('\0', (-#padded) % 8)
  local chunks = {string.pack('<I4I4', iv, nonce)}
  for pos = 1,#padded,8 do
    local a1,a2 = nonce,counter
    counter = (counter + 1) & M
    for i = 1,27 do
      a1 = ((rot(a1,24) + a2) & M) ~ round[i]
      a2 = rot(a2,3) ~ a1
    end
    local c,d = string.unpack('<I4I4',padded,pos)
    chunks[#chunks+1] = string.pack('<I4I4',c ~ a1,d ~ a2)
  end
  return out, x, table.concat(chunks)
end
'''


def fixture():
    return KnownMaterial(1, 2, (3, 4), (5, 6, 7, 8), (9, 10),
                         (11, 12, 13, 14, 15, 16, 17),
                         (18, 19, 20, 21, 22, 23, 24, 25),
                         (4, 2, 6, 5), 26,
                         (("add", 0x12345678), ("xorshr", 15), ("xorshl", 7), ("rotl", 11)))


class KnownMaterialTests(unittest.TestCase):
    @unittest.skipIf(lupa is None, "lupa required for independent synthetic Lua reference")
    def test_composed_derivation_and_cipher_against_synthetic_lua(self):
        lua = lupa.LuaRuntime(encoding=None)
        reference = lua.execute(LUA_REFERENCE.encode())
        rng = random.Random(20261116)
        for _ in range(100):
            words = lambda n: tuple(rng.getrandbits(32) for _ in range(n))
            m = replace(fixture(), left=rng.getrandbits(32), right=rng.getrandbits(32),
                        seed_words=words(2), base_words=words(4), shuffle_key_words=words(2),
                        shuffle_seeds=words(7), shuffle_table=words(8), state=rng.getrandbits(32),
                        key_slots=tuple(rng.randrange(1, 9) for _ in range(4)))
            plain = rng.randbytes(rng.randrange(0, 80))
            t = lua.table_from
            expected, seed, ciphertext = reference(m.left, m.right, t(m.seed_words), t(m.base_words),
                t(m.shuffle_key_words), t(m.shuffle_seeds), t(m.shuffle_table), t(m.key_slots), m.state, plain)
            keys, computed_seed = derive_lazy_material(m)
            self.assertEqual(keys, tuple(expected[i] for i in range(1, 5)))
            self.assertEqual(computed_seed, seed)
            check = validate_lazy_candidate(ciphertext, LazyStringCandidate(keys, seed, 0, "synthetic known-input vector"),
                IndependentReference(hashlib.sha256(plain).hexdigest(), "independent synthetic reference", len(plain)))
            self.assertTrue(check.reference_matched)
            self.assertFalse(check.vm_key_verified)
            self.assertFalse(check.vm_payload_validated)

    def test_fixed_independent_synthetic_vector_and_evidence_gate(self):
        m = fixture()
        keys, seed = derive_lazy_material(m)
        self.assertEqual(keys, (189842098, 2174856568, 2942383041, 1608073516))
        self.assertEqual(seed, 0xb56018ae)
        cipher = bytes.fromhex("df9b5713e0ac6824b4ea87df40d84ed865fa20a6bcaa38f07cf78de42d470e0ebf36f5bef162ab62")
        plain = b"known synthetic material"
        reference = IndependentReference(hashlib.sha256(plain).hexdigest(), "independent synthetic vector", len(plain))
        result = validate_derived_material(cipher, m, 0, "synthetic unit test", reference)
        self.assertEqual(result.status, "PARTIAL_SUCCESS")
        self.assertTrue(result.reference_matched)
        self.assertFalse(result.vm_key_verified)
        self.assertFalse(result.vm_payload_validated)
        self.assertEqual(validate_derived_material(cipher, m, 0, "synthetic unit test").status,
                         "LEVEL2_ANALYSIS_INCOMPLETE")
        self.assertEqual(validate_derived_material(cipher, None, 0, "synthetic unit test", reference).status,
                         "LEVEL2_ANALYSIS_INCOMPLETE")
        self.assertEqual(validate_derived_material(cipher, m, None, "synthetic unit test", reference).status,
                         "LEVEL2_ANALYSIS_INCOMPLETE")
        wrong = replace(m, left=42)
        self.assertEqual(validate_derived_material(cipher, wrong, 0, "synthetic unit test", reference).status,
                         "VM_KEY_VALIDATION_FAILED")

    def test_rejects_unresolved_or_malformed_inputs(self):
        m = fixture()
        for bad in (None, replace(m, left=None), replace(m, state=-1),
                    replace(m, base_words=(1, 2, 3)), replace(m, shuffle_seeds=(1,) * 8),
                    replace(m, shuffle_table=(1,) * 7), replace(m, key_slots=(0, 2, 3, 4)),
                    replace(m, key_slots=(True, 2, 3, 4)), replace(m, seed_words=(False, 1)),
                    replace(m, mix_ops=()), replace(m, mix_ops=(("xorshr", 0),)),
                    replace(m, mix_ops=(("rotl", 32),)), replace(m, mix_ops=(("evil", 1),))):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                derive_lazy_material(bad)


if __name__ == "__main__":
    unittest.main()
