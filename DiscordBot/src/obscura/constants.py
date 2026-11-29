"""Constant decoding, exactly as the payload's `lh` does it.

A constant lives in its block's blob; the byte at the operand offset is a tag:

    tag 0  number    lcs(key, base + ip*217 + lgi + lgj, 7) - low
    tag 1  nil
    tag 3  1 / lgj
    tag 5  lgj ~= 0
    tag 8  lgj == 0
    tag 9  -(1 / lgj)
    tag 2/6  a string or a number stored as text, keyed by `ll` as well

`key`, `base` and `low` are static; `lgi` is the VM's rolling key and `lgj` is a
value the payload picks at startup by sniffing its environment. A constant is
therefore only decodable when the caller supplies those two, which is what the
emulator will do — this module is the arithmetic it will call, and the tests check
that arithmetic is invertible so the formula itself is pinned.
"""

from __future__ import annotations

import re

LCK = 16777213


class Keystream:
    """`lcq`, `lcs` and the `_HC` prefix table exactly as the payload defines them."""

    def __init__(self, nst, limit=17333050, lcl=645168):
        self.nst = nst
        self.limit = limit
        self.lcl = lcl
        self._hc = None

    @property
    def hc(self):
        if self._hc is None:
            table = [0] * (self.limit + 1)
            value = 9658702
            for index in range(1, self.limit + 1):
                value = (value * ((5807065 + index) % LCK) + index * 163909 + 15148213) % LCK
                table[index] = value
            self._hc = table
        return self._hc

    def ksbase(self, ip, f):
        return (self.lcl + ip * 6923710 + f * 220467 + ip * f * 5463662) % LCK

    def nc(self, ip, f):
        m = (ip + f * 39519 + 1257172) % LCK
        j1 = (ip + f) % 256
        j2 = (ip * 2206 + f * 52690 + self.nst[j1]) % 256
        j3 = (ip * 52690 + f * 2206 + self.nst[j2]) % 256
        nx = self.nst[(self.nst[j1] + self.nst[j2]) % 256]
        return (nx + self.nst[j3] * m) % LCK

    def chn(self, ip, f):
        if ip >= len(self.hc):
            return 0
        return (self.hc[ip] * ((4284373 + f) % LCK)) % LCK

    def lcq(self, ip, f):
        return (self.ksbase(ip, f) + self.nc(ip, f) + self.chn(ip, f)) % LCK

    def lcs(self, c, ip, f):
        t = (c * 9963877 % LCK * 4733998) % LCK
        return ((t - self.lcq(ip, f)) % LCK + LCK) % LCK

    def inverse(self, result, ip, f):
        """Undo `lcs` for a modulus that is prime, so the formula can be inverted."""
        multiplier = (9963877 * 4733998) % LCK
        plain = ((result + self.lcq(ip, f)) % LCK * pow(multiplier, -1, LCK)) % LCK
        return plain


def nst_of(source):
    match = re.search(r"local _NST=\{([^}]*)\}", source, re.S)
    return [int(value) for value in match.group(1).split(",") if value.strip()]


def triple(blob, offset):
    if offset + 10 > len(blob):
        return None
    raw = blob[offset + 1:offset + 10]
    return (raw[0] * 65536 + raw[1] * 256 + raw[2],
            raw[3] * 65536 + raw[4] * 256 + raw[5],
            raw[6] * 65536 + raw[7] * 256 + raw[8])


NUMERIC_TAGS = (0, 2, 6)


def decode(keystream, blob, offset, ip, lgi, lgj):
    """Value of the constant at `offset`, or None when it needs more state."""
    if offset >= len(blob):
        return None
    tag = blob[offset]
    if tag == 0:
        key, base, low = triple(blob, offset)
        argument = base + ip * 217 + lgi + lgj
        if argument >= keystream.limit:
            return None
        return keystream.lcs(key, argument, 7) - low
    if tag == 1:
        return None
    if tag == 3:
        return 1 / lgj if lgj else None
    if tag == 5:
        return lgj != 0
    if tag == 8:
        return lgj == 0
    if tag == 9:
        return -(1 / lgj) if lgj else None
    return None


def census(payload, blocks, constant_op=100):
    """Tag census over every constant load, so the shape is known before decoding."""
    blobs = payload.constant_blocks()
    rows = payload.constant_records(blocks, constant_op)
    counts = {}
    for row in rows:
        blob = blobs[row["block"]] if row["block"] < len(blobs) else b""
        tag = blob[row["offset"]] if row["offset"] < len(blob) else None
        counts[tag] = counts.get(tag, 0) + 1
    return counts
