#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
# Format and algorithms studied from Eatfuscator, commit 06e542b4e01e40c21dbb49f2ac9e062359664f0b.
"""Bounded static extraction of the pinned Eatfuscator sealed VM image.

This parses a restricted literal subset; it does not evaluate Lua. Checksums
only detect some corruptions and do not authenticate the source or image.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import zlib

import inspect_eat as outer

MAX_IMAGE = 4 * 1024 * 1024
MAX_PACKED = 512 * 1024
MAX_ENTRIES = 4096
MAX_CANDIDATES = 2048
STORAGE = b'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.+'
BOOT_SEED = 114689
P24 = 1 << 24
P32 = 1 << 32
PM = 8388593


class InvalidImage(outer.InvalidEnvelope):
    """A refused input.

    ``position`` and ``prototype`` describe where a bounded traversal stopped
    when the refusal came from instruction analysis. They are diagnostics only:
    they never turn a refusal into a partially accepted result.
    """
    position = None
    prototype = None


def unpack(blob, seed):
    if not blob or len(blob) % 4:
        raise InvalidImage('invalid storage blob length')
    a, b = 1 + 2 * (seed % 32), (seed // 32) % 64
    rev = {STORAGE[(d*a+b) % 64]: d for d in range(64)}
    run, out, word = (len(blob) * 7) % 64, bytearray(), 0
    for i, ch in enumerate(blob):
        if ch not in rev:
            raise InvalidImage('invalid storage character')
        word = word * 64 + (rev[ch] - run) % 64
        run = (run + ch) % 64
        if i % 4 == 3:
            out.extend(word.to_bytes(3, 'big'))
            word = 0
    return bytes(out)


def peel(encoded, layer):
    inv, a, step, swap, mul, salt = layer
    if not (1 <= inv <= 255 and 0 <= a <= 255 and 0 <= step <= 255 and swap in (0, 1)
            and 1 <= mul <= 255 and mul % 2 == 1 and inv * mul % 256 == 1
            and 0 <= salt < P24 and len(encoded) % 4 == 0):
        raise InvalidImage('invalid layer parameters')
    ka, kb = a * 65536 + step * 256 + mul, inv * 65536 + salt % 65536
    aa, bb, cc = ka % PM, kb % PM, salt % PM
    box = list(range(256))
    state = (aa + bb + cc) % PM or 1
    for i in range(255, 0, -1):
        state = (state*48271 + 1 + aa*(i+1) + bb*(i+7) + cc*(i+1)) % PM
        j = state % (i+1)
        box[i], box[j] = box[j], box[i]
    state = (box[0]*65521 + box[1]*4099 + box[2]*257 + box[3]*17 + 7*8191) % 2147483647 or 1
    left, right = [], []
    for _ in range(6):
        state = (state*40699+27183) % 2147483647
        left.append(box[state % 256]*256 + box[(state//256) % 256])
        state = (state*40699+27183) % 2147483647
        right.append(box[state % 256]*256 + box[(state//256) % 256])
    prev = left[0]*65536 + right[0]
    src = encoded[::-1] if swap else encoded
    result = bytearray()
    for i in range(0, len(src), 4):
        cipher = int.from_bytes(src[i:i+4], 'big')
        l, r = cipher >> 16, cipher & 65535
        for j in range(5, -1, -1):
            f = box[(l % 256 + left[j]) % 256]*256 + box[(l//256 + right[j]) % 256]
            l, r = (r-f) % 65536, l
        plain = ((l*65536 + r) - prev) % P32
        result.extend(plain.to_bytes(4, 'big'))
        prev = cipher
    return bytes(result)


# The generator masks some integer literals as (N+N) or (N-N). This parser
# accepts only that bounded grammar and never evaluates general expressions.
NUM = re.compile(rb'(?:0[xX][0-9a-fA-F]{1,14}|0[bB][01]{1,53}|[0-9]{1,16})')


class Literals:
    def __init__(self, data, pos):
        self.data, self.pos = data, pos

    def take(self, token):
        start = self.pos
        while self.pos < len(self.data) and self.data[self.pos] in b' \t\r\n' and self.pos - start < 128:
            self.pos += 1
        if not self.data.startswith(token, self.pos):
            raise InvalidImage('unsupported literal grammar')
        self.pos += len(token)

    def integer(self):
        start = self.pos
        while self.pos < len(self.data) and self.data[self.pos] in b' \t\r\n' and self.pos - start < 128:
            self.pos += 1
        parens = self.data.startswith(b'(', self.pos)
        if parens:
            self.pos += 1
        def number():
            match = NUM.match(self.data, self.pos)
            if not match:
                raise InvalidImage('expected integer literal')
            self.pos = match.end()
            text = match.group()
            return int(text, 16 if text.lower().startswith(b'0x') else 2 if text.lower().startswith(b'0b') else 10)
        value = number()
        if parens:
            if self.pos >= len(self.data) or self.data[self.pos] not in b'+-':
                raise InvalidImage('unsupported numeric expression')
            sign = self.data[self.pos]
            self.pos += 1
            rhs = number()
            value = value + rhs if sign == 43 else value - rhs
            self.take(b')')
        if not 0 <= value <= 2**53-1:
            raise InvalidImage('integer out of range')
        return value

    def blob(self):
        self.take(b'[')
        level = 0
        while self.pos < len(self.data) and self.data[self.pos] == 61 and level < 3:
            self.pos += 1
            level += 1
        if not 1 <= level <= 3:
            raise InvalidImage('unsupported blob delimiter')
        self.take(b'[')
        end = self.data.find(b']' + b'=' * level + b']', self.pos, self.pos + 360)
        if end < 0:
            raise InvalidImage('unterminated or oversized blob')
        blob = self.data[self.pos:end]
        self.pos = end + level + 2
        if not blob or len(blob) % 4 or any(ch not in STORAGE for ch in blob):
            raise InvalidImage('invalid blob')
        return blob

    def layers(self):
        self.take(b'{')
        layers = []
        while True:
            self.take(b'{')
            nums = []
            for i in range(6):
                if i:
                    self.take(b',')
                nums.append(self.integer())
            self.take(b'}')
            layers.append(nums)
            if len(layers) > 2:
                raise InvalidImage('too many layers')
            if self.data.startswith(b',', self.pos):
                self.take(b',')
                continue
            self.take(b'}')
            return layers


def bank_at(data, pos):
    p = Literals(data, pos)
    p.take(b'{')
    entries = {}
    while True:
        p.take(b'[')
        key = p.integer()
        p.take(b']'); p.take(b'='); p.take(b'{')
        blob = p.blob()
        p.take(b','); layers = p.layers(); p.take(b','); size = p.integer(); p.take(b'}')
        if key in entries or len(entries) >= MAX_ENTRIES:
            raise InvalidImage('duplicate or excessive bank entries')
        if not 1 <= size <= 256 or len(blob) != ((size + 11)//12)*16:
            raise InvalidImage('invalid chunk length')
        entries[key] = (blob, layers, size)
        if p.data.startswith(b',[', p.pos):
            p.take(b',')
            continue
        p.take(b'}'); p.take(b','); p.take(b'{')
        order = []
        while True:
            order.append(p.integer())
            if len(order) > MAX_ENTRIES:
                raise InvalidImage('too many chunks')
            if p.data.startswith(b',', p.pos):
                p.take(b',')
                continue
            p.take(b'}')
            break
        if len(set(order)) != len(order) or any(key not in entries for key in order):
            raise InvalidImage('invalid chunk order')
        return entries, order


def constants(loader):
    pattern = re.compile(rb'\{\},\[(={1,3})\[([A-Za-z0-9.+]{208,224})\]\1\],\{\}')
    found = []
    for match in pattern.finditer(loader):
        raw = unpack(match.group(2), BOOT_SEED)
        if len(raw) % 4:
            continue
        vals = [int.from_bytes(raw[i:i+4], 'big') for i in range(0, len(raw), 4)]
        if len(vals) not in (39, 42) or vals[7] != len(vals) or vals[23] != 0 or vals[35] != 254:
            continue
        if vals[:6] != [19968, 4096, 64, 128, 65536, P24] or any(x >= P24 for i, x in enumerate(vals) if i >= 6 and i not in (11, 12, 25)):
            continue
        mix = sum(v*(i+2) for i, v in enumerate(vals) if i != 10) % P24
        if mix != vals[10] or not (1 <= vals[8] <= MAX_PACKED and 1 <= vals[14] <= MAX_IMAGE):
            continue
        found.append(vals)
    if len(found) != 1:
        raise InvalidImage('expected exactly one recognized constants bank')
    return found[0]


def digest(data, key1, key2):
    result = [0] * 16
    k1, k2 = key1 % 8191, key2 % 4093
    mul, step, stride = 0x8001 + 2*(k2 % 4096), 3 + k1 % 11, 251-k1 % 7
    for i, byte in enumerate(data):
        w = i % 16
        result[w] = (result[w]*mul + byte*(2*w+step) + (i+1)%stride + k1*(w+2) + k2) % P24
    return result


def extract_image(loader):
    if not isinstance(loader, bytes) or len(loader) > outer.MAX_LOADER:
        raise InvalidImage('loader exceeds size limit')
    vals = constants(loader)
    banks = []
    for count, match in enumerate(re.finditer(rb'\{\[', loader), 1):
        if count > MAX_CANDIDATES:
            raise InvalidImage('too many bank candidates')
        try:
            entries, order = bank_at(loader, match.start())
            if len(order) == vals[13]:
                banks.append((entries, order))
        except InvalidImage:
            pass
    if len(banks) != 1:
        raise InvalidImage('expected exactly one supported chunk bank')
    entries, order = banks[0]
    packed = bytearray()
    for i, key in enumerate(order):
        blob, layers, size = entries[key]
        chunk = unpack(blob, vals[34])
        for layer in reversed(layers):
            chunk = peel(chunk, layer)
        if any(chunk[size:]):
            raise InvalidImage('nonzero chunk padding')
        chunk = chunk[:size]
        if i % 2:
            chunk = chunk[::-1]
        packed.extend(chunk)
        if len(packed) > MAX_PACKED:
            raise InvalidImage('compressed image exceeds limit')
    if len(packed) != vals[8] or sum((i+1)*v for i, v in enumerate(packed)) % P24 != vals[9]:
        raise InvalidImage('compressed image checksum mismatch')
    try:
        dec = zlib.decompressobj(-15)
        image = dec.decompress(packed, MAX_IMAGE+1)
    except zlib.error as e:
        raise InvalidImage('invalid image compression') from e
    if len(image) > MAX_IMAGE or dec.unconsumed_tail:
        raise InvalidImage('expanded image exceeds limit')
    if not dec.eof or dec.unused_data or len(image) != vals[14]:
        raise InvalidImage('incomplete image stream or wrong image length')
    if sum(b*vals[11]+vals[12] for b in image) % P24 != vals[15] or sum((i+1)*b for i,b in enumerate(image)) % P24 != vals[16]:
        raise InvalidImage('image checksum mismatch')
    d = digest(image, vals[12], vals[25])
    if d[0] != vals[28] or d[8] != vals[29]:
        raise InvalidImage('image digest mismatch')
    return image, {'classification': 'unverified-sealed-vm-image', 'image_bytes': len(image),
                   'image_sha256': hashlib.sha256(image).hexdigest(), 'compressed_bytes': len(packed),
                   'chunk_count': len(order), 'bank_entries': len(entries),
                   'header_permutation_code': vals[30], 'tag_permutation_code': vals[31],
                   'warning': 'Sealed VM image only; not source, disassembly, authenticated content, or verified behavior.'}


def main(argv=None):
    parser = argparse.ArgumentParser(description='Statically extract the pinned Eatfuscator sealed VM image (not source code).')
    parser.add_argument('input', help='outer artifact')
    parser.add_argument('-o', '--output', help='write untrusted sealed image bytes')
    parser.add_argument('--structure', action='store_true', help='parse bounded sealed prototype descriptors; no disassembly')
    parser.add_argument('--constants', action='store_true', help='include unverified decrypted constant byte candidates in base64')
    parser.add_argument('--profile', choices=('legacy', '0.51.1'), default='legacy', help='explicit assumed cipher/operand profile; not version detection')
    parser.add_argument('--words', action='store_true', help='include unverified forge words and position-masked VM words, not disassembly')
    parser.add_argument('--layout', help='explicit assumed field order as op,a,b,c byte positions, e.g. 0,1,2,3 (implies --words)')
    parser.add_argument('--infer-layout', action='store_true', help='report a heuristic loader-syntax layout candidate; does not select --layout or prove runtime behavior')
    parser.add_argument('--use-inferred-layout', action='store_true', help='use the unique heuristic loader-syntax layout candidate with --seed (unverified)')
    parser.add_argument('--dispatch-evidence', action='store_true', help='report unverified opcode comparisons and apparent equality-arm text; implies --infer-layout')
    parser.add_argument('--handler-evidence', action='store_true', help='report unverified arithmetic handler shapes, not an opcode map; implies --dispatch-evidence')
    parser.add_argument('--seed', help='explicit upstream unsigned 32-bit seed; requires --layout and produces an unverified candidate instruction listing')
    parser.add_argument('--search-small-seeds', action='store_true', help='search seeds 0 through 65535 and validate embedded key material; does not establish behavior')
    parser.add_argument('--search-seeds', type=int, metavar='N',
                        help='search seeds 0 through N-1 (65536..67108864) and validate embedded key material; slow, does not establish behavior')
    parser.add_argument('--cfg', action='store_true', help='include candidate normal-continuation graphs; requires --seed and --layout')
    parser.add_argument('--pseudo', action='store_true', help='output unverified Lua-like pseudocode instead of JSON; requires --seed and --layout and implies --constants')
    parser.add_argument('--source', action='store_true', help='strict source-like candidate for a small single-path subset; requires --seed and --layout')
    parser.add_argument('--optimize', action='store_true', help='with --source, run a conservative AST optimization pass on the candidate')
    parser.add_argument('--readable', action='store_true', help='with --source, preserve expressions and use short synthetic local names')
    parser.add_argument('--clean', action='store_true', help='with --pseudo, remove comments and unreferenced labels; warnings go to stderr')
    args = parser.parse_args(argv)
    try:
        seed = None
        if args.profile == '0.51.1':
            print('Warning: assuming 0.51.1 cipher and operand profile; version and behavior are not verified.', file=sys.stderr)
        if args.source and (args.pseudo or args.clean or args.cfg or args.dispatch_evidence or args.handler_evidence):
            raise InvalidImage('--source cannot be combined with --pseudo, --clean, --cfg or dispatch/handler evidence')
        if args.source and args.seed is None:
            raise InvalidImage('--source requires --seed and --layout')
        if args.optimize and not args.source:
            raise InvalidImage('--optimize requires --source')
        if args.readable and not args.source:
            raise InvalidImage('--readable requires --source')
        if args.readable and args.optimize:
            raise InvalidImage('--readable cannot be combined with --optimize')
        if args.clean and not args.pseudo:
            raise InvalidImage('--clean requires --pseudo')
        if args.cfg and args.seed is None:
            raise InvalidImage('--cfg requires --seed and --layout')
        if args.pseudo and args.seed is None:
            raise InvalidImage('--pseudo requires --seed and --layout')
        if args.use_inferred_layout and (args.seed is None or args.layout is not None):
            raise InvalidImage('--use-inferred-layout requires --seed and cannot be combined with --layout')
        if args.seed is not None:
            if not re.fullmatch(r'(?:0|[1-9][0-9]{0,9})', args.seed) or int(args.seed) > 0xffffffff:
                raise InvalidImage('seed must be a decimal unsigned 32-bit integer')
            if args.layout is None and not args.use_inferred_layout:
                raise InvalidImage('--seed requires --layout or --use-inferred-layout')
            seed = int(args.seed)
        source = Path(args.input)
        if args.output and source.resolve() == Path(args.output).resolve():
            raise InvalidImage('input and output must differ')
        with source.open('rb') as f:
            data = f.read(outer.MAX_INPUT + 1)
        loader, outer_info = outer.extract(data)
        image, info = extract_image(loader)
        info['input_sha256'] = outer_info['input_sha256']
        if args.search_small_seeds or args.search_seeds is not None:
            if args.seed is not None or args.source or args.pseudo or args.output:
                raise InvalidImage('seed search is for JSON inspection without --seed or output modes')
            if args.search_seeds is not None and not 65536 <= args.search_seeds <= 1 << 26:
                raise InvalidImage('--search-seeds must be between 65536 and 67108864')
            from seed_profile import find_seed_range, find_small_seed
            limit = args.search_seeds
            if limit is None:
                found = find_small_seed(constants(loader))
                limit = 65536
            else:
                found = find_seed_range(constants(loader), 0, limit)
            info['small_seed_search'] = {'start': 0, 'end_exclusive': limit, 'seed': found,
                'warning': 'A matching seed is consistent with embedded key material, not proof of runtime dispatch or behavior. A null result does not rule out other seeds outside this range.'}
        if args.infer_layout or args.dispatch_evidence or args.handler_evidence or args.use_inferred_layout:
            from loader_profile import infer_layout
            info['loader_layout_candidate'] = infer_layout(loader, include_dispatch=args.dispatch_evidence,
                                                          include_handler_evidence=args.handler_evidence, profile=args.profile)
            if args.use_inferred_layout:
                args.layout = ','.join(map(str, info['loader_layout_candidate']['layout']))
                print('Warning: using heuristic loader-syntax layout; it is not verified runtime behavior.', file=sys.stderr)
        if args.structure or args.constants or args.words or args.layout is not None:
            from image_structure import inspect_structure
            vals = constants(loader) if args.constants or args.words or args.layout is not None else None
            keys = (vals[12], vals[25], vals[27]) if args.constants or args.pseudo or args.source else None
            if seed is not None:
                from seed_profile import check_seed
                check_seed(seed, vals)
            info['structure'] = inspect_structure(image, info['header_permutation_code'], info['tag_permutation_code'], constant_keys=keys, cipher_profile=args.profile)
            if args.profile != 'legacy':
                info['assumed_cipher_profile'] = args.profile
            if args.words or args.layout is not None:
                from forge import infer_and_recover, is_fixed_legacy, open_masked
                programs, mapping, sealed = infer_and_recover(image, info['structure']['prototypes'])
                legacy = is_fixed_legacy(programs, mapping)
                legacy_layout = None
                if legacy:
                    if args.layout is None or not re.fullmatch(r'[0-3],[0-3],[0-3],[0-3]', args.layout):
                        raise InvalidImage('fixed-tag forge requires an explicit field layout')
                    legacy_layout = [int(v) for v in args.layout.split(',')]
                masked = open_masked(programs, sealed, (vals[12], vals[25], vals[24]), legacy_layout=legacy_layout)
                info['forge'] = {'classification': 'unverified-inferred-forge-map', 'tags': mapping,
                                 'warning': 'Inferred from the pinned recipe grammar, not proven runtime dispatch; the VM words remain position-masked and field layout/opcodes are unknown.'}
                for row, sealed_words, masked_words in zip(info['structure']['prototypes'], sealed, masked):
                    row['sealed_words'] = [f'{word:08x}' for word in sealed_words]
                    row['position_masked_words'] = [f'{word:08x}' for word in masked_words]
                if args.layout is not None:
                    from word_fields import unmask, unmask_legacy
                    if not re.fullmatch(r'[0-3],[0-3],[0-3],[0-3]', args.layout):
                        raise InvalidImage('invalid field layout; provide op,a,b,c as four comma-separated byte positions')
                    layout = [int(v) for v in args.layout.split(',')]
                    if seed is not None and sum(map(len, masked)) > 40000:
                        raise InvalidImage('candidate instruction listing exceeds 40000 words')
                    if legacy and args.profile != 'legacy':
                        raise InvalidImage('fixed legacy forge cannot use the 0.51.1 operand profile')
                    raw = (unmask_legacy(masked, (vals[12], vals[25], vals[24]), layout) if legacy else
                           unmask(masked, (vals[12], vals[25], vals[24]), layout, profile=args.profile))
                    info['forge']['assumed_field_layout'] = layout
                    info['forge']['layout_warning'] = (('Heuristic loader-syntax layout' if args.use_inferred_layout else 'User-supplied layout') +
                        ' is not verified by the word digest. Raw words and randomized opcode bytes are unverified candidates, not disassembly.')
                    for row, words in zip(info['structure']['prototypes'], raw):
                        row['assumed_raw_words'] = [f'{word:08x}' for word in words]
                    if seed is not None:
                        from seed_profile import opcode_map, candidate_listing
                        opcodes = opcode_map(seed)
                        reverse = {number: name for name, number in opcodes.items()}
                        info['seed_analysis'] = {'classification': 'unverified-seed-derived-instructions',
                            'seed': seed, 'seed_consistent_with_embedded_keys': True,
                            'warning': 'Seed-derived mapping and assumed layout are candidates only. Key consistency does not authenticate the loader or prove dispatch, reachability, source, or behavior; decoys may be present.'}
                        for row, words in zip(info['structure']['prototypes'], raw):
                            row['instruction_candidates'] = candidate_listing(words, layout, reverse)
                            if args.cfg:
                                from candidate_flow import analyze
                                row['candidate_control_flow'] = analyze(row['instruction_candidates'])
        if args.source:
            from source_recovery import render
            result = render(info['structure']['prototypes'])
            if args.optimize:
                try:
                    from semantic_reconstruction import optimize
                    result, reason = optimize(result)
                    if reason:
                        print(f'Warning: AST optimization skipped ({reason}); original candidate retained.', file=sys.stderr)
                except ImportError:
                    print('Warning: AST parser unavailable; original candidate retained.', file=sys.stderr)
            if args.readable:
                try:
                    from readable_source import readable
                    result, reason = readable(result)
                    if reason:
                        print(f'Warning: AST readability pass skipped ({reason}); original candidate retained.', file=sys.stderr)
                except ImportError:
                    print('Warning: AST parser unavailable; original candidate retained.', file=sys.stderr)
                # This is the renderer's final root-level zero-result return,
                # not a user-supplied source file. Falling off the chunk has
                # the same zero-result semantics, including when formatting
                # had to skip an unsupported closure.
                if result.endswith('\nreturn\n'):
                    result = result[:-len('return\n')]
            # Enforce comment-free delivery even if a later presentation pass
            # changes; never execute or claim to validate the candidate.
            from cleaner import strip_comments, CleanError
            try:
                result = strip_comments(result.encode('utf-8'))[0].decode('utf-8')
            except CleanError as error:
                raise InvalidImage(f'source cleaner refused output: {error}') from error
            print('Warning: unverified source-like candidate, not the original or proven equivalent. Assumes seed, layout, nominal VM globals and normal flow; unlifted prototypes are omitted.', file=sys.stderr)
        elif args.pseudo:
            from pseudo_source import render
            result = render(info['structure']['prototypes'], clean=args.clean)
            if args.clean:
                print('Warning: unverified, non-executable pseudocode; not original source. Unknown code and control flow may be omitted or unresolved.', file=sys.stderr)
        else:
            result = json.dumps(info, indent=2) + '\n'
        if args.output:
            outer.atomic_write(args.output, image)
        sys.stdout.write(result)
        return 0
    except (OSError, outer.InvalidEnvelope) as e:
        print(f'Eatfuscator image extraction failed: {e}', file=sys.stderr)
        # Bounded analysis refusals also report where they stopped. This is a
        # location for the refusal, not a partially accepted result.
        position = getattr(e, 'position', None)
        if type(position) is int:
            prototype = getattr(e, 'prototype', None)
            where = f'prototype {prototype}, ' if type(prototype) is int else ''
            print(f'Eatfuscator analysis stopped at {where}candidate position {position}.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
