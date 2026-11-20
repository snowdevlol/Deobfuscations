"""Static ExVM vault/prototype recovery for the inspected serializer version.

The KVM key is a *candidate*: we recognize the serializer's phase-0 constant
layout rather than execute input Lua or infer arbitrary KVM semantics. Framing,
checksums, metadata, mirrored KVM constants and vault structure are checked,
but signatures, control flow and equivalence are not established.
"""
from dataclasses import dataclass
from luaparser import astnodes as N
from exfuscator import _parse, _walk, Unsupported, MAX_INPUT
from discover import discover_transport
from exvm_transport import (MOD31, MASK32, MAX_DATA, checksum, decode_blob,
                            split_sections, verify_sections, decrypt_section)
from transport import InvalidData, unpack

ENV_FOLD = 2077102179


class Reader:
    def __init__(self, data):
        self.data, self.pos = data, 0

    def take(self, count):
        if count < 0 or count > len(self.data) - self.pos:
            raise InvalidData('truncated data')
        old = self.pos
        self.pos += count
        return self.data[old:self.pos]

    def uint(self, n):
        return int.from_bytes(self.take(n), 'big')


@dataclass(frozen=True)
class Prototype:
    index: int
    section: int
    key: int
    checksum: int
    pre_veil: int
    data: bytes


@dataclass(frozen=True)
class Vault:
    key: int
    entry: int
    flush: int
    pool_section: int
    pool_delta: int
    prototypes: tuple[Prototype, ...]
    mirrored_kvm: int
    kvm_constants: tuple


def _stream(payload, key, build):
    states = [key, build.mix(key, 707)]
    out = bytearray()
    for i, b in enumerate(payload):
        j = i & 1
        states[j] = build.step(states[j])
        out.append(b ^ (states[j] & 255))
    return bytes(out)


def _kvm_constants(data):
    r = Reader(data)
    if r.uint(2) != 5:
        raise InvalidData('unsupported KVM program count')
    width = r.uint(1)
    if width not in (5, 6, 7):
        raise InvalidData('unsupported KVM width')
    programs = []
    for _ in range(5):
        count, nc, regs, key = r.uint(2), r.uint(2), r.uint(1), r.uint(4)
        if not 1 <= count <= 1000 or not 1 <= nc <= 128 or not 8 <= regs <= 15 or not 1 <= key < MOD31:
            raise InvalidData('invalid KVM header')
        constants = tuple(r.uint(4) for _ in range(nc))
        if constants[:2] != (MOD31, MOD31 - 1):
            raise InvalidData('unsupported KVM constants')
        r.take(count * width)
        programs.append(constants)
    if r.pos != len(data):
        raise InvalidData('trailing KVM data')
    return tuple(programs)


def _candidate_kvms(tree, transport):
    seen = set()
    candidates = []
    for call in _walk(tree):
        if (not isinstance(call, N.Call) or not isinstance(call.func, N.Name)
                or call.func.id != transport.decoder or len(call.args) != 1
                or not isinstance(call.args[0], N.String)):
            continue
        encoded = call.args[0].s
        if not 100 <= len(encoded) <= 16384 or encoded in seen:
            continue
        seen.add(encoded)
        try:
            blob = decode_blob(encoded, transport.build_seed, transport.build)
            frames = split_sections(blob, transport.blob_salt, transport.build)
            if len(frames) != 3:
                continue
            for i, frame in enumerate(frames, 1):
                salt = (transport.blob_salt + i * transport.check.section_multiplier) & MASK32
                if checksum(frame.payload, salt, transport.check) != frame.encoded_checksum:
                    raise InvalidData('KVM checksum')
            initial = (transport.blob_salt + transport.build_seed + ENV_FOLD) % MOD31 or MOD31 - 1
            for i, frame in enumerate(frames, 1):
                key = transport.build.mix(initial, i * 2 + 9)
                try:
                    programs = _kvm_constants(_stream(frame.payload, key, transport.build))
                except InvalidData:
                    continue
                candidates.append(programs)
        except InvalidData:
            continue
    return candidates


def recover_vault(tree, transport):
    """Recover a vault and unpack prototypes using bounded static formulas.

    This is version-specific and does not execute the KVM or authenticate it.
    Require two separately framed KVM copies with identical constant sets.
    """
    kvms = _candidate_kvms(tree, transport)
    pairs = []
    for i, programs in enumerate(kvms):
        for other in kvms[i + 1:]:
            if programs != other:
                continue
            for cs in programs:
                if len(cs) >= 8 and cs[5:7] == (ENV_FOLD, 3):
                    pairs.append((cs, programs))
    if len({pair[0] for pair in pairs}) != 1:
        raise Unsupported('UNRESOLVED: no unique mirrored KVM phase-0 candidate')
    cs, kvm_programs = pairs[0]
    salt, seed = transport.blob_salt, transport.build_seed
    vault_key = (salt * cs[2] + seed * cs[3] + cs[4] + ENV_FOLD) % MOD31 or MOD31 - 1
    try:
        checks = verify_sections(transport.sections, salt, transport.check)
        meta = decrypt_section(transport.sections[0].payload, vault_key, vault_key, transport.build)
        r = Reader(meta)
        count, entry, nprotos, flush, digest = (r.uint(4) for _ in range(5))
        if (r.pos != len(meta) or count != len(transport.sections)
                or not 1 <= nprotos <= 4096 or entry >= nprotos or not 1 <= flush <= 1000000
                or digest != checksum(transport.blob[28:], salt, transport.check)):
            raise InvalidData('metadata mismatch')
        vault_stream_key = (vault_key + checks[-2]) % MOD31 or MOD31 - 1
        v = Reader(decrypt_section(transport.sections[-1].payload, vault_stream_key, vault_key, transport.build))
        if v.uint(2) != nprotos:
            raise InvalidData('vault count mismatch')
        delta = [v.uint(4) for _ in range(nprotos)]
        pool_delta, pool_pos = v.uint(4), v.uint(2)
        positions = [v.uint(2) for _ in range(nprotos)]
        pchecks = [v.uint(4) for _ in range(nprotos)]
        veils = [v.uint(1) for _ in range(nprotos)]
        if (v.pos != len(v.data) or not 2 <= pool_pos < count
                or len(set(positions)) != nprotos or pool_pos in positions
                or any(pos < 2 or pos >= count for pos in positions)
                or any(x > 2 for x in veils)):
            raise InvalidData('vault contents invalid')
        anchor = (salt + 3 * seed) % MOD31 or MOD31 - 1
        protos = []
        total_unpacked = 0
        for i, pos in enumerate(positions):
            previous = anchor if pos == 2 else checks[pos - 2]
            base = (seed + i * transport.build.mix_multiplier) % MOD31 or MOD31 - 1
            key = (base + delta[i] + previous) % MOD31 or MOD31 - 1
            data = decrypt_section(transport.sections[pos - 1].payload, key, vault_key, transport.build)
            data = unpack(data, max_size=MAX_DATA)
            total_unpacked += len(data)
            if total_unpacked > 16 * 1024 * 1024:
                raise InvalidData('total prototype size limit')
            protos.append(Prototype(i, pos, key, pchecks[i], veils[i], data))
        return Vault(vault_key, entry, flush, pool_pos, pool_delta, tuple(protos), sum(x == kvm_programs for x in kvms), kvm_programs)
    except InvalidData as exc:
        raise Unsupported('UNRESOLVED: metadata, vault, or prototype validation failed') from exc


def recover(text):
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_INPUT:
        raise Unsupported('source limit')
    try:
        tree = _parse(text)
        transport = discover_transport(text, tree=tree)
        return transport, recover_vault(tree, transport)
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('UNRESOLVED: unsupported VM wrapper') from exc
