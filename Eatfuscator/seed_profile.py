# SPDX-License-Identifier: AGPL-3.0-only
# Algorithms and opcode vocabulary studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Pinned generator seed profile. A seed match is not authentication.

This module never runs input Lua. The mapping describes the pinned generator,
not necessarily the dispatch of an arbitrary modified artifact.
"""
import hashlib
from inner_image import InvalidImage

MASK = 0xffffffff
DOMAIN_KEYS = 0x6b657900
NAMES = (
    'MOVE', 'LOADK', 'LOADBOOL', 'LOADNIL', 'BOX', 'BOXGET', 'BOXSET',
    'GETUPVAL', 'GETUPVALV', 'SETUPVAL', 'GETGLOBAL', 'SETGLOBAL',
    'GETTABLE', 'GETTABLEC', 'SETTABLE', 'SETTABLEC', 'SETLIST', 'NEWTABLE', 'SELF',
    'ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'POW', 'UNM', 'NOT', 'LEN', 'CONCAT',
    'ADDK', 'SUBK', 'MULK', 'DIVK', 'MODK',
    'EQ', 'NE', 'LT', 'LE', 'GT', 'GE', 'TEST', 'TESTSET', 'JMP',
    'CALL', 'TAILCALL', 'RETURN', 'CLOSURE', 'VARARG',
    'FORPREP', 'FORLOOP', 'TFORPREP', 'TFORCALL', 'TFORLOOP',
)


def _hash_words(label, seed, domain, extra=None):
    data = label.encode('ascii') + seed.to_bytes(4, 'little') + domain.to_bytes(4, 'little')
    if extra is not None:
        data += (extra & MASK).to_bytes(4, 'little')
    h = hashlib.sha256(data).digest()
    return [int.from_bytes(h[i:i+4], 'big') for i in range(0, 32, 4)]


def _rotl(x, n):
    return ((x << n) | (x >> (32-n))) & MASK


def _quarter(s, a, b, c, d):
    s[a] = (s[a] + s[b]) & MASK
    s[d] = _rotl(s[d] ^ s[a], 16)
    s[c] = (s[c] + s[d]) & MASK
    s[b] = _rotl(s[b] ^ s[c], 12)
    s[a] = (s[a] + s[b]) & MASK
    s[d] = _rotl(s[d] ^ s[a], 8)
    s[c] = (s[c] + s[d]) & MASK
    s[b] = _rotl(s[b] ^ s[c], 7)


class _Stream:
    def __init__(self, seed, domain):
        self.seed, self.domain = seed, domain
        self.key = _hash_words('EATF/chacha-key', seed, domain)
        self.counter, self.values, self.index = 0, [], 0

    def word(self):
        if self.index >= len(self.values):
            s = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574] + self.key + [
                self.counter, (self.domain * 0x85ebca6b) & MASK,
                self.seed ^ 0x27d4eb2f, 0x9e3779b9]
            initial = s[:]
            for _ in range(6):
                for indexes in ((0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15),
                                (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14)):
                    _quarter(s, *indexes)
            pads = (_hash_words('EATF/whiten', self.seed, self.domain, self.counter*2) +
                    _hash_words('EATF/whiten', self.seed, self.domain, self.counter*2+1))
            self.values = [((s[i] + initial[i]) & MASK) ^ pads[i] for i in range(16)]
            self.index = 0
            self.counter = (self.counter + 1) & MASK
        val = self.values[self.index]
        self.index += 1
        return val


def seed_parameters(seed):
    if type(seed) is not int or not 0 <= seed <= MASK:
        raise InvalidImage('seed must be an unsigned 32-bit integer')
    k0 = _hash_words('EATF/key/payload', seed, DOMAIN_KEYS)[0] or 1
    k1 = _hash_words('EATF/key/strings', seed, DOMAIN_KEYS)[0] or 1
    k2 = _hash_words('EATF/key/inctx', seed, DOMAIN_KEYS)[0] or 1
    stream = _Stream(seed, 0xb2)
    code_salt, string_salt = stream.word() % (1 << 24), stream.word() % (1 << 24)
    h = hashlib.sha256(b'EATF/storage64' + seed.to_bytes(4, 'little')).digest()
    storage = int.from_bytes(h[4:8], 'big') % (1 << 24)
    return {'payload_key': k0, 'string_key': k1, 'context_key': k2,
            'code_salt': code_salt, 'string_salt': string_salt, 'storage_seed': storage}


def find_seed_range(vals, start, end):
    """Search an explicit half-open u32 range; verify all six parameters.

    The caller controls computational cost. This must not be exposed with an
    unbounded range to the Discord worker handling untrusted submissions.
    """
    if type(start) is not int or type(end) is not int or not 0 <= start <= end <= 2**32:
        raise ValueError('invalid seed search range')
    prefix = b'EATF/key/payload'
    domain = DOMAIN_KEYS.to_bytes(4, 'little')
    for seed in range(start, end):
        digest = hashlib.sha256(prefix + seed.to_bytes(4, 'little') + domain).digest()
        if (int.from_bytes(digest[:4], 'big') or 1) != vals[11]:
            continue
        try:
            check_seed(seed, vals)
        except InvalidImage:
            continue
        return seed
    return None


def find_small_seed(vals, limit=65536):
    """Worker-safe bounded search; never searches the full random space."""
    if type(limit) is not int or not 0 <= limit <= 65536:
        raise ValueError('seed search limit out of range')
    return find_seed_range(vals, 0, limit)


def check_seed(seed, vals):
    expected = seed_parameters(seed)
    actual = {'payload_key': vals[11], 'string_key': vals[12], 'context_key': vals[25],
              'code_salt': vals[24], 'string_salt': vals[27], 'storage_seed': vals[34]}
    if expected != actual:
        raise InvalidImage('seed does not match the pinned profile key material')
    return expected


def opcode_map(seed):
    if type(seed) is not int or not 0 <= seed <= MASK:
        raise InvalidImage('seed must be an unsigned 32-bit integer')
    rng = _Stream(seed, 0xb3)
    pool = list(range(1, 256))
    for i in range(len(pool)-1, 0, -1):
        # rng() is the high 24 bits divided by 2^24, so integer arithmetic
        # avoids introducing rounding while reproducing the Fisher-Yates index.
        j = ((rng.word() >> 8) * (i + 1)) >> 24
        pool[i], pool[j] = pool[j], pool[i]
    return dict(zip(NAMES, pool))


def candidate_listing(raw_words, layout, names_by_opcode):
    shifts = [v * 8 for v in layout]
    rows = []
    for pos, word in enumerate(raw_words, 1):
        op, a, b, c = [(word >> shift) & 255 for shift in shifts]
        rows.append({'position': pos, 'word': f'{word:08x}', 'opcode': op,
                     'candidate_name': names_by_opcode.get(op), 'a': a, 'b': b, 'c': c,
                     'combined_signed_d': b + c * 256 - 32768})
    return rows
