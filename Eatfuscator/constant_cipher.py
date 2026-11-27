# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Candidate decoding for the pinned VM constant cipher; never executes Lua."""
from inner_image import PM, P24


def sbox(k1, k2, salt):
    a, b, c = (k1 % P24) % PM, (k2 % P24) % PM, (salt % P24) % PM
    values = list(range(256))
    state = (a + b + c) % PM or 1
    for i in range(255, 0, -1):
        state = (state * 48271 + 1 + a*(i+1) + b*(i+7) + c*(i+1)) % PM
        j = state % (i+1)
        values[i], values[j] = values[j], values[i]
    return values


def schedule(box, domain, prototype, constant):
    seed = (box[0]*65521 + box[1]*4099 + box[2]*257 + box[3]*17 +
            domain*8191 + prototype*131 + constant*7) % 2147483647 or 1
    a, b = [], []
    for _ in range(6):
        seed = (seed*40699+27183) % 2147483647
        a.append(box[seed%256]*256 + box[(seed//256)%256])
        seed = (seed*40699+27183) % 2147483647
        b.append(box[seed%256]*256 + box[(seed//256)%256])
    return (box, a, b, a[0]*65536 + b[0])


def encrypt_word(word, sch):
    box, a, b, _ = sch
    l, r = word >> 16, word & 65535
    for i in range(6):
        f = box[(r % 256 + a[i]) % 256]*256 + box[(r//256 + b[i]) % 256]
        l, r = r, (l+f) % 65536
    return l*65536 + r


def decrypt_word(word, sch):
    box, a, b, _ = sch
    l, r = word >> 16, word & 65535
    for i in range(5, -1, -1):
        f = box[(l % 256 + a[i]) % 256]*256 + box[(l//256 + b[i]) % 256]
        l, r = (r-f) % 65536, l
    return l*65536 + r


def decrypt(data, box, prototype, constant, *, profile='legacy', salt=None):
    if profile not in ('legacy', '0.51.1'):
        raise ValueError('unsupported constant cipher profile')
    if profile == '0.51.1' and (type(salt) is not int or not 0 <= salt <= 0xffffffff):
        raise ValueError('0.51.1 constant cipher needs an unsigned salt')
    sch = schedule(box, 11, prototype, constant)
    state = sch[3]
    out = bytearray()
    previous = 0
    factor = 1 + 2 * (salt % 4) if profile == '0.51.1' else 0
    stride = 13 + 2 * (salt % 7) if profile == '0.51.1' else 0
    domain = (prototype * 3 + constant * 5) % 256
    for offset in range(0, len(data), 4):
        state = encrypt_word(state, sch)
        key = state.to_bytes(4, 'big')
        for j, (value, mask) in enumerate(zip(data[offset:offset+4], key)):
            if profile == '0.51.1':
                mask += previous * factor + (offset + j + 1) * stride + domain
                previous = value
            out.append((value - mask) % 256)
    return bytes(out)
