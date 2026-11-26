# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Restricted static forge-program analysis. Does not execute arbitrary input.

The format profile's tiny word recipes are interpreted with a fixed grammar.
Inferred numeric tags and output words are candidates, not authenticated opcode
bindings or source reconstruction. No Lua/Luau or VM program is executed.
"""
from itertools import permutations

from inner_image import InvalidImage
from constant_cipher import sbox, schedule, decrypt_word

MOD = 1 << 32


def read_programs(image, descriptors):
    programs = []
    for row in descriptors:
        offset = row['forge_offset']
        count = row['forge_token_count']
        end = offset + count * 4
        if offset < 0 or count < 3 or count > 500000 or end + 4 > len(image):
            raise InvalidImage('truncated forge program')
        if int.from_bytes(image[end:end+4], 'little') != row['stored_code_digest']:
            raise InvalidImage('forge digest descriptor mismatch')
        tokens = [int.from_bytes(image[i:i+4], 'little') for i in range(offset, end, 4)]
        nwords, npairs = tokens[0] >> 8, tokens[2] >> 8
        if tokens[1] != count or nwords != row['instruction_words'] or npairs != row['forge_pair_count']:
            raise InvalidImage('inconsistent forge header')
        base = 3 + npairs*2
        if base > count:
            raise InvalidImage('truncated forge pairs')
        pairs = [(tokens[i], tokens[i+1]) for i in range(3, base, 2)]
        if any(k % 2 != 1 or k >= 0x200000 for k, _ in pairs):
            raise InvalidImage('unsupported forge multiplier')
        programs.append({'tokens': tokens, 'pairs': pairs, 'base': base,
                         'words': nwords, 'stamp': row['stored_code_digest']})
    return programs


def recover(programs, tags):
    """Interpret only the pinned generated recipe grammar, not arbitrary Lua."""
    result = []
    for p in programs:
        tokens, pairs, cursor = p['tokens'], p['pairs'], p['base']
        words = []
        for _ in range(p['words']):
            if cursor + 2 > len(tokens):
                raise InvalidImage('missing forge literals')
            lo, hi = tokens[cursor], tokens[cursor+1]
            cursor += 2
            if lo & 255 != tags['LIT'] or hi & 255 != tags['LIT_HI'] or hi >> 8 > 255:
                raise InvalidImage('invalid forge literals')
            value = (lo >> 8) + (hi >> 8) * (1 << 24)
            seen_mad = False
            while True:
                if cursor >= len(tokens):
                    raise InvalidImage('missing forge store')
                token = tokens[cursor]
                cursor += 1
                op, operand = token & 255, token >> 8
                if op == tags['STORE']:
                    if operand != 0 or not seen_mad:
                        raise InvalidImage('invalid forge store')
                    words.append(value)
                    break
                if op == tags['MAD']:
                    if operand >= len(pairs):
                        raise InvalidImage('invalid forge pair index')
                    k, add = pairs[operand]
                    value = (value*k + add) % MOD
                    seen_mad = True
                elif op == tags['ADD']:
                    value = (value + operand) % MOD
                elif op == tags['SWAP']:
                    if operand:
                        raise InvalidImage('invalid forge swap operand')
                    value = (value % 65536)*65536 + value//65536
                else:
                    raise InvalidImage('unknown forge operation')
        if cursor != len(tokens):
            raise InvalidImage('extra forge tokens')
        result.append(words)
    return result


def is_fixed_legacy(programs, tags):
    """Distinguish the fixed recipe from randomized tags by full grammar."""
    fixed = {'HEAD': 1, 'PAIRS': 2, 'LIT': 3, 'LIT_HI': 4,
             'MAD': 5, 'STORE': 6, 'ADD': 7, 'SWAP': 8}
    if tags != fixed:
        return False
    for p in programs:
        body = p['tokens'][p['base']:]
        if len(body) != p['words'] * 4 or (p['words'] and not p['pairs']):
            return False
        for i in range(p['words']):
            lo, hi, mad, end = body[i*4:i*4+4]
            if (lo & 255, hi & 255, mad & 255, end) != (3, 4, 5, 6) or mad >> 8 != i % len(p['pairs']):
                return False
    return True


def infer_and_recover(image, descriptors):
    programs = read_programs(image, descriptors)
    nonempty = [p for p in programs if p['words']]
    if not nonempty:
        raise InvalidImage('not enough forge tokens to infer a map')
    first = nonempty[0]
    if first['base'] + 1 >= len(first['tokens']):
        raise InvalidImage('truncated forge program')
    head, pairs = first['tokens'][0] & 255, first['tokens'][2] & 255
    lit = first['tokens'][first['base']] & 255
    high = first['tokens'][first['base']+1] & 255
    store = first['tokens'][-1] & 255
    if len({head, pairs, lit, high, store}) != 5 or 0 in (head, pairs, lit, high, store):
        raise InvalidImage('ambiguous forge tags')
    observed = set()
    for p in programs:
        if p['tokens'][0] & 255 != head or p['tokens'][2] & 255 != pairs:
            raise InvalidImage('inconsistent forge tags')
        observed.update(token & 255 for token in p['tokens'][p['base']:])
    unknown = observed - {lit, high, store}
    # Upstream 0.29.0 used six fixed tags and exactly one MAD per word.
    # Accept only that complete grammar, including the cyclic pair index;
    # digest verification is still required before using recovered words.
    if (head, pairs, lit, high, store, unknown) == (1, 2, 3, 4, 6, {5}):
        tags = {'HEAD': 1, 'PAIRS': 2, 'LIT': 3, 'LIT_HI': 4,
                'MAD': 5, 'STORE': 6, 'ADD': 7, 'SWAP': 8}
        if not is_fixed_legacy(programs, tags):
            raise InvalidImage('invalid fixed-tag forge recipe')
        return programs, tags, recover(programs, tags)
    if len(unknown) != 3 or 0 in unknown or head in unknown or pairs in unknown:
        raise InvalidImage('insufficient or unsupported forge operations')
    candidates = []
    for mad, add, swap in permutations(sorted(unknown)):
        tags = {'HEAD': head, 'PAIRS': pairs, 'LIT': lit, 'LIT_HI': high,
                'STORE': store, 'MAD': mad, 'ADD': add, 'SWAP': swap}
        try:
            result = recover(programs, tags)
        except InvalidImage:
            continue
        candidates.append((tags, result))
    if len(candidates) != 1:
        raise InvalidImage('forge operation mapping is ambiguous or unsupported')
    return programs, candidates[0][0], candidates[0][1]


def open_masked(programs, sealed, keys, *, legacy_layout=None):
    """Undo the nominal code cipher and check each stored word digest.

    The resulting bytes remain position-masked and use a randomized field layout.
    Host/attestation effects and original VM execution are not evaluated.
    """
    if len(programs) != len(sealed) or any(len(words) != program['words'] for program, words in zip(programs, sealed)):
        raise InvalidImage('forge output count mismatch')
    box = sbox(*keys)
    sch = schedule(box, 13, 0, 0)
    all_words = []
    for pi, (program, words) in enumerate(zip(programs, sealed), 1):
        chain = (sch[3] % 65536 * 65537 + pi) % MOD
        masked, digest = [], 0
        for pos, word in enumerate(words, 1):
            mixed = decrypt_word((word - chain) % MOD, sch)
            counter = (pos * 40503 + 12345 + pi * 65521) % MOD
            opened = (mixed - counter) % MOD
            chain = ((chain % 65536)*65537 + opened) % MOD
            if legacy_layout is None:
                digest = (digest*31 + opened) % MOD
            else:
                from word_fields import unmask_legacy_word
                raw = unmask_legacy_word(opened, box, pi, legacy_layout)
                digest = (digest*31 + raw) % (1 << 24)
            masked.append(opened)
        if digest != program['stamp']:
            raise InvalidImage('forge word digest mismatch')
        all_words.append(masked)
    return all_words
