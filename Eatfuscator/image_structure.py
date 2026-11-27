# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Static structural reader for the pinned serialized *sealed* VM image.

Does not interpret the forge program or infer VM opcodes. The optional
constant path reports unverified candidate bytes.
"""
import base64
import hashlib
from inner_image import InvalidImage, MAX_IMAGE

MAX_PROTOS = 512
MAX_TOKENS = 500000
MAX_CONSTANTS = 50000
MAX_CHILDREN = 50000


def permutation(code, n):
    if not isinstance(code, int) or code < 0:
        raise InvalidImage('invalid permutation code')
    digits = [0] * n
    for i in range(n-1, -1, -1):
        code, digits[i] = divmod(code, n-i)
    if code:
        raise InvalidImage('permutation code out of range')
    remaining = list(range(n))
    return [remaining.pop(digit) for digit in digits]


class Reader:
    def __init__(self, data):
        self.data = data
        self.pos = 0

    def read(self, n):
        if n < 0 or n > len(self.data) - self.pos:
            raise InvalidImage('truncated VM image')
        start = self.pos
        self.pos += n
        return self.data[start:self.pos]

    def integer(self, width):
        return int.from_bytes(self.read(width), 'little')


def inspect_structure(image, header_code, tag_code, *, constant_keys=None, cipher_profile='legacy'):
    if not isinstance(image, bytes) or not 0 < len(image) <= MAX_IMAGE:
        raise InvalidImage('invalid image size')
    field_order = permutation(header_code, 7)
    tag_order = permutation(tag_code, 5)
    types = {tag + 1: name for tag, name in zip(tag_order, ('nil', 'false', 'true', 'number', 'string'))}
    r = Reader(image)
    total = r.integer(2)
    if not 1 <= total <= MAX_PROTOS:
        raise InvalidImage('prototype count exceeds limit')
    protos, tokens_total, constants_total, children_total = [], 0, 0, 0
    box = None
    if constant_keys is not None:
        from constant_cipher import sbox
        box = sbox(*constant_keys)
    head_op = pair_op = None
    for index in range(total):
        fields = [0]*7
        for field in field_order:
            fields[field] = r.integer(1 if field < 4 else 2)
        args, vararg, upvalues, reserved, words, nk, nchild = fields
        if vararg not in (0, 1) or reserved != 0:
            raise InvalidImage('invalid prototype header')
        constants_total += nk
        children_total += nchild
        if constants_total > MAX_CONSTANTS or children_total > MAX_CHILDREN:
            raise InvalidImage('prototype descriptor count exceeds limit')
        code_offset = r.pos
        head, ntok, pairs = r.integer(4), r.integer(4), r.integer(4)
        count_pairs = pairs >> 8
        if head >> 8 != words or not (1 <= count_pairs <= 255) or ntok < 3 + count_pairs*2:
            raise InvalidImage('invalid forge header')
        if index == 0:
            head_op, pair_op = head & 255, pairs & 255
        if not head_op or not pair_op or (head & 255) != head_op or (pairs & 255) != pair_op:
            raise InvalidImage('inconsistent forge headers')
        tokens_total += ntok
        if tokens_total > MAX_TOKENS:
            raise InvalidImage('forge tokens exceed limit')
        # Header already consumed 3 of ntok words. One digest word follows.
        r.read((ntok-3)*4)
        code_digest = r.integer(4)
        constants = []
        for constant_index in range(nk):
            typ = types.get(r.integer(1))
            if typ is None:
                raise InvalidImage('unknown constant tag')
            length = r.integer(2 if typ == 'number' else 4) if typ in ('number', 'string') else 0
            if length > 0x100000:
                raise InvalidImage('constant length exceeds limit')
            offset = r.pos
            content = r.read(length)
            row = {'kind': typ, 'offset': offset, 'stored_bytes': length}
            if length:
                row['stored_sha256'] = hashlib.sha256(content).hexdigest()
            if box is not None and typ in ('number', 'string'):
                from constant_cipher import decrypt
                candidate = decrypt(content, box, index + 1, constant_index + 1,
                                    profile=cipher_profile, salt=constant_keys[2])
                row['candidate_base64'] = base64.b64encode(candidate).decode('ascii')
            constants.append(row)
        ups = [[r.integer(1), r.integer(1)] for _ in range(upvalues)]
        if any(pair[0] not in (1, 2, 3, 4) for pair in ups):
            raise InvalidImage('invalid upvalue descriptor')
        children = [r.integer(2) for _ in range(nchild)]
        if any(child >= total for child in children):
            raise InvalidImage('child index out of range')
        protos.append({'index': index, 'parameters': args, 'vararg': bool(vararg),
                       'upvalues': ups, 'children': children, 'instruction_words': words,
                       'forge_token_count': ntok, 'forge_offset': code_offset,
                       'forge_pair_count': count_pairs, 'stored_code_digest': code_digest,
                       'constants': constants})
    if r.pos != len(image):
        raise InvalidImage('trailing image bytes')
    return {'classification': 'unverified-sealed-prototype-descriptors',
            'field_order': field_order, 'tag_order': tag_order,
            'prototype_count': total, 'forge_tokens': tokens_total,
            'constants': constants_total, 'prototypes': protos,
            'warning': ('String/number bytes are unverified cipher candidates; decoys may be present and instructions remain encrypted.' if box is not None else
                        'Counts and tags are structural only: constants and instructions remain encrypted; decoy prototypes may be present.')}
