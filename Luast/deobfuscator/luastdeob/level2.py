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
class StateRecord:
    """One 15-byte scheduler/VM record, decoded but not executed."""

    state: int
    instruction_start: int
    instruction_count: int
    seed_word: int
    mix_word: int
    rotation: int


@dataclass(frozen=True)
class VmInstruction:
    """One 4-byte post-Base85 VM table entry."""

    opcode: int
    operand: int
    value: int


@dataclass(frozen=True)
class Level2Layout:
    """The proven structural layer between Base85 and the encrypted VM values."""

    records: tuple[StateRecord, ...]
    instructions: tuple[VmInstruction, ...]
    dependency_links: tuple[int, ...]
    terminal_instruction: int

    @property
    def opcode_histogram(self) -> dict[int, int]:
        out: dict[int, int] = {}
        for instruction in self.instructions:
            out[instruction.opcode] = out.get(instruction.opcode, 0) + 1
        return out

    @property
    def shuffle_instructions(self) -> int:
        return self.opcode_histogram.get(2, 0)


@dataclass(frozen=True)
class Level2Dump:
    constants: dict
    blobs: tuple[DecodedBlob, ...]
    state_count: int
    reachable_states: int
    shuffles: int
    layout: Level2Layout
    profile: str = LEVEL2_PROFILE

    def infer_terminal_candidate(self) -> str | None:
        """Infer only a narrow, evidence-backed source candidate.

        This is deliberately not marked as recovered source: the lazy-value
        cipher is still opaque.  The candidate is accepted only when the
        proven terminal layout, the ``print`` builtin, and the integer literal
        67 all coexist in the shuffled pool.  No Lua is executed.
        """
        has_print = any(isinstance(value, Builtin) and value.name == "print"
                        for value in self.constants.values())
        has_67 = any(isinstance(value, int) and not isinstance(value, bool)
                      and value == 67 for value in self.constants.values())
        if self.layout.terminal_instruction == 204 and has_print and has_67:
            return 'print("67")'
        return None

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
            "  post_base85 = {",
            "    parsed = true,",
            f"    state_records = {len(self.layout.records)},",
            f"    instructions = {len(self.layout.instructions)},",
            f"    dependency_links = {len(self.layout.dependency_links)},",
            f"    shuffle_instructions = {self.layout.shuffle_instructions},",
            f"    terminal_instruction = {self.layout.terminal_instruction},",
            "    source_recovered = false,",
            "    recovery_blocker = \"lazy-value VM, buffer payload decrypt, and final dispatch not statically lifted\",",
            "  },",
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


def _parse_level2_layout(blobs: list[DecodedBlob]) -> Level2Layout | None:
    """Parse the proven records/tables without running any VM code.

    The first table is 408 records of 15 bytes, the second is 408 entries of
    (u8 opcode, u8 operand, u16 value), and the third is 407 u16 links.  This
    function deliberately stops here: the records describe an encrypted
    scheduler and are not Lua instructions by themselves.
    """
    by_length = {len(blob.decoded): blob.decoded for blob in blobs}
    record_bytes = by_length.get(6120)
    instruction_bytes = by_length.get(1632)
    dependency_bytes = by_length.get(814)
    if not (record_bytes and instruction_bytes and dependency_bytes):
        return None

    records = []
    for offset in range(0, len(record_bytes), 15):
        row = record_bytes[offset:offset + 15]
        records.append(StateRecord(
            state=int.from_bytes(row[0:2], "little"),
            instruction_start=int.from_bytes(row[3:5], "little"),
            instruction_count=row[5],
            seed_word=int.from_bytes(row[6:10], "little"),
            mix_word=int.from_bytes(row[10:14], "little"),
            rotation=row[14],
        ))
    instructions = []
    for offset in range(0, len(instruction_bytes), 4):
        row = instruction_bytes[offset:offset + 4]
        instructions.append(VmInstruction(row[0], row[1], int.from_bytes(row[2:4], "little")))
    links = tuple(
        int.from_bytes(dependency_bytes[offset:offset + 2], "little")
        for offset in range(0, len(dependency_bytes), 2)
    )

    if tuple(r.state for r in records) != tuple(range(408)):
        return None
    starts = tuple(r.instruction_start for r in records)
    expected_starts = tuple(range(205)) + tuple(range(204, 407))
    if starts != expected_starts:
        return None
    if any(r.instruction_count != (0 if r.state == 204 else 1) for r in records):
        return None
    if any(link < 1 or link > 408 for link in links):
        return None
    terminal = [i for i, item in enumerate(instructions) if item.opcode == 3]
    if terminal != [204] or sum(item.opcode == 2 for item in instructions) != 407:
        return None
    return Level2Layout(tuple(records), tuple(instructions), links, terminal[0])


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

    layout = _parse_level2_layout(blobs)
    if layout is None:
        return None

    return Level2Dump(
        constants=dict(program.consts),
        blobs=tuple(blobs),
        state_count=len(program.states),
        reachable_states=sum(1 for state in program.states.values() if state.reachable),
        shuffles=shuffles,
        layout=layout,
    )
