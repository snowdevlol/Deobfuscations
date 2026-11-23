# SPDX-License-Identifier: AGPL-3.0-only
"""Conservative AST post-pass for the source renderer's generated Lua subset.

This is not a general Lua source optimizer. On any unsupported syntax or AST
node the *whole* input is retained. No input or generated Lua is executed.
"""

from collections import Counter
from dataclasses import replace
from pathlib import Path
import sys

# Reuse the repository's existing Lua/Luau subset parser and AST definitions.
_ROOT = str(Path(__file__).resolve().parents[1])
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)
from Luast.deobfuscator.luastdeob import ast_nodes as A
from Luast.deobfuscator.luastdeob.lexer import Lexer
from Luast.deobfuscator.luastdeob.parser import parse
from pseudo_source import _quote

MAX_NODES = 12000
MAX_BYTES = 2 * 1024 * 1024
MAX_FOLDED_STRING = 4096
# Stay within exact double precision and even 32-bit signed Lua integer builds.
MAX_SAFE_INTEGER = (1 << 30) - 1
KEYWORDS = frozenset(
    (
        "and",
        "break",
        "do",
        "else",
        "elseif",
        "end",
        "false",
        "for",
        "function",
        "goto",
        "if",
        "in",
        "local",
        "nil",
        "not",
        "or",
        "repeat",
        "return",
        "then",
        "true",
        "until",
        "while",
        "continue",
        "type",
        "export",
    )
)
LITERALS = (A.String, A.Number, A.Nil, A.TrueLit, A.FalseLit)


class Unsupported(ValueError):
    pass


class CanonicalLexer(Lexer):
    """Accept only string spellings produced by this renderer's byte quoter.

    The shared parser supports Luau-specific escapes and truncates oversized
    decimal escapes. Those are not portable across Lua versions, so they must
    not be silently normalized by this pass.
    """

    def _read_string(self):
        start = self.pos
        token = super()._read_string()
        if self.src[start : self.pos] != _quote(token.value):
            raise Unsupported("noncanonical string literal")
        return token

    def _read_long_bracket(self, level):
        raise Unsupported("long bracket literal or comment")


def identifier(value):
    if (
        not isinstance(value, str)
        or not value
        or value in KEYWORDS
        or not value.isascii()
    ):
        return False
    return (value[0].isalpha() or value[0] == "_") and all(
        c.isalnum() or c == "_" for c in value
    )


def key_name(node):
    if not isinstance(node, A.String):
        return None
    try:
        name = node.value.decode("ascii")
    except UnicodeDecodeError:
        return None
    return name if identifier(name) else None


def unwrap(node):
    while isinstance(node, A.Paren):
        node = node.inner
    return node


def validate(block, *, allow_tables=False):
    """Only linear, single-local statements with the expression grammar we emit.

    Unknown constructs, assignments, scopes, callbacks and comments are never
    partially printed. This additionally keeps the local-binding analysis simple.
    """
    allowed = (
        A.Block,
        A.LocalAssign,
        A.CallStat,
        A.Return,
        A.Name,
        A.String,
        A.Number,
        A.Nil,
        A.TrueLit,
        A.FalseLit,
        A.Paren,
        A.Index,
        A.Call,
        A.MethodCall,
        A.UnOp,
        A.BinOp,
    )
    if allow_tables:
        allowed += (A.Table, A.Assign)
    seen, names = set(), set()
    nodes = list(A.walk(block))
    if len(nodes) > MAX_NODES:
        raise Unsupported("AST node limit")
    for node in nodes:
        if not isinstance(node, allowed):
            raise Unsupported("unsupported AST node")
        if isinstance(node, A.Name):
            if not identifier(node.name):
                raise Unsupported("unsupported identifier")
            names.add(node.name)
        if isinstance(node, A.Number) and (
            not node.raw or any(c not in "0123456789.eE+-" for c in node.raw)
        ):
            raise Unsupported("noncanonical number literal")
        if isinstance(node, A.Table) and (node.array_items or node.hash_items):
            raise Unsupported("unsupported table constructor")
        if isinstance(node, A.Assign) and (
            len(node.targets) != 1
            or len(node.values) != 1
            or not isinstance(node.targets[0], A.Index)
        ):
            raise Unsupported("unsupported assignment")
        if isinstance(node, A.LocalAssign):
            if (
                len(node.names) != 1
                or len(node.values) != 1
                or not identifier(node.names[0])
            ):
                raise Unsupported("unsupported local declaration")
            if node.names[0] in seen:
                raise Unsupported("shadowed local")
            seen.add(node.names[0])
            names.add(node.names[0])
        if isinstance(node, A.UnOp) and node.op not in ("#", "not", "-"):
            raise Unsupported("unsupported unary operator")
        if isinstance(node, A.BinOp) and node.op not in ("..", "+", "-", "*"):
            raise Unsupported("unsupported binary operator")
        if isinstance(node, A.MethodCall) and not identifier(node.method):
            raise Unsupported("unsupported method name")
    return names


def expr(node, constants):
    """Fold literal-only operations and propagate immutable literal locals."""
    if isinstance(node, A.Name):
        return constants.get(node.name, node)
    if isinstance(node, LITERALS) or isinstance(node, A.Table):
        return node
    if isinstance(node, A.Paren):
        child = expr(node.inner, constants)
        # Parentheses around calls must remain: they force exactly one result.
        return (
            child
            if isinstance(child, (A.Name,) + LITERALS)
            else replace(node, inner=child)
        )
    if isinstance(node, A.UnOp):
        child = expr(node.operand, constants)
        atom = unwrap(child)
        if node.op == "#" and isinstance(atom, A.String):
            return A.Number(len(atom.value), str(len(atom.value)))
        if node.op == "not" and isinstance(atom, LITERALS):
            return (
                A.TrueLit() if isinstance(atom, (A.Nil, A.FalseLit)) else A.FalseLit()
            )
        return replace(node, operand=child)
    if isinstance(node, A.BinOp):
        left, right = expr(node.left, constants), expr(node.right, constants)
        l, r = unwrap(left), unwrap(right)
        if (
            node.op == ".."
            and isinstance(l, A.String)
            and isinstance(r, A.String)
            and len(l.value) + len(r.value) <= MAX_FOLDED_STRING
        ):
            return A.String(l.value + r.value)
        # Only decimal integers in a narrow portable exact range. Do not
        # coerce strings or apply algebraic identities to unknown values.
        if node.op in ("+", "-", "*") and all(
            isinstance(v, A.Number)
            and isinstance(v.value, int)
            and v.raw.lstrip("-").isascii()
            and v.raw.lstrip("-").isdigit()
            and abs(v.value) <= MAX_SAFE_INTEGER
            for v in (l, r)
        ):
            value = {
                "+": lambda a, b: a + b,
                "-": lambda a, b: a - b,
                "*": lambda a, b: a * b,
            }[node.op](l.value, r.value)
            if abs(value) <= MAX_SAFE_INTEGER:
                return A.Number(value, str(value))
        return replace(node, left=left, right=right)
    if isinstance(node, A.Index):
        obj, key = expr(node.obj, constants), expr(node.key, constants)
        return replace(node, obj=obj, key=key, dot=key_name(key) is not None)
    if isinstance(node, A.Call):
        return replace(
            node,
            func=expr(node.func, constants),
            args=[expr(x, constants) for x in node.args],
        )
    if isinstance(node, A.MethodCall):
        return replace(
            node,
            obj=expr(node.obj, constants),
            args=[expr(x, constants) for x in node.args],
        )
    raise Unsupported("unsupported expression")


def names_in(node):
    return Counter(n.name for n in A.walk(node) if isinstance(n, A.Name))


def same_receiver(left, right, locals_before):
    left, right = unwrap(left), unwrap(right)
    if isinstance(left, A.Name) and isinstance(right, A.Name):
        return left.name == right.name and left.name in locals_before
    return (
        isinstance(left, A.String)
        and isinstance(right, A.String)
        and left.value == right.value
    )


def method_fusion(statements):
    counts = names_in(A.Block(statements))
    locals_before, out = set(), []
    i = 0
    while i < len(statements):
        st = statements[i]
        if isinstance(st, A.LocalAssign) and i + 1 < len(statements):
            lookup = unwrap(st.values[0])
            nxt = statements[i + 1]
            call = (
                nxt.values[0]
                if isinstance(nxt, A.LocalAssign)
                else nxt.call
                if isinstance(nxt, A.CallStat)
                else None
            )
            key = key_name(unwrap(lookup.key)) if isinstance(lookup, A.Index) else None
            if (
                key is not None
                and isinstance(call, A.Call)
                and isinstance(call.func, A.Name)
                and call.func.name == st.names[0]
                and counts[st.names[0]] == 1
                and call.args
                and same_receiver(lookup.obj, call.args[0], locals_before)
            ):
                replacement = A.MethodCall(lookup.obj, key, call.args[1:])
                nxt = (
                    replace(nxt, values=[replacement])
                    if isinstance(nxt, A.LocalAssign)
                    else replace(nxt, call=replacement)
                )
                out.append(nxt)
                if isinstance(nxt, A.LocalAssign):
                    locals_before.add(nxt.names[0])
                i += 2
                continue
        out.append(st)
        if isinstance(st, A.LocalAssign):
            locals_before.add(st.names[0])
        i += 1
    return out


def inline_result(statements):
    """Nest a single-result call only into an adjacent call through a local.

    Parentheses preserve Lua's fixed-one-result adjustment in final argument
    position. Global lookup, index lookup and other arguments are barriers.
    """
    counts = names_in(A.Block(statements))
    locals_before, out = set(), []
    i = 0
    while i < len(statements):
        st = statements[i]
        if isinstance(st, A.LocalAssign) and i + 1 < len(statements):
            value, nxt = st.values[0], statements[i + 1]
            call = nxt.call if isinstance(nxt, A.CallStat) else None
            if (
                isinstance(value, (A.Call, A.MethodCall))
                and isinstance(call, A.Call)
                and isinstance(call.func, A.Name)
                and call.func.name in locals_before
                and len(call.args) == 1
                and isinstance(call.args[0], A.Name)
                and call.args[0].name == st.names[0]
                and counts[st.names[0]] == 1
            ):
                out.append(replace(nxt, call=replace(call, args=[A.Paren(value)])))
                i += 2
                continue
        out.append(st)
        if isinstance(st, A.LocalAssign):
            locals_before.add(st.names[0])
        i += 1
    return out


def optimize_ast(block):
    reserved = validate(block, allow_tables=True)
    constants, statements = {}, []
    for st in block.stmts:
        if isinstance(st, A.LocalAssign):
            value = expr(st.values[0], constants)
            statements.append(replace(st, values=[value]))
            if isinstance(value, LITERALS):
                constants[st.names[0]] = value
        elif isinstance(st, A.CallStat):
            statements.append(replace(st, call=expr(st.call, constants)))
        elif isinstance(st, A.Assign):
            statements.append(
                replace(
                    st,
                    targets=[expr(st.targets[0], constants)],
                    values=[expr(st.values[0], constants)],
                )
            )
        elif isinstance(st, A.Return):
            statements.append(
                replace(st, values=[expr(v, constants) for v in st.values])
            )
        else:
            raise Unsupported("unsupported statement")
    statements = method_fusion(statements)
    statements = inline_result(statements)
    counts = names_in(A.Block(statements))
    # No calls, indexing, global lookup, arithmetic, or metamethods are removed.
    statements = [
        s
        for s in statements
        if not (
            isinstance(s, A.LocalAssign)
            and isinstance(s.values[0], LITERALS)
            and not counts[s.names[0]]
        )
    ]
    if (
        statements
        and isinstance(statements[-1], A.Return)
        and not statements[-1].values
    ):
        statements.pop()
    return A.Block(rename(statements, reserved))


def rename(statements, reserved, *, prefix="tmp_"):
    """Rename only known generated temporaries, without claiming original names."""
    mapping, serial = {}, 0
    prefixes = ("value_", "result_", "method_", "global_", "table_")

    def apply(node):
        if isinstance(node, A.Name):
            return replace(node, name=mapping.get(node.name, node.name))
        if isinstance(node, LITERALS) or isinstance(node, A.Table):
            return node
        if isinstance(node, A.Paren):
            return replace(node, inner=apply(node.inner))
        if isinstance(node, A.UnOp):
            return replace(node, operand=apply(node.operand))
        if isinstance(node, A.BinOp):
            return replace(node, left=apply(node.left), right=apply(node.right))
        if isinstance(node, A.Index):
            return replace(node, obj=apply(node.obj), key=apply(node.key))
        if isinstance(node, A.Call):
            return replace(
                node, func=apply(node.func), args=[apply(x) for x in node.args]
            )
        if isinstance(node, A.MethodCall):
            return replace(
                node, obj=apply(node.obj), args=[apply(x) for x in node.args]
            )
        raise Unsupported("unsupported rename expression")

    result = []
    for st in statements:
        if isinstance(st, A.LocalAssign):
            value, name = apply(st.values[0]), st.names[0]
            if any(name.startswith(p) and name[len(p) :].isdigit() for p in prefixes):
                while True:
                    serial += 1
                    new = f"{prefix}{serial}"
                    if new not in reserved:
                        break
                reserved.add(new)
                mapping[name] = new
                name = new
            result.append(replace(st, names=[name], values=[value]))
        elif isinstance(st, A.CallStat):
            result.append(replace(st, call=apply(st.call)))
        elif isinstance(st, A.Assign):
            result.append(
                replace(
                    st, targets=[apply(st.targets[0])], values=[apply(st.values[0])]
                )
            )
        elif isinstance(st, A.Return):
            result.append(replace(st, values=[apply(v) for v in st.values]))
    return result


def print_expr(node):
    if isinstance(node, A.Name):
        return node.name
    if isinstance(node, A.String):
        return _quote(node.value)
    if isinstance(node, A.Number):
        return node.raw or str(node.value)
    if isinstance(node, A.Nil):
        return "nil"
    if isinstance(node, A.TrueLit):
        return "true"
    if isinstance(node, A.FalseLit):
        return "false"
    if isinstance(node, A.Table) and not node.array_items and not node.hash_items:
        return "{}"
    if isinstance(node, A.Paren):
        return "(" + print_expr(node.inner) + ")"
    if isinstance(node, A.UnOp):
        operand = print_expr(node.operand)
        if node.op == "#" and isinstance(node.operand, A.Name):
            return "#" + operand
        # Avoid turning two minus signs into Lua's line-comment delimiter.
        if node.op == "-" and operand.startswith("-"):
            operand = "(" + operand + ")"
        return "(" + node.op + (" " if node.op == "not" else "") + operand + ")"
    if isinstance(node, A.BinOp):
        return (
            "("
            + print_expr(node.left)
            + " "
            + node.op
            + " "
            + print_expr(node.right)
            + ")"
        )
    if isinstance(node, A.Index):
        base = prefix(node.obj)
        key = key_name(unwrap(node.key)) if node.dot else None
        return base + ("." + key if key else "[" + print_expr(node.key) + "]")
    if isinstance(node, A.Call):
        return prefix(node.func) + "(" + ", ".join(map(print_expr, node.args)) + ")"
    if isinstance(node, A.MethodCall):
        return (
            prefix(node.obj)
            + ":"
            + node.method
            + "("
            + ", ".join(map(print_expr, node.args))
            + ")"
        )
    raise Unsupported("unsupported expression for output")


def prefix(node):
    if isinstance(node, (A.Name, A.Paren, A.Index, A.Call, A.MethodCall)):
        return print_expr(node)
    return "(" + print_expr(node) + ")"


def print_block(block):
    lines = []
    for st in block.stmts:
        if isinstance(st, A.LocalAssign):
            lines.append("local " + st.names[0] + " = " + print_expr(st.values[0]))
        elif isinstance(st, A.CallStat):
            lines.append(print_expr(st.call))
        elif isinstance(st, A.Assign):
            lines.append(print_expr(st.targets[0]) + " = " + print_expr(st.values[0]))
        elif isinstance(st, A.Return):
            lines.append(
                "return"
                + (" " + ", ".join(map(print_expr, st.values)) if st.values else "")
            )
        else:
            raise Unsupported("unsupported statement for output")
    # Lua ignores newlines in expression continuations: a leading parenthesis
    # could otherwise turn the previous statement into a chained function call.
    for index in range(1, len(lines)):
        if lines[index].startswith("("):
            lines[index - 1] += ";"
    text = "\n".join(lines) + ("\n" if lines else "")
    if len(text.encode("utf8")) > MAX_BYTES:
        raise Unsupported("output limit")
    return text


def optimize(source):
    """Return (candidate, reason); an unrecognized source is returned unchanged.

    This parser is used only on the renderer's internally generated, comment-free
    canonical strings. Conservatively preserve any input containing comment
    delimiters, including occurrences inside literals.
    """
    if len(source.encode("utf8")) > MAX_BYTES or "--" in source:
        return source, "input limit or possible comment"
    try:
        CanonicalLexer(source).tokenize()
        block = parse(source, strict=True)
        return print_block(optimize_ast(block)), None
    except Exception as error:
        # Unknown syntax, parser errors and unsupported AST are never discarded.
        return source, type(error).__name__
