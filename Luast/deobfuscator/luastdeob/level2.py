"""Static intermediate-data extraction for the recognized Luast v1.1.3 Level 2 layout.

This module does not execute Lua/Luau and does not claim to reconstruct source.
It emits a Lua table containing the shuffled constants and decoded opaque arrays
for diagnostic inspection; they are not identified bytecode.
"""
from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass

from . import ast_nodes as A
from .analysis import apply_pool_shuffle
from .devirt import (build_consts, devirtualize, extract_prelude, find_const_table,
                     find_dispatcher, resolve_state_body)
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
    # The older API used "state" for operation_start and "instruction_*"
    # for dependency_start/count. Keep those fields for compatibility, but
    # expose their actual meaning and retain the previously ignored byte 2.
    operation_count: int = 1

    @property
    def operation_start(self) -> int:
        return self.state

    @property
    def dependency_start(self) -> int:
        return self.instruction_start

    @property
    def dependency_count(self) -> int:
        return self.instruction_count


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
    pool_snapshot: str = "post-shuffle"

    def render_readable_constants(self) -> str:
        """Render bounded pool values, not claims about the original program."""
        from .printer import quote

        rows = []
        omitted = 0
        sum_bytes = 0
        encoded_blobs = {blob.pool_index for blob in self.blobs}
        for index, value in sorted(self.constants.items()):
            kind = None
            rendered = None
            if isinstance(value, bytes):
                # Encoded data/alphabet and non-text bytes are not source strings.
                if (index not in encoded_blobs and len(value) <= 256
                        and not (len(value) == 85 and len(set(value)) == 85)
                        and all(32 <= byte <= 126 for byte in value)):
                    kind, rendered = "string", quote(value)
            elif isinstance(value, Builtin):
                name = value.name.encode("utf-8")
                if len(name) <= 256 and all(32 <= byte <= 126 for byte in name):
                    kind, rendered = "builtin-reference", quote(name)
            elif isinstance(value, bool):
                kind, rendered = "boolean", "true" if value else "false"
            elif isinstance(value, (int, float)) and (not isinstance(value, float) or math.isfinite(value)):
                kind, rendered = "number", str(value)
            if kind is None:
                omitted += 1
                continue
            row = f'    [{index}] = {{ kind = "{kind}", value = {rendered} }},'
            # Cap the result independently of the caller's output limit.
            if sum_bytes + len(row) + 1 > 256 * 1024:
                omitted += 1
                continue
            rows.append(row)
            sum_bytes += len(row) + 1
        return "\n".join([
            "-- Static Luast data dump; this is NOT reconstructed source.",
            "-- Pool values may belong to the obfuscator and are not proven program behavior.",
            "-- Pool snapshot may not reflect later runtime mutations.",
            "-- Opaque, non-text, unsupported, or excess values are omitted.",
            "return {",
            "  source_recovered = false,",
            f"  pool_snapshot = {quote(self.pool_snapshot.encode('ascii'))},",
            f"  pool_entries = {len(self.constants)},",
            f"  omitted_entries = {omitted},",
            "  constants = {",
            *rows,
            "  },",
            "}",
            "",
        ])

    def render_lua(self) -> str:
        rows = [
            "-- LUAST v1.1.3 Level 2: STATIC DATA ONLY; NOT ORIGINAL SOURCE.",
            "-- Constant pool and opaque arrays are provided for diagnostic inspection only.",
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
            operation_count=row[2],
        ))
    instructions = []
    for offset in range(0, len(instruction_bytes), 4):
        row = instruction_bytes[offset:offset + 4]
        instructions.append(VmInstruction(row[0], row[1], int.from_bytes(row[2:4], "little")))
    links = tuple(
        int.from_bytes(dependency_bytes[offset:offset + 2], "little")
        for offset in range(0, len(dependency_bytes), 2)
    )

    if (tuple(r.operation_start for r in records) != tuple(range(408))
            or any(r.operation_count != 1 for r in records)):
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
    nodes = []
    for node in A.walk(tree):
        if len(nodes) >= MAX_AST_NODES:
            raise ValueError("AST node limit exceeded")
        nodes.append(node)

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


def _guarded_entry_pool(tree: A.Block):
    """Replay only a proven straight-line entry shuffle, never a VM path.

    This handles a dispatcher with a false initial guard, but makes no
    assumption that the guard stays false on later iterations.
    """
    found = find_const_table(tree)
    disp = find_dispatcher(tree)
    if not found or not disp:
        return None
    pool_name, table, table_stmt = found
    wh, state_var, remap, body = disp
    if remap is not None or len(body) != 1 or not isinstance(body[0], A.If):
        return None
    first_condition = body[0].branches[0][0]
    if not isinstance(first_condition, A.Name) or first_condition.name == state_var:
        return None
    guard = first_condition.name
    loop_index = next((i for i, st in enumerate(tree.stmts) if st is wh), -1)
    if loop_index < 2:
        return None
    guard_set, entry_set = tree.stmts[loop_index - 2:loop_index]

    def simple_assignment(st, name, cls):
        return (isinstance(st, A.Assign) and len(st.targets) == len(st.values) == 1
                and isinstance(st.targets[0], A.Name) and st.targets[0].name == name
                and isinstance(st.values[0], cls))

    if not simple_assignment(guard_set, guard, A.FalseLit) or not simple_assignment(entry_set, state_var, A.Number):
        return None
    if not any(isinstance(st, A.LocalAssign) and guard in st.names
               for st in tree.stmts[:loop_index - 2]):
        return None
    # Prove the prelude after pool allocation cannot call arbitrary functions,
    # leak an alias, or trigger an indexed write through an unknown metatable.
    table_index = next((i for i, st in enumerate(tree.stmts) if st is table_stmt), -1)
    if table_index < 0 or table_index >= loop_index:
        return None
    locals_seen = set()
    fresh_tables = set()
    for st in tree.stmts[:table_index]:
        used = {n.name for n in A.walk(st) if isinstance(n, A.Name)}
        fresh_tables.difference_update(used)
        if isinstance(st, A.LocalAssign):
            for name in st.names:
                locals_seen.add(name)
                fresh_tables.discard(name)
            if (len(st.names) == len(st.values) == 1 and isinstance(st.values[0], A.Table)
                    and not st.values[0].array_items and not st.values[0].hash_items):
                fresh_tables.add(st.names[0])
        elif isinstance(st, A.FunctionStat) and st.is_local and isinstance(st.target, A.Name):
            locals_seen.add(st.target.name)
    if pool_name not in locals_seen and not isinstance(table_stmt, A.LocalAssign):
        return None
    locals_seen.add(pool_name)

    def harmless_value(node):
        if isinstance(node, (A.Nil, A.TrueLit, A.FalseLit, A.Number, A.String, A.Function)):
            return True
        if isinstance(node, A.Table):
            return (all(harmless_value(v) for v in node.array_items)
                    and all(harmless_value(k) and harmless_value(v) for k, v in node.hash_items))
        return False

    for st in tree.stmts[table_index + 1:loop_index]:
        if isinstance(st, A.LocalAssign):
            if pool_name in st.names or not all(harmless_value(v) for v in st.values):
                return None
            locals_seen.update(st.names)
            fresh_tables.difference_update(st.names)
        elif isinstance(st, A.Assign):
            if not all(harmless_value(v) for v in st.values):
                return None
            for target in st.targets:
                if isinstance(target, A.Name) and target.name in locals_seen and target.name != pool_name:
                    fresh_tables.discard(target.name)
                elif (isinstance(target, A.Index) and isinstance(target.obj, A.Name)
                      and target.obj.name in fresh_tables and isinstance(target.key, A.Number)):
                    pass
                else:
                    return None
        elif isinstance(st, A.FunctionStat) and st.is_local and isinstance(st.target, A.Name):
            if st.target.name == pool_name:
                return None
            locals_seen.add(st.target.name)
            fresh_tables.discard(st.target.name)
        else:
            return None
    entry = entry_set.values[0].value
    if isinstance(entry, bool) or not isinstance(entry, (int, float)) or not float(entry).is_integer():
        return None
    # Only the outermost guard is known false at entry. Do not assume it
    # remains false inside the selected branch or in later iterations.
    outer = body[0]
    remaining = A.If(outer.branches[1:], outer.orelse, line=outer.line)
    resolved = resolve_state_body([remaining], state_var, int(entry))
    if not resolved or not isinstance(resolved[0], A.LocalAssign):
        return None
    alias_decl = resolved[0]
    if (len(alias_decl.names) != 1 or len(alias_decl.values) != 1
            or not isinstance(alias_decl.values[0], A.Name)
            or alias_decl.values[0].name != pool_name):
        return None
    alias = alias_decl.names[0]
    if len(table.array_items) > MAX_POOL_ENTRIES:
        raise ValueError("constant pool limit exceeded")
    constants = build_consts(table, extract_prelude(tree))

    def pool_index(expr):
        if (not isinstance(expr, A.Index) or not isinstance(expr.obj, A.Name)
                or expr.obj.name != alias or not isinstance(expr.key, A.Number)):
            return None
        v = expr.key.value
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not float(v).is_integer():
            return None
        index = int(v)
        return index if 1 <= index <= len(constants) else None

    shuffles = 0
    for st in resolved[1:]:
        if not isinstance(st, A.Assign) or len(st.targets) < 2 or len(st.targets) != len(st.values):
            break
        targets = [pool_index(e) for e in st.targets]
        sources = [pool_index(e) for e in st.values]
        if (None in targets or None in sources or len(set(targets)) != len(targets)
                or set(targets) != set(sources) or len(set(sources)) != len(sources)):
            return None
        old = [constants[index] for index in sources]
        for index, value in zip(targets, old):
            constants[index] = value
        shuffles += 1
    if not shuffles:
        return None
    return constants, shuffles


def extract_guarded_level2_entry(tree: A.Block) -> Level2Dump | None:
    """Recognize the generic record format; expose only the entry pool snapshot."""
    entry = _guarded_entry_pool(tree)
    if entry is None:
        return None
    constants, shuffles = entry
    alphabets = [v for v in constants.values()
                 if isinstance(v, bytes) and len(v) == 85 and len(set(v)) == 85]
    if len(alphabets) != 1:
        return None
    alphabet = alphabets[0]
    calls = []
    for node in A.walk(tree):
        if (isinstance(node, A.Call) and isinstance(node.func, A.Name)
                and len(node.args) == 2 and isinstance(node.args[0], A.String)
                and isinstance(node.args[1], A.Number)):
            encoded, size = node.args[0].value, node.args[1].value
            if (isinstance(size, (int, float)) and not isinstance(size, bool)
                    and math.isfinite(size) and int(size) == size and size > 0
                    and len(encoded) >= 5 and len(encoded) % 5 == 0
                    and (len(encoded) // 5 * 4 - 3) <= size <= len(encoded) // 5 * 4):
                calls.append((node.func.name, encoded, int(size)))
    if len(calls) != 3 or len({name for name, _, _ in calls}) != 1:
        return None
    by_size = {size: (encoded, name) for name, encoded, size in calls}
    if len(by_size) != 3:
        return None
    count_candidates = [size // 15 for size in by_size if size % 15 == 0
                        and size // 15 >= 2 and (size // 15) * 4 in by_size
                        and (size // 15 - 1) * 2 in by_size]
    if len(count_candidates) != 1:
        return None
    count = count_candidates[0]
    blobs = []
    for size in (count * 15, count * 4, (count - 1) * 2):
        encoded, _ = by_size[size]
        matches = [i for i, value in constants.items() if value == encoded]
        if len(matches) != 1:
            return None
        try:
            decoded = _decode_custom_base85(encoded, alphabet, size)
        except ValueError:
            return None
        blobs.append(DecodedBlob(matches[0], len(encoded), decoded))
    layout = _parse_variable_level2_layout(blobs, count)
    if layout is None:
        return None
    return Level2Dump(constants, tuple(blobs), 0, 0, shuffles, layout,
                      profile="luast-v1.1.3-level2-guarded-entry",
                      pool_snapshot="entry-prefix")


def _parse_variable_level2_layout(blobs: list[DecodedBlob], count: int) -> Level2Layout | None:
    record_bytes, instruction_bytes, dependency_bytes = (blob.decoded for blob in blobs)
    records = tuple(StateRecord(
        int.from_bytes(row[0:2], "little"), int.from_bytes(row[3:5], "little"),
        row[5], int.from_bytes(row[6:10], "little"), int.from_bytes(row[10:14], "little"), row[14], row[2],
    ) for row in (record_bytes[i:i + 15] for i in range(0, len(record_bytes), 15)))
    instructions = tuple(VmInstruction(row[0], row[1], int.from_bytes(row[2:4], "little"))
                         for row in (instruction_bytes[i:i + 4] for i in range(0, len(instruction_bytes), 4)))
    links = tuple(int.from_bytes(dependency_bytes[i:i + 2], "little")
                  for i in range(0, len(dependency_bytes), 2))
    terminals = [i for i, op in enumerate(instructions) if op.opcode == 3]
    if len(records) != count or len(instructions) != count or len(links) != count - 1 or len(terminals) != 1:
        return None
    terminal = terminals[0]
    if (tuple(r.operation_start for r in records) != tuple(range(count))
            or any(r.operation_count != 1 for r in records)
            or any(r.instruction_count != (0 if r.state == terminal else 1) for r in records)
            or any(r.instruction_start != (r.state - 1 if r.state > terminal else r.state)
                   for r in records)
            or sum(op.opcode == 2 for op in instructions) != count - 1
            or any(not 1 <= link <= count for link in links)):
        return None
    return Level2Layout(records, instructions, links, terminal)
