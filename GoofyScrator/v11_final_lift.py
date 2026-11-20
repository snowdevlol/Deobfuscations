"""Small, fail-closed symbolic call lifter for one V11 instruction profile.

This does not evaluate Lua or execute external calls. It only follows an
uninterrupted subset of register operations; control flow and reachability
outside the recognized block are deliberately unresolved.
"""
from dataclasses import dataclass
from v11_final_static import Instruction, Reader, Unsupported


@dataclass(frozen=True)
class Unknown:
    register: int


@dataclass(frozen=True)
class Lookup:
    table: object
    key: bytes


DECODER = object()


def _reg(value):
    if not isinstance(value, int) or not 0 <= value <= 255:
        raise Unsupported('unsupported register')
    return value


def _operand(value, registers, constants):
    if not isinstance(value, tuple) or len(value) != 2:
        raise Unsupported('unsupported operand')
    kind, index = value
    if kind == 12176:
        index = _reg(index)
        return registers.get(index, Unknown(index))
    if kind == 17563:
        return index
    if kind in (1646, 9392):
        index = (index ^ 23564) - 11275
        if index < 1 or index > len(constants):
            raise Unsupported('constant index out of range')
        values = constants[index - 1]
        if not values or len(values) != 1 or values[0][0] != 4:
            raise Unsupported('constant unresolved or ambiguous')
        return values[0][1]
    raise Unsupported('unsupported operand kind')


def _number_field(fields, kind):
    operand = fields.get(kind)
    if not isinstance(operand, tuple) or len(operand) != 2 or operand[0] != 17563 or not isinstance(operand[1], int):
        raise Unsupported('expected immediate operand')
    return operand[1]


def _signed(data):
    if not isinstance(data, bytes):
        raise Unsupported('missing encoded integer')
    r = Reader(data)
    n = r.integer()
    r.done()
    return n // 2 if n % 2 == 0 else -(n + 1) // 2


def _call_meta(data):
    if not isinstance(data, bytes):
        raise Unsupported('missing call metadata')
    r = Reader(data)
    n = r.integer()
    prefix = n // 2 if n % 2 == 0 else -(n + 1) // 2
    r.integer()  # source line metadata
    r.done()
    return prefix


def _expand(item):
    """Translate known fused handlers by their real child-field semantics."""
    if not item.children:
        if item.opcode in (7538, 25691, 15501, 24245, 13132):
            raise Unsupported('missing fused instructions')
        return (item,), 1
    if item.fields:
        raise Unsupported('unexpected fused instruction fields')
    if item.opcode == 7538:
        if len(item.children) > 16 or any(c.children for c in item.children):
            raise Unsupported('unsupported nested fused block')
        return item.children, len(item.children)
    if item.opcode == 25691:
        if len(item.children) != 2:
            raise Unsupported('unsupported two-instruction fused block')
        a, b = item.children
        # EJJ ignores the nested opcodes: first does WSW, second uses udi.
        return (Instruction(13889, a.fields), Instruction(7616, b.fields)), 2
    if item.opcode == 24245:
        if len(item.children) != 3:
            raise Unsupported('unsupported three-instruction fused block')
        a, b, c = item.children
        # ZIv performs indexed lookup, WSW load, then DP load.
        return (Instruction(2527, a.fields), Instruction(13889, b.fields), Instruction(30719, c.fields)), 3
    raise Unsupported('unsupported fused opcode')


def lift_block(instructions, start, decoder_register, constants, decode_string, *, with_end=False):
    """Extract a single call in straight-line data, or raise Unsupported.

    Registers not assigned within the block are symbolic. Only the checked
    decoder is folded; no supplied function or resulting Lua is called.
    """
    _reg(decoder_register)
    if not isinstance(start, int) or not 0 <= start < len(instructions):
        raise Unsupported('invalid block start')
    registers = {decoder_register: DECODER}
    top = None
    decoder_used = False
    pc = start
    work = 0
    while pc < len(instructions) and work < 128:
        item = instructions[pc]
        ops, advance = _expand(item)
        if pc + advance > len(instructions):
            raise Unsupported('fused block exceeds program')
        for subindex, current in enumerate(ops):
            work += 1
            f = dict(current.fields)
            if current.children:
                raise Unsupported('nested operation unsupported')
            if current.opcode == 10581:
                if f:
                    raise Unsupported('malformed no-op')
                continue
            dest = _reg(f.get(1, 0))
            if current.opcode in (13889, 7636):
                if set(f) - {1, 3} or 3 not in f:
                    raise Unsupported('malformed move')
                registers[dest] = _operand(f[3], registers, constants)
            elif current.opcode in (7616, 2212):
                if set(f) - {1, 3}:
                    raise Unsupported('malformed immediate')
                registers[dest] = _number_field(f, 3)
            elif current.opcode in (30719, 24559):
                if set(f) - {1, 2, 3, 4} or not all(x in f for x in (2, 3, 4)):
                    raise Unsupported('malformed selected load')
                if not isinstance(f[4], bytes):
                    raise Unsupported('invalid selector')
                r = Reader(f[4])
                selector = r.integer() ^ 28392
                r.done()
                registers[dest] = _operand(f[2 if selector % 2 else 3], registers, constants)
            elif current.opcode in (19811, 22696):
                if set(f) - {1, 2, 3, 4} or not all(x in f for x in (2, 3, 4)):
                    raise Unsupported('malformed double move')
                value = _operand(f[3], registers, constants)
                target, source = _reg(_number_field(f, 2)), _reg(_signed(f[4]))
                # Lua executes the first write before reading source for second.
                registers[dest] = value
                registers[target] = registers.get(source, Unknown(source))
            elif current.opcode in (2527, 11936):
                if set(f) - {1, 3} or 3 not in f:
                    raise Unsupported('malformed indexed lookup')
                table = registers.get(dest, Unknown(dest))
                key = _operand(f[3], registers, constants)
                if not isinstance(table, (Unknown, Lookup)) or not isinstance(key, bytes):
                    raise Unsupported('unknown indexed lookup')
                registers[dest] = Lookup(table, key)
            elif current.opcode == 11829:
                if set(f) - {1, 2, 3, 4} or not all(x in f for x in (2, 3, 4)):
                    raise Unsupported('malformed call')
                returns, nargs = _number_field(f, 2), _number_field(f, 3)
                fixed = _call_meta(f[4])
                if nargs == -1:
                    if top is None or fixed < 0:
                        raise Unsupported('unknown variable arguments')
                    nargs = max(fixed, top - dest)
                if not 0 <= nargs <= 16 or dest + nargs > 255:
                    raise Unsupported('unsupported argument count')
                args = tuple(registers.get(dest + i, Unknown(dest + i)) for i in range(1, nargs + 1))
                function = registers.get(dest, Unknown(dest))
                if function is DECODER:
                    if len(args) != 3 or not isinstance(args[0], bytes) or not isinstance(args[1], bytes) or not isinstance(args[2], int):
                        raise Unsupported('unresolved decoder arguments')
                    if returns not in (1, -1):
                        raise Unsupported('unsupported decoder returns')
                    registers[dest] = decode_string(*args)
                    decoder_used = True
                    top = dest
                elif isinstance(function, Lookup) and len(args) == 1 and isinstance(args[0], bytes) and returns == 0:
                    if not isinstance(function.table, Unknown):
                        raise Unsupported('nested lookup environment unresolved')
                    if not decoder_used:
                        raise Unsupported('no recognized decoder call in block')
                    result = (function.key, args[0])
                    return ((pc, subindex), result) if with_end else result
                else:
                    raise Unsupported('unrecognized call')
            else:
                raise Unsupported('unsupported operation in call block')
        pc += advance
    raise Unsupported('no call in recognized block')
