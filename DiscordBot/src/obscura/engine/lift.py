"""Lift decoded Obscura instructions into readable Lua with explicit control flow."""

from __future__ import annotations
import argparse
import json
from pathlib import Path

OP_NAMES = {
    1: "jump_if_false_keep",
    2: "for_step",
    3: "push_nil",
    4: "for_prepare",
    5: "call_group",
    6: "get_local",
    7: "vararg",
    8: "clear_local",
    9: "push_marker",
    10: "get_cell",
    11: "drop",
    12: "return_group",
    13: "get_global",
    14: "set_upvalue",
    15: "jump",
    16: "binary",
    17: "set_cell",
    18: "append_group",
    19: "duplicate",
    20: "swap",
    21: "call",
    22: "new_table",
    23: "set_index_keep",
    24: "set_local",
    25: "adjust_group",
    26: "get_upvalue",
    27: "push_boolean",
    28: "closure",
    29: "set_global",
    30: "get_index",
    31: "jump_if_true_pop",
    32: "set_index",
    33: "clear_cell",
    34: "unary",
    35: "generic_for",
    36: "jump_if_false_pop",
    37: "return",
    38: "constant",
    39: "jump_if_true_keep",
    40: "get_cell",
    41: "get_cell",
    42: "set_cell",
    43: "set_cell",
    44: "set_cell",
    45: "set_cell",
    46: "get_global",
    47: "get_global",
    48: "set_global",
    49: "get_index",
    50: "get_index",
    51: "get_index",
    52: "get_index",
    53: "get_upvalue",
    54: "get_upvalue",
    55: "set_upvalue",
    56: "set_upvalue",
    57: "duplicate",
    58: "drop",
    59: "new_table",
    60: "new_table",
    61: "nop",
    62: "get_cell_cell",
    63: "get_cell_upvalue",
    64: "drop_set_cell",
    65: "get_upvalue_nil",
    66: "set_cell_new_table",
    67: "upvalue_to_cell",
    68: "get_cell_drop",
    69: "nil_drop",
    70: "drop_upvalue",
    71: "binary_cell_cell",
    72: "binary_cell_upvalue",
    73: "add",
    74: "less_than",
    75: "not_equal",
    76: "modulo",
    77: "concat",
    78: "greater_equal",
}
A_DECODERS = {
    6: (7118378, 1168902),
    8: (10902484, 6417309),
    10: (6637755, 9957387),
    14: (12725139, 14816261),
    17: (5423063, 2221113),
    24: (1726096, 5665609),
    26: (12471753, 7629510),
    33: (16064404, 2499430),
}
for _op in (40, 41):
    A_DECODERS[_op] = A_DECODERS[10]
for _op in (42, 43, 44, 45):
    A_DECODERS[_op] = A_DECODERS[17]
for _op in (53, 54):
    A_DECODERS[_op] = A_DECODERS[26]
for _op in (55, 56):
    A_DECODERS[_op] = A_DECODERS[14]
BINARY = {
    1: "%",
    2: "~=",
    3: "+",
    4: "<=",
    5: "==",
    6: ">",
    7: "*",
    8: "..",
    9: ">=",
    10: "/",
    11: "^",
    12: "-",
    13: "//",
    14: "<",
}


def literal(value):
    if isinstance(value, dict):
        if "lua" in value:
            return value["lua"]
        if value.get("type") == "nil":
            return "nil"
        if value.get("type") == "number":
            return str(value["value"])
        if value.get("type") == "string":
            return quote(value["value"])
        raise ValueError(f"Unsupported constant {value}")
    if value is None:
        return "nil"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, str):
        return quote(value)
    return str(value)


def quote(value):

    result = []
    for char in value:
        n = ord(char)
        if char == '"':
            result.append('\\"')
        elif char == "\\":
            result.append("\\\\")
        elif n < 32 or n > 126:
            result.append(f"\\{n:03d}" if n < 256 else char)
        else:
            result.append(char)
    return '"' + "".join(result) + '"'


def binary_expr(code, left, right):
    if code == 13:
        return f"floor_value({left} / {right})"
    if code not in BINARY:
        raise ValueError(f"Unknown binary subcode {code}")
    return f"({left} {BINARY[code]} {right})"


def instruction_lines(ins, normalized=False):
    op = ins["op"]
    a = ins.get("a", 0)
    b = ins.get("b", 0)
    if not normalized and op in A_DECODERS:
        offset, multiplier = A_DECODERS[op]
        a = ((a - offset) % 16777213 * multiplier) % 16777213
    ip = ins["ip"]
    extra = ins.get("decoded_extra", ins.get("extra")) or []
    extra_decoded = ins.get("extra_decoded", False) or "decoded_extra" in ins
    if op in (71, 72) and "binary_subcode" in ins:
        extra = [ins["binary_subcode"]]
        extra_decoded = True
    constant = literal(ins["constant"]) if "constant" in ins else None
    if op in (13, 29, 38, 46, 47, 48) and constant is None:
        raise ValueError(f"Instruction {ip} ({OP_NAMES[op]}) has no decoded constant")
    if op in (1, 39):
        return [f'if {"not " if op==1 else ""}peek() then pc = {a+1} end']
    if op in (31, 36):
        return [f'if {"not " if op==36 else ""}pop() then pc = {a+1} end']
    if op == 2:
        return [
            f"local loop = loops[{b}]",
            f"local cell = locals[{b}]",
            "if loop and cell then",
            "    local value = cell[1] + loop.step",
            "    if (loop.step > 0 and value <= loop.limit) or (loop.step <= 0 and value >= loop.limit) then",
            f"        if cell.captured then locals[{b}] = {{value}} else cell[1] = value end",
            f"        pc = {a+1}",
            "    end",
            "end",
        ]
    if op == 3:
        return ["push(nil)"]
    if op == 4:
        return [
            "local step = pop()",
            "local limit = pop()",
            "local value = pop()",
            f"loops[{b}] = {{limit = limit, step = step}}",
            f"locals[{b}] = {{value}}",
            f"if not ((step > 0 and value <= limit) or (step <= 0 and value >= limit)) then pc = {a+1} end",
        ]
    if op == 5:
        return [
            "local values = pop_group()",
            "local fn = values[1]",
            "local arguments = {}",
            "for i = 2, values.n do arguments[i - 1] = values[i] end",
            f"call(fn, arguments, values.n - 1, {str(b==1).lower()})",
        ]
    if op == 6:
        return [f"push(locals[{a}])"]
    if op == 7:
        return (
            ["for i = 1, varargs.n do push(varargs[i]) end"]
            if b == 1
            else ["push(varargs[1])"]
        )
    if op == 8:
        return [f"locals[{a}] = nil"]
    if op == 9:
        return ["push(marker)"]
    if op in (10, 40, 41):
        return [f"push(cell_value(locals[{a}]))"]
    if op in (11, 58):
        return [f"for i = 1, {a} do pop() end"]
    if op == 12:
        return [
            "local values = pop_group()",
            "return unpack_values(values, 1, values.n)",
        ]
    if op in (13, 46, 47):
        return [f"push(environment[{constant}])"]
    if op in (14, 55, 56):
        return [
            f"local cell = upvalues[{a+1}]",
            "local value = pop()",
            "if cell then cell[1] = value end",
        ]
    if op == 15:
        return [f"pc = {a+1}"]
    if op == 16:
        return [
            "local right = pop()",
            "local left = pop()",
            f'push({binary_expr(a,"left","right")})',
        ]
    if op in (17, 42, 43, 44, 45):
        return [f"set_cell({a}, pop())"]
    if op == 18:
        return [
            "local values = pop_group()",
            "local target = peek()",
            "local base = #target",
            "for i = 1, values.n do target[base + i] = values[i] end",
        ]
    if op in (19, 57):
        return ["push(peek())"]
    if op == 20:
        return ["stack[top], stack[top - 1] = stack[top - 1], stack[top]"]
    if op == 21:
        return [
            "local arguments = {}",
            f"for i = {a}, 1, -1 do arguments[i] = pop() end",
            "local fn = pop()",
            f"call(fn, arguments, {a}, {str(b==1).lower()})",
        ]
    if op in (22, 59, 60):
        return ["push({})"]
    if op == 23:
        return ["local value = pop()", "local key = pop()", "peek()[key] = value"]
    if op == 24:
        return [f"locals[{a}] = pop()"]
    if op == 25:
        return ["local values = pop_group()", f"for i = 1, {a} do push(values[i]) end"]
    if op in (26, 53, 54):
        return [f"push(cell_value(upvalues[{a+1}]))"]
    if op == 27:
        return [f"push({str(a==1).lower()})"]
    if op == 28:
        return [f"push(make_child({a+1}))"]
    if op in (29, 48):
        return [f"environment[{constant}] = pop()"]
    if op in (30, 49, 50, 51, 52):
        return ["local key = pop()", "local target = pop()", "push(target[key])"]
    if op == 32:
        return [
            "local value = pop()",
            "local key = pop()",
            "local target = pop()",
            "target[key] = value",
        ]
    if op == 33:
        return [
            f"local cell = locals[{a}]",
            f"if cell and not cell.captured then cell[1] = nil else locals[{a}] = {{}} end",
        ]
    if op == 34:
        return [
            "local value = pop()",
            {1: "push(not value)", 2: "push(-value)", 3: "push(#value)"}[a],
        ]
    if op == 35:
        if not extra_decoded:
            raise ValueError(f"Generic for at {ip} needs decoded extra fields")
        lines = [
            "local fn = decode_nil(stack[top - 2])",
            "local state = decode_nil(stack[top - 1])",
            "local control = peek()",
            "local values = pack_values(fn(state, control))",
            "if values[1] == nil then",
            "    pop()",
            "    pop()",
            "    pop()",
            f"    pc = {b+1}",
            "else",
            "    stack[top] = values[1]",
        ]
        for index, slot in enumerate(extra, 1):
            lines.extend(
                [
                    f"    local cell = locals[{slot}]",
                    f"    if cell and not cell.captured then cell[1] = values[{index}] else locals[{slot}] = {{values[{index}]}} end",
                ]
            )
        return lines + ["end"]
    if op == 37:
        return [
            "local values = {}",
            f"for i = {a}, 1, -1 do values[i] = pop() end",
            f"return unpack_values(values, 1, {a})",
        ]
    if op == 38:
        return [f"push({constant})"]
    if op == 61:
        return ["-- No operation."]
    if op == 62:
        return [f"push(cell_value(locals[{a}]))", f"push(cell_value(locals[{b}]))"]
    if op == 63:
        return [f"push(cell_value(locals[{a}]))", f"push(cell_value(upvalues[{b+1}]))"]
    if op == 64:
        return [f"for i = 1, {a} do pop() end", f"set_cell({b}, pop())"]
    if op == 65:
        return [f"push(cell_value(upvalues[{a+1}]))", "push(nil)"]
    if op == 66:
        return [f"set_cell({a}, pop())", "push({})"]
    if op == 67:
        return [f"set_cell({b}, cell_value(upvalues[{a+1}]))"]
    if op == 68:
        return [f"push(cell_value(locals[{a}]))", f"for i = 1, {b} do pop() end"]
    if op == 69:
        return ["push(nil)", f"for i = 1, {b} do pop() end"]
    if op == 70:
        return [f"for i = 1, {a} do pop() end", f"push(cell_value(upvalues[{b+1}]))"]
    if op in (71, 72):
        if not extra_decoded:
            raise ValueError(f"Binary superinstruction at {ip} needs decoded extra")
        left = f"cell_value(locals[{a}])"
        right = (
            f'cell_value({"locals" if op==71 else "upvalues"}[{b if op==71 else b+1}])'
        )
        return [f"push({binary_expr(extra[0],left,right)})"]
    if op in (73, 74, 75, 76, 77, 78):
        return [
            "local right = pop()",
            "local left = pop()",
            f'push({binary_expr({73:3,74:14,75:2,76:1,77:8,78:9}[op],"left","right")})',
        ]
    raise ValueError(f"Unsupported opcode {op} at {ip}")


PRELUDE = """-- Recovered from Obscura bytecode. Instruction control flow is explicit.
local environment = (getfenv and getfenv()) or _G
local unpack_values = table.unpack or unpack
local floor_value = (math and math.floor) or function(value) return value - value % 1 end
local function pack_values(...)
    return {n = select("#", ...), ...}
end
local marker = {}
local nil_value = {}
local function decode_nil(value)
    if value == nil_value then return nil end
    return value
end
local function cell_value(cell)
    if cell then return cell[1] end
end
local functions = {}
"""


FRAME = """        local stack, top = {}, 0
        local loops = {}
        local function push(value)
            top = top + 1
            if value == nil then value = nil_value end
            stack[top] = value
        end
        local function pop()
            local value = stack[top]
            stack[top] = nil
            top = top - 1
            return decode_nil(value)
        end
        local function peek()
            return decode_nil(stack[top])
        end
        local function pop_group()
            local reverse, count = {}, 0
            while top > 0 and stack[top] ~= marker do
                count = count + 1
                reverse[count] = stack[top]
                stack[top] = nil
                top = top - 1
            end
            if top > 0 then stack[top] = nil top = top - 1 end
            local values = {n = count}
            for i = 1, count do values[i] = decode_nil(reverse[count - i + 1]) end
            return values
        end
        local function set_cell(slot, value)
            local cell = locals[slot]
            if not cell then cell = {} locals[slot] = cell end
            cell[1] = value
        end
        local function call(fn, arguments, count, multiple)
            if multiple then
                local values = pack_values(fn(unpack_values(arguments, 1, count)))
                for i = 1, values.n do push(values[i]) end
            else
                push((fn(unpack_values(arguments, 1, count))))
            end
        end
"""


def dispatch_lines(instructions, normalized=False, indent=12):
    """Keep Luau parser nesting bounded using a balanced address search tree."""
    if not instructions:
        return []
    padding = " " * indent
    if len(instructions) > 32:
        midpoint = len(instructions) // 2
        boundary = instructions[midpoint]["ip"]
        return (
            [f"{padding}if pc < {boundary} then"]
            + dispatch_lines(instructions[:midpoint], normalized, indent + 4)
            + [f"{padding}else"]
            + dispatch_lines(instructions[midpoint:], normalized, indent + 4)
            + [f"{padding}end"]
        )
    rows = []
    for index, instruction in enumerate(instructions):
        branch = "if" if index == 0 else "elseif"
        name = OP_NAMES.get(instruction["op"], "unknown")
        rows.append(f'{padding}{branch} pc == {instruction["ip"]} then -- {name}')
        rows.append(f'{padding}    pc = {instruction["ip"] + 1}')
        rows.extend(
            padding + "    " + line
            for line in instruction_lines(instruction, normalized)
        )
    rows.extend(
        [
            f"{padding}else",
            f'{padding}    error("Invalid instruction address")',
            f"{padding}end",
        ]
    )
    return rows


def lift(document):
    rows = [PRELUDE]
    functions = document["functions"]
    by_id = {function["id"]: function for function in functions}
    for function in functions:
        pid = function["id"]
        if function.get("native_lua"):
            rows.extend(
                [
                    f"functions[{literal(pid)}] = function(upvalues)",
                    f'    local native = {function["native_lua"]}',
                ]
            )
            if function.get("upvalues"):
                rows.append("    return native(unpack_values(upvalues, 1, #upvalues))")
            else:
                rows.append("    return native")
            rows.append("end\n")
            continue
        rows.extend(
            [
                f"-- Function {pid}",
                f"functions[{literal(pid)}] = function(upvalues)",
                "    return function(...)",
                "        local arguments = pack_values(...)",
                "        local locals = {}",
            ]
        )
        params = function.get("params", 0)
        for i in range(params):
            rows.append(f"        locals[{i}] = arguments[{i+1}]")
        for i in function.get("boxed_locals", []):
            rows.append(f"        locals[{i}] = {{locals[{i}]}}")
        rows.extend(["        local varargs = {n = 0}"])
        if function.get("vararg"):
            rows.extend(
                [
                    f"        varargs.n = arguments.n - {params}",
                    f"        for i = {params+1}, arguments.n do varargs[i - {params}] = arguments[i] end",
                ]
            )
        rows.append(FRAME)
        children = function.get("children", [])
        rows.append("        local function make_child(index)")
        for i, child_id in enumerate(children, 1):
            child = by_id[child_id]
            rows.append(f'            {"if" if i==1 else "elseif"} index == {i} then')
            rows.append("                local captures = {}")
            for j, descriptor in enumerate(child.get("upvalues", []), 1):
                capture_local, slot = descriptor
                if capture_local:
                    rows.append(
                        f"                if not locals[{slot}] then locals[{slot}] = {{}} end"
                    )
                    if not child.get("native_lua"):
                        rows.append(f"                locals[{slot}].captured = true")
                    rows.append(f"                captures[{j}] = locals[{slot}]")
                else:
                    rows.append(f"                captures[{j}] = upvalues[{slot+1}]")
            rows.append(
                f"                return functions[{literal(child_id)}](captures)"
            )
        if children:
            rows.append("            end")
        rows.extend(
            [
                '            error("Invalid child function index")',
                "        end",
                "        local pc = 1",
                f'        while pc <= {len(function["instructions"])} do',
            ]
        )
        rows.extend(
            dispatch_lines(
                function["instructions"],
                normalized=document.get("operands_normalized", False),
            )
        )
        rows.extend(["        end", "    end", "end\n"])
    rows.append(
        f'return functions[{literal(document.get("entry",functions[0]["id"]))}]({{}})(...)\n'
    )
    return "\n".join(rows)


def disassemble(document):
    rows = []
    for function in document["functions"]:
        rows.append(
            f"function {function['id']} params={function.get('params', 0)} vararg={function.get('vararg', False)}"
        )
        rows.append(
            f"  upvalues={function.get('upvalues', [])} children={function.get('children', [])}"
        )
        if function.get("native_lua"):
            rows.append("  native Lua closure")
            continue
        for instruction in function["instructions"]:
            op = instruction["op"]
            a = instruction.get("a", 0)
            if not document.get("operands_normalized") and op in A_DECODERS:
                offset, multiplier = A_DECODERS[op]
                a = ((a - offset) % 16777213 * multiplier) % 16777213
            suffix = ""
            if "constant" in instruction:
                suffix = "  " + literal(instruction["constant"])
            if instruction.get("extra"):
                suffix += "  extra=" + str(
                    instruction.get("decoded_extra", instruction["extra"])
                )
            rows.append(
                f"  {instruction['ip']:04d}  {OP_NAMES[op].upper():24s} {a}, {instruction.get('b', 0)}{suffix}"
            )
        rows.append("")
    return "\n".join(rows) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("-o", "--output", type=Path, required=True)
    parser.add_argument(
        "--listing", type=Path, help="Optional readable instruction listing"
    )
    args = parser.parse_args()
    document = json.loads(args.input.read_text(encoding="utf-8"))
    result = lift(document)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(result, encoding="utf-8")
    if args.listing:
        args.listing.parent.mkdir(parents=True, exist_ok=True)
        args.listing.write_text(disassemble(document), encoding="utf-8")
    print(f'Lifted {len(document["functions"])} functions to {args.output}')


if __name__ == "__main__":
    main()
