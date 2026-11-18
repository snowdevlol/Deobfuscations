"""
Hercules bytecode deserializer.

Re-implements the runtime deserializer found in
`hercules-obfuscator/src/modules/Compiler/VMStrings.lua` (function `BcToState`).

The serializer format (from `Serializer.lua`) is:
    Chunk {
        u8  Upvals
        u8  Parameters
        u8  MaxStack
        u32 InstructionCount
        Instruction[InstructionCount]
        u32 ConstantCount
        Constant[ConstantCount]
        u32 SubProtoCount
        Chunk[SubProtoCount]
    }

Instruction layout depends on its 1-byte Type tag:
    Type 1 (ABC):  Data(u32) Sco(u8) Type(u8) A(u16) ModeB(u8) ModeC(u8) B(u16) C(u16)
    Type 2 (ABx):  Data(u32) Sco(u8) Type(u8) A(u16) ModeB(u8) ModeC(u8) Bx(u32)
    Type 3 (AsBx): Data(u32) Sco(u8) Type(u8) A(u16) ModeB(u8) ModeC(u8) sBx(u32)-131071

The `Sco` byte stores the original opcode number (0..37).
`ModeB/ModeC` are 1-byte flags: when 1 and the corresponding B/C operand > 0xFF,
the operand is a constant-table index (RK form).

After parsing, each instruction has its `D` (constant value) or `L`/`R`
(constant-as-operand) reference resolved so the disassembler can read them
directly without redoing the bookkeeping.

Boundary recovery
-----------------

Some observed streams declare one more constant than appears on the wire.
When the ordinary interpretation is impossible, the parser tries the prior
boundary and records a warning. This is an inference, not proof. Missing
constant references are retained as unresolved; malformed or truncated chunks
are rejected instead of returning an empty or incomplete tree.
"""

from __future__ import annotations
import struct
from dataclasses import dataclass, field
from typing import List, Any, Optional, Dict


@dataclass
class Instruction:
    S: int               # opcode number
    A: int = 0
    B: Optional[int] = None
    C: Optional[int] = None
    Bx: Optional[int] = None
    sBx: Optional[int] = None
    F: Optional[int] = None        # ABx constant index (when g is True)
    f: Optional[int] = None        # AsBx jump offset
    s: bool = False                # B is constant ref
    a: bool = False                # C is constant ref
    g: bool = False                # F is constant index (not raw Bx)
    # Resolved operand constants (filled in after parse)
    D: Any = None                  # resolved constant for ABx (when g)
    L: Any = None                  # resolved constant for B (when s)
    R: Any = None                  # resolved constant for C (when a)
    raw: int = 0         # original word, including SETLIST extension records
    wire_type: int = 0
    k: int = 0
    Ax: Optional[int] = None
    mode_b: int = 0
    mode_c: int = 0
    unresolved: List[str] = field(default_factory=list)

    @property
    def opname(self) -> str:
        from .hercules_opcode import OP_NAME_BY_NUM
        return OP_NAME_BY_NUM.get(self.S, f"OP_{self.S}")


@dataclass
class Chunk:
    Upvals: int = 0
    Parameters: int = 0
    MaxStack: int = 0
    Instructions: List[Instruction] = field(default_factory=list)
    Constants: List[Any] = field(default_factory=list)
    Protos: List["Chunk"] = field(default_factory=list)
    Parent: Optional["Chunk"] = None
    Index: int = 0  # for naming nested protos
    declared_constant_count: Optional[int] = None  # wire count, including any inferred missing entry


class TruncatedBytecode(ValueError):
    """The stream ends before a required serialized field is complete."""


class BytecodeReader:
    """Reads Hercules' serialized byte stream."""

    def __init__(self, data: bytes):
        self.data = data
        self.pos = 0
        self.instructions = 0
        self.constants = 0
        self.prototypes = 0
        self.warnings: list[str] = []

    def require(self, size: int) -> None:
        if size < 0 or self.pos + size > len(self.data):
            raise TruncatedBytecode(f"truncated Hercules bytecode at byte {self.pos} (need {size})")

    def g8(self) -> int:
        self.require(1)
        v = self.data[self.pos]
        self.pos += 1
        return v

    def g16(self) -> int:
        self.require(2)
        v1, v2 = self.data[self.pos], self.data[self.pos + 1]
        self.pos += 2
        return (v2 << 8) | v1

    def g32(self) -> int:
        self.require(4)
        v1, v2, v3, v4 = (
            self.data[self.pos],
            self.data[self.pos + 1],
            self.data[self.pos + 2],
            self.data[self.pos + 3],
        )
        self.pos += 4
        return (v4 << 24) | (v3 << 16) | (v2 << 8) | v1

    def f64(self) -> float:
        self.require(8)
        v = self.data[self.pos:self.pos + 8]
        self.pos += 8
        return struct.unpack("<d", v)[0]

    def string(self) -> str:
        length = self.g32()
        self.require(length)
        s = self.data[self.pos:self.pos + length].decode("latin-1")
        self.pos += length
        return s


# Maximum sensible sub-proto count. Hercules chunks typically have < 100
# sub-protos; anything above 65536 almost certainly indicates a misaligned
# parse (e.g., the v1.6.x off-by-one constant-count quirk).
_MAX_SENSIBLE_SUBPROTOS = 65536


def _parse_one_constant(reader: BytecodeReader) -> Optional[Any]:
    """Parse a wire constant or reject an unknown tag without inventing nil."""
    t = reader.g8()
    if t == 1:
        return reader.g8() != 0
    if t == 3:
        return reader.f64()
    if t == 4:
        return reader.string()
    raise ValueError(f"unsupported Hercules constant tag {t} at byte {reader.pos - 1}")


def _parse_instructions(reader: BytecodeReader, count: int) -> List[Instruction]:
    insts: List[Instruction] = []
    for _ in range(count):
        Data = reader.g32()
        Sco = reader.g8()
        Type = reader.g8()
        A = reader.g16()
        ModeB = reader.g8()
        ModeC = reader.g8()
        if ModeB not in (0, 1) or ModeC not in (0, 1):
            raise ValueError(f"invalid operand mode at byte {reader.pos - 2}")
        inst = Instruction(S=Sco, A=A, raw=Data, wire_type=Type, mode_b=ModeB, mode_c=ModeC)
        if Type == 1:  # ABC
            inst.B = reader.g16()
            inst.C = reader.g16()
            inst.s = (ModeB == 1) and (inst.B > 0xFF)
            inst.a = (ModeC == 1) and (inst.C > 0xFF)
        elif Type == 2:  # ABx
            inst.Bx = reader.g32()
            inst.F = inst.Bx
            inst.g = (ModeB == 1)
        elif Type == 3:  # AsBx
            inst.sBx = reader.g32() - 131071
            inst.f = inst.sBx
        else:
            raise ValueError(f"unsupported instruction type {Type} at byte {reader.pos - 5}")
        insts.append(inst)
    return insts


def _parse_constants(reader: BytecodeReader, count: int) -> List[Any]:
    """Parse exactly `count` constants; reject unknown types."""
    consts: List[Any] = []
    for _ in range(count):
        consts.append(_parse_one_constant(reader))
    return consts


def _resolve_refs(chunk: Chunk) -> None:
    """Resolve operand constant references (matches VMStrings post-pass)."""
    for inst in chunk.Instructions:
        inst.unresolved.clear()
        if inst.g and inst.F is not None:
            inst.D = None
            if not 0 <= inst.F < len(chunk.Constants):
                inst.unresolved.append(f"constant index {inst.F} outside table of {len(chunk.Constants)}")
            else:
                inst.D = chunk.Constants[inst.F]
        else:
            if inst.s and inst.B is not None:
                inst.L = None
                idx = inst.B - 256
                if not 0 <= idx < len(chunk.Constants):
                    inst.unresolved.append(f"constant index {idx} outside table of {len(chunk.Constants)}")
                else:
                    inst.L = chunk.Constants[idx]
            if inst.a and inst.C is not None:
                inst.R = None
                idx = inst.C - 256
                if not 0 <= idx < len(chunk.Constants):
                    inst.unresolved.append(f"constant index {idx} outside table of {len(chunk.Constants)}")
                else:
                    inst.R = chunk.Constants[idx]


def parse_chunk(reader: BytecodeReader, parent: Optional[Chunk] = None, idx: int = 0, depth: int = 0, *, strict: bool = False) -> Chunk:
    """Parse a complete bounded proto; malformed children are never dropped."""
    if depth > 64:
        raise ValueError("Hercules proto nesting exceeds 64")
    reader.prototypes += 1
    if reader.prototypes > 10000:
        raise ValueError("too many Hercules prototypes")
    chunk = Chunk(Upvals=reader.g8(), Parameters=reader.g8(), MaxStack=reader.g8(),
                  Parent=parent, Index=idx)
    num_inst = reader.g32()
    if num_inst > 1_000_000 - reader.instructions:
        raise ValueError(f"invalid instruction count {num_inst} at byte {reader.pos - 4}")
    if num_inst > (len(reader.data) - reader.pos) // 14:
        raise TruncatedBytecode(f"truncated instruction records at byte {reader.pos}")
    reader.instructions += num_inst
    chunk.Instructions = _parse_instructions(reader, num_inst)
    num_const = reader.g32()
    if num_const > 1_000_000 - reader.constants:
        raise ValueError(f"invalid constant count {num_const} at byte {reader.pos - 4}")
    if num_const > len(reader.data) - reader.pos:
        raise TruncatedBytecode(f"truncated constant records at byte {reader.pos}")
    chunk.declared_constant_count = num_const
    reader.constants += num_const
    # Some historical streams declare one more constant than they write.
    # Retain this compatibility only when the normal interpretation is
    # impossible, and expose the fact that the boundary was inferred.
    chunk.Constants = []
    last_start = reader.pos
    fallback = False
    for i in range(num_const):
        last_start = reader.pos
        try:
            chunk.Constants.append(_parse_one_constant(reader))
        except ValueError:
            if strict or i != num_const - 1:
                raise
            reader.pos = last_start
            fallback = True
    num_sub = reader.g32()
    def valid_child_count(value: int) -> bool:
        return value <= 10000 - reader.prototypes and value <= (len(reader.data) - reader.pos) // 15
    if not valid_child_count(num_sub) and num_const and not fallback and not strict:
        reader.pos = last_start
        chunk.Constants.pop()
        num_sub = reader.g32()
        fallback = True
    if not valid_child_count(num_sub):
        if num_sub <= 10000 - reader.prototypes:
            raise TruncatedBytecode(f"truncated sub-prototype records at byte {reader.pos}")
        raise ValueError(f"invalid sub-prototype count {num_sub} at byte {reader.pos - 4}")
    if fallback:
        reader.constants -= 1
        reader.warnings.append(f"inferred off-by-one constant count at byte {last_start}")
    for i in range(num_sub):
        chunk.Protos.append(parse_chunk(reader, chunk, i, depth + 1, strict=strict))
    _resolve_refs(chunk)
    if strict:
        for pc, inst in enumerate(chunk.Instructions):
            if inst.unresolved:
                raise ValueError(f"unresolved constant reference at PC {pc}: {inst.unresolved[0]}")
    return chunk


def deserialize(data: bytes, *, strict: bool = False) -> Chunk:
    """Parse the entire VM byte stream or raise a descriptive error.

    In particular, a truncated child cannot masquerade as a complete program.
    Historical off-by-one recovery is explicitly reported as an inference;
    callers must not treat it as proof of semantic reconstruction. `strict`
    disables boundary inference and rejects any unresolved constant reference.
    """
    if not data:
        raise TruncatedBytecode("truncated Hercules bytecode: empty stream")
    if len(data) > 32 * 1024 * 1024:
        raise ValueError("Hercules bytecode exceeds 32 MiB")
    reader = BytecodeReader(data)
    chunk = parse_chunk(reader, strict=strict)
    chunk.wire_warnings = tuple(reader.warnings)
    if reader.pos != len(data):
        raise ValueError(f"{len(data) - reader.pos} trailing Hercules bytecode bytes")
    return chunk
