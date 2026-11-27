# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Unmask candidate VM words with an explicitly supplied field layout.

The layout cannot be established by the forge digest. A wrong but valid layout
can yield plausible garbage; no opcode semantics or runtime behavior are proven.
"""
from constant_cipher import sbox
from inner_image import InvalidImage


def unmask_legacy_word(word, box, proto_index, layout):
    if not isinstance(layout, (list, tuple)) or len(layout) != 4 or sorted(layout) != [0, 1, 2, 3]:
        raise InvalidImage('field layout must be a permutation of 0,1,2,3')
    shift = layout[0] * 8
    flip = 1 + box[(proto_index * 37) % 256] % 255
    opcode = (((word >> shift) & 255) - flip) % 256
    return (word & ~(255 << shift)) | (opcode << shift)


def unmask_legacy(masked, keys, layout):
    box = sbox(*keys)
    return [[unmask_legacy_word(word, box, pi, layout) for word in words]
            for pi, words in enumerate(masked, 1)]


def unmask(masked, keys, layout, *, profile='legacy'):
    if profile not in ('legacy', '0.51.1'):
        raise InvalidImage('unsupported operand mask profile')
    if not isinstance(layout, (list, tuple)) or len(layout) != 4 or sorted(layout) != [0, 1, 2, 3]:
        raise InvalidImage('field layout must be a permutation of 0,1,2,3')
    box = sbox(*keys)
    op_shift, a_shift, b_shift, c_shift = [v*8 for v in layout]
    out = []
    for pi, words in enumerate(masked, 1):
        decoded = []
        for position, word in enumerate(words, 1):
            op = (word >> op_shift) & 255
            def mask(field, prior):
                page, region = position // 256, pi // 256
                index = (pi*41 + position*67 + field*79 + prior*3) % 256
                if profile == '0.51.1':
                    index = (index + page*19 + region*23) % 256
                    first = box[index]
                    second = box[(first + prior*7 + position + page*31 + field*43) % 256]
                    return (first + second + pi*13 + position*29 + field*47 + prior*5 + page*17 + region*37) % 256
                return (box[index] + pi*13 + position*29 + field*47 + prior*5) % 256
            a = ((word >> a_shift) - mask(1, op)) % 256
            b = ((word >> b_shift) - mask(2, a)) % 256
            c = ((word >> c_shift) - mask(3, b)) % 256
            flip = 1 + (box[(pi*37 + position*53) % 256] + position*17 + pi*11) % 255
            op = (op - flip) % 256
            decoded.append((op << op_shift) | (a << a_shift) | (b << b_shift) | (c << c_shift))
        out.append(decoded)
    return out
