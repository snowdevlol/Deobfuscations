"""Static intermediate-data extraction for the recognized Luast v1.1.3 Level 2 layout.

This module does not execute Lua/Luau and does not claim to reconstruct source.
It emits a Lua table containing the shuffled constants and decoded opaque arrays
for a downstream bytecode/VM decompiler.
"""
from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass

from . import ast_nodes as A
from .analysis import apply_pool_shuffle
from .devirt import devirtualize
from .values import Builtin, NIL, UNDEF, UNKNOWN

MAX_AST_NODES = 1_000_000
MAX_POOL_ENTRIES = 100_000
MAX_STRING_BYTES = 2 * 1024 * 1024
MAX_BLOB_BYTES = 4 * 1024 * 1024
MAX_RENDER_BYTES = 8 * 1024 * 1024
LEVEL2_PROFILE = "luast-v1.1.3-level2-408-state-static-data"

# These three lengths are structural for the supplied 1.1.3 Level 2 sample:
# 408 x 15-byte records, 408 x 4-byte records, and 407 x 2-byte links.
_EXPECTED_BLOBS = {7650: 6120, 2040: 1632, 1020: 814}


@dataclass(frozen=True)
class DecodedBlob:
    pool_index: int
    encoded_length: int
    decoded: bytes


@dataclass(frozen=True)
class Level2Dump:
    constants: dict
    blobs: tuple[DecodedBlob, ...]
    state_count: int
    reachable_states: int
    shuffles: int
    profile: str = LEVEL2_PROFILE

    def render_lua(self) -> str:
        rows = [
            "-- LUAST v1.1.3 Level 2: STATIC DATA ONLY; NOT ORIGINAL SOURCE.",
            "-- Constant pool and opaque arrays are provided for a downstream decompiler.",
            "return {",
            f"  format = {_lua_string(b'luast-static-data-v1')},",
            f"  profile = {_lua_string(self.profile.encode('ascii'))},",
            "  source_recovered = false,",
            f"  state_count = {self.state_count},",
            f"  reachable_states = {self.reachable_states},",
            f"  pool_shuffles = {self.shuffles},",
            "  constant_pool = {",
        ]
        for index, value in sorted(self.constants.items()):
            kind, rendered = _render_value(value)
            rows.append(f"    [{index}] = {{ kind = {_lua_string(kind.encode('ascii'))}, value = {rendered} }},")
        rows.extend(["  },", "  decoded_arrays = {"])
        for ordinal, blob in enumerate(self.blobs, start=1):
            digest = hashlib.sha256(blob.decoded).hexdigest().encode("ascii")
            rows.extend([
                f"    [{ordinal}] = {{ pool_index = {blob.pool_index}, encoded_length = {blob.encoded_length},",
                f"      decoded_length = {len(blob.decoded)}, sha256 = {_lua_string(digest)},",
                f"      hex = {_lua_string(blob.decoded.hex().encode('ascii'))} }},",
            ])
        rows.extend(["  },", "}", ""])
        text = "\n".join(rows)
        if len(text.encode("utf-8")) > MAX_RENDER_BYTES:
            raise ValueError("static data dump exceeds output size limit")
        return text


def _lua_string(data: bytes) -> str:
    # Decimal escapes are fixed-width and safe for arbitrary bytes in Lua 5.1.
    return '"' + "".join(f"\\{byte:03d}" for byte in data) + '"'


def _render_value(value) -> tuple[str, str]:
    if value is NIL:
        return "nil", "nil"
    if value is UNKNOWN:
        return "unknown", "nil"
    if value is UNDEF:
        return "undefined", "nil"
    if isinstance(value, Builtin):
        return "builtin", _lua_string(value.name.encode("utf-8", "backslashreplace"))
    if isinstance(value, bytes):
        if len(value) > MAX_STRING_BYTES:
            raise ValueError("constant string exceeds size limit")
        return "bytes", _lua_string(value)
    if isinstance(value, bool):
        return "boolean", "true" if value else "false"
    if isinstance(value, int):
        return "integer", str(value)
    if isinstance(value, float):
        if math.isfinite(value):
            return "number", repr(value)
        tag = b"nan" if math.isnan(value) else (b"+inf" if value > 0 else b"-inf")
        return "special-number", _lua_string(tag)
    raise ValueError(f"unsupported constant type: {type(value).__name__}")


def _decode_custom_base85(text: bytes, alphabet: bytes, output_length: int) -> bytes:
    if len(alphabet) != 85 or len(set(alphabet)) != 85:
        raise ValueError("invalid custom Base85 alphabet")
    if len(text) > MAX_STRING_BYTES or len(text) % 5:
        raise ValueError("invalid custom Base85 input length")
    group_count = len(text) // 5
    if output_length < max(0, group_count * 4 - 3) or output_length > group_count * 4:
        raise ValueError("invalid decoded output length")
    if output_length > MAX_BLOB_BYTES:
        raise ValueError("decoded payload exceeds size limit")
    lookup = {ch: i for i, ch in enumerate(alphabet)}
    out = bytearray()
    for offset in range(0, len(text), 5):
        value = 0
        for ch in text[offset:offset + 5]:
            digit = lookup.get(ch)
            if digit is None:
                raise ValueError("custom Base85 data contains a character outside its alphabet")
            value = value * 85 + digit
        if value > 0xFFFFFFFF:
            raise ValueError("custom Base85 group overflows 32 bits")
        # The source writes each decoded word with buffer.writeu32 (little-endian).
        out.extend(value.to_bytes(4, "little"))
    return bytes(out[:output_length])


def extract_level2_constants(tree: A.Block) -> Level2Dump | None:
    """Recognize and dump the known Level 2 layout, otherwise return None."""
    nodes = list(A.walk(tree))
    if len(nodes) > MAX_AST_NODES:
        raise ValueError("AST node limit exceeded")

    try:
        program = devirtualize(tree)
    except RuntimeError:
        return None
    if len(program.consts) > MAX_POOL_ENTRIES:
        raise ValueError("constant pool limit exceeded")
    shuffles = apply_pool_shuffle(program)
    alpha_values = [v for v in program.consts.values()
                    if isinstance(v, bytes) and len(v) == 85 and len(set(v)) == 85]
    if len(alpha_values) != 1:
        return None
    alphabet = alpha_values[0]

    calls = []
    for node in nodes:
        if (isinstance(node, A.Call) and isinstance(node.func, A.Name)
                and node.func.name == "as" and len(node.args) == 2
                and isinstance(node.args[0], A.String)
                and isinstance(node.args[1], A.Number)):
            encoded = node.args[0].value
            length_value = node.args[1].value
            if isinstance(length_value, bool) or not float(length_value).is_integer():
                continue
            decoded_length = int(length_value)
            if len(encoded) in _EXPECTED_BLOBS:
                calls.append((encoded, decoded_length))

    if len(calls) != len(_EXPECTED_BLOBS):
        return None
    if {len(encoded): length for encoded, length in calls} != _EXPECTED_BLOBS:
        return None

    blobs = []
    for encoded, decoded_length in calls:
        decoded = _decode_custom_base85(encoded, alphabet, decoded_length)
        matches = [index for index, value in program.consts.items() if value == encoded]
        if len(matches) != 1:
            return None
        blobs.append(DecodedBlob(matches[0], len(encoded), decoded))

    # Validate structural record widths before labeling this as the Level 2
    # intermediate format; this validates the dump, not source equivalence.
    lengths = sorted(len(item.decoded) for item in blobs)
    if lengths != [814, 1632, 6120]:
        return None
    if 6120 % 15 or 1632 % 4 or 814 % 2:
        return None
    if len(program.states) != 410 or sum(1 for state in program.states.values() if state.reachable) != 407:
        return None
    if shuffles != 6:
        return None

    return Level2Dump(
        constants=dict(program.consts),
        blobs=tuple(blobs),
        state_count=len(program.states),
        reachable_states=sum(1 for state in program.states.values() if state.reachable),
        shuffles=shuffles,
    )
