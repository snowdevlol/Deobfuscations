#!/usr/bin/env python3
"""Static prefix reader for one pinned 14.7 VM and its data stream.

Derived from the read/constant-pool paths in sample 071ece4a4f154e4a.
This is a sample-specific research hypothesis, not a general decoder or a
recovered application. Neither the VM nor its data is executed.
"""
import hashlib
import struct
from dataclasses import dataclass

from unpack_147 import Unsupported

VM_SHA256 = '20f1f13e09ef54cbceb5e49c5f6076be79cd5d27dd0a27aa78a231fa30b4567f'
DATA_SHA256 = '41cc697fed3a411977fa74b5f77940848229398898979be92062b92e37bde7eb'
MAX_POOL = 50000
MAX_STRING = 4 * 1024 * 1024


class Reader:
    def __init__(self, data):
        self.data = data
        self.offset = 0

    def take(self, count):
        if count < 0 or count > len(self.data) - self.offset:
            raise Unsupported('truncated prototype prefix')
        pos = self.offset
        self.offset += count
        return self.data[pos:self.offset]

    def read(self, fmt):
        return struct.unpack('<' + fmt, self.take(struct.calcsize(fmt)))[0]

    def varint(self):
        value = 0
        # Bound values to exact integer representation in the Luau number type.
        for shift in range(0, 56, 7):
            byte = self.read('B')
            value += (byte & 127) << shift
            if value > 2**53 - 1:
                raise Unsupported('prototype varint exceeds exact integer range')
            if byte < 128:
                return value
        raise Unsupported('unterminated prototype varint')

    def string(self):
        size = self.varint()
        if size > MAX_STRING:
            raise Unsupported('prototype string too large')
        return self.take(size)


def constant(reader, tag):
    """Read the sample-local tag layout observed in VM functions OL/wL."""
    if not isinstance(tag, int) or not 0 <= tag <= 255:
        raise Unsupported('invalid constant tag')
    if tag <= 32:
        return reader.read('f')
    if tag <= 60:
        return reader.read('h')
    if tag == 61:
        return True
    if tag == 62:
        return reader.read('I')
    if tag <= 106:
        return reader.string() if tag == 82 else -float(reader.read('B'))
    if tag <= 119:
        return reader.read('B')
    if tag == 120:
        return False
    if tag <= 133:
        # The VM combines signed high and unsigned low 32-bit words as a
        # floating-point Lua number, so do not silently retain extra precision.
        low, high = reader.read('I'), reader.read('i')
        return float(high) * 4294967296.0 + float(low)
    if tag <= 155:
        return reader.read('i')
    if tag == 255:
        return reader.read('d')
    return reader.read('H')


@dataclass(frozen=True)
class Prefix:
    constants: tuple
    pool_end: int
    candidate_proto_count: int
    prototype_data_offset: int


def decode_prefix(vm, data):
    if hashlib.sha256(vm).hexdigest() != VM_SHA256 or hashlib.sha256(data).hexdigest() != DATA_SHA256:
        raise Unsupported('unrecognized sample-local VM or data')
    reader = Reader(data)
    count = reader.varint() - 32750
    if count < 0 or count > MAX_POOL:
        raise Unsupported('unsupported constant count')
    # The other branch wraps constants with type information. It is not yet
    # implemented and must not be silently interpreted as the direct layout.
    if reader.read('B') != 0:
        raise Unsupported('unsupported wrapped-constant mode')
    constants = tuple(constant(reader, reader.read('B')) for _ in range(count))
    pool_end = reader.offset
    prototypes = reader.varint() - 19425
    if prototypes < 0 or prototypes > MAX_POOL:
        raise Unsupported('unsupported prototype count')
    return Prefix(constants, pool_end, prototypes, reader.offset)


@dataclass(frozen=True)
class Instruction:
    pc: int
    opcode: int
    encoded_operands: tuple
    candidate_fields: tuple
    end_offset: int


@dataclass(frozen=True)
class Prototype:
    prototype_field_3: int
    prototype_field_1: int
    instruction_count: int
    instructions: tuple
    trailing_value: int
    end_offset: int


def _decode_instruction(reader, pc, pool):
    words = tuple(reader.varint() for _ in range(4))
    # The sample's signed-varint reader subtracts 2^53 at 2^52. This
    # limited prototype decoder accepts only the smaller range below 2^31.
    if any(word >= 2**31 for word in words):
        raise Unsupported('signed instruction words not supported')
    opcode, *operands = words
    if opcode > 255:
        raise Unsupported('opcode outside supported range')
    packed = tuple((word >> 3, word & 7) for word in operands)
    # Tags 6 create deferred prototype references, which this reader does not
    # resolve. Stop rather than guessing; tags 1/2/7 leave defaults unchanged.
    if any(tag == 6 for _, tag in packed):
        raise Unsupported('deferred operand references not supported')
    quotients = [pair[0] for pair in packed]
    fields = {4: quotients[1], 5: quotients[0], 7: quotients[2]}
    base_fields = (5, 4, 7)
    constant_fields = (9, 8, 11)
    for position, (value, tag) in enumerate(packed):
        field = base_fields[position]
        if tag == 0:
            fields[field] = pc - value
        elif tag == 3:
            fields[field] = value
        elif tag == 5:
            fields[field] = pc + value
        elif tag == 4:
            # Lua tables are one-based; a zero or out-of-range lookup gives
            # nil. Reject instead of conflating a missing value with a cell.
            if value < 1 or value > len(pool):
                raise Unsupported('constant operand index out of range')
            fields[constant_fields[position]] = pool[value - 1]
    return Instruction(pc, opcode, packed, tuple(sorted(fields.items())), reader.offset)


def decode_first_prototype(vm, data):
    """Decode one prototype's instruction arrays in the pinned real sample.

    This follows the sample-local Q5/gL/s5/uL paths with direct constants;
    later prototypes, signed words, deferred refs and execution are unsupported.
    The meaning and reachability of this prototype are not established.
    """
    prefix = decode_prefix(vm, data)
    reader = Reader(data)
    reader.offset = prefix.prototype_data_offset
    field3, field1 = reader.varint(), reader.varint()
    instruction_count = reader.varint() - 2837
    if instruction_count < 1 or instruction_count > MAX_POOL:
        raise Unsupported('unsupported instruction count')
    instructions = tuple(_decode_instruction(reader, pc, prefix.constants)
                         for pc in range(1, instruction_count + 1))
    trailing_value = reader.varint()
    return Prototype(field3, field1, instruction_count, instructions, trailing_value, reader.offset)


def decode_first_instruction(vm, data):
    """Backward-compatible accessor for the first candidate instruction."""
    prototype = decode_first_prototype(vm, data)
    instruction = prototype.instructions[0]
    return FirstInstruction(prototype.prototype_field_3, prototype.prototype_field_1,
                            prototype.instruction_count, instruction.opcode,
                            instruction.encoded_operands, instruction.candidate_fields,
                            instruction.end_offset)


@dataclass(frozen=True)
class FirstInstruction:
    prototype_field_3: int
    prototype_field_1: int
    instruction_count: int
    opcode: int
    encoded_operands: tuple
    candidate_fields: tuple
    end_offset: int
