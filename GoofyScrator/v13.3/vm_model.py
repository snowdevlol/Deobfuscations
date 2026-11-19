"""Experimental structural expression model for the observed Goofy VM.

Builds an in-memory symbolic representation only. No Lua code is executed,
no environment is emulated, and no partial source file is emitted. The caller
must verify the bytecode schema and provide already-decoded literal values and
an opcode mapping. Statement lifting and semantic reconstruction are not yet
implemented; this module is not a deobfuscator.
"""
from __future__ import annotations

from dataclasses import dataclass
from inspect_v13 import MAX_VALUES, Unsupported


@dataclass(frozen=True)
class Expr:
    kind: str
    value: object = None
    children: tuple = ()


_BINARY = {
    'S': '-', 'ol': '..', 'G': '>', 'e': '+', 'O': '*', 'x': '<=',
    'P': '~=', 'Q': '/', 'H': '>=', 'a': '==', 'iu': '^', 'j': '%',
    'rW': 'or', 'mR': 'and',
}
_UNARY = {'WQ': '-', 'SM': '#', 'Hw': 'not', 'uY': 'tostring'}


class ExpressionModel:
    def __init__(self, slots, operands, metadata, opcodes, constants):
        if (not isinstance(slots, list) or len(slots) > MAX_VALUES or
                not isinstance(operands, dict) or not isinstance(metadata, dict) or
                not isinstance(opcodes, dict) or not isinstance(constants, dict)):
            raise Unsupported('invalid expression model data')
        if any(not isinstance(x, int) or isinstance(x, bool) or x < 0 or x > 2**53 - 1 for x in slots):
            raise Unsupported('invalid expression slots')
        self.slots = slots
        self.operands = operands
        self.metadata = metadata
        self.constants = constants
        self.names = {}
        for name, code in opcodes.items():
            if not isinstance(name, str) or not isinstance(code, int) or isinstance(code, bool):
                raise Unsupported('invalid opcode mapping')
            if code in self.names:
                raise Unsupported('ambiguous opcode mapping')
            self.names[code] = name
        self.memo = {}
        self.visiting = set()

    def index(self, index):
        if not isinstance(index, int) or isinstance(index, bool) or not 1 <= index <= len(self.slots):
            raise Unsupported('expression slot out of bounds')
        return index

    def operation(self, index):
        self.index(index)
        operation = self.names.get(self.slots[index - 1])
        if operation is None:
            raise Unsupported('unsupported expression opcode')
        return operation

    def args(self, index, count=None):
        self.index(index)
        args = self.operands.get(index, [])
        if not isinstance(args, list) or len(args) > MAX_VALUES:
            raise Unsupported('invalid expression operands')
        if count is not None and len(args) != count:
            raise Unsupported('unexpected expression operand count')
        for value in args:
            self.index(value)
        return args

    def attribute(self, index, count):
        value = self.metadata.get(index)
        if (not isinstance(value, list) or len(value) != count or
                any(not isinstance(x, int) or isinstance(x, bool) or x < 0 for x in value)):
            raise Unsupported('invalid expression metadata')
        return value

    def model(self, index):
        self.index(index)
        if index in self.memo:
            return self.memo[index]
        if index in self.visiting:
            raise Unsupported('cyclic expression graph')
        if len(self.visiting) >= 128 or len(self.memo) >= MAX_VALUES:
            raise Unsupported('expression analysis limit exceeded')
        self.visiting.add(index)
        try:
            result = self._model(index)
            self.memo[index] = result
            return result
        finally:
            self.visiting.remove(index)

    def _list(self, slot):
        # The VM treats these containers as operand lists, not opcodes.
        return tuple(self.model(child) for child in self.args(slot))

    def _model(self, index):
        name = self.operation(index)
        if name in _BINARY:
            a, b = self.args(index, 2)
            return Expr('binary', _BINARY[name], (self.model(a), self.model(b)))
        if name in _UNARY:
            (a,) = self.args(index, 1)
            return Expr('unary', _UNARY[name], (self.model(a),))
        if name == 'xh':
            (a,) = self.args(index, 1)
            return Expr('single-value', children=(self.model(a),))
        if name == 't':
            self.args(index, 0)
            register, mode = self.attribute(index, 2)
            if mode not in (0, 1):
                raise Unsupported('unsupported register mode')
            return Expr('cell' if mode else 'register', register)
        if name == 'J':
            self.args(index, 0)
            value = self.constants.get(index)
            if not isinstance(value, tuple) or len(value) != 2 or value[0] not in ('string', 'number', 'boolean', 'nil', 'lazy-bytes'):
                raise Unsupported('unresolved or unsupported constant')
            if value[0] != 'nil' and not isinstance(value[1], bytes):
                raise Unsupported('invalid constant bytes')
            return Expr('constant-' + value[0], value[1])
        if name == 'ij':
            self.args(index, 0)
            (prototype,) = self.attribute(index, 1)
            return Expr('closure', prototype)
        if name == 'bw':
            self.args(index, 0)
            return Expr('varargs')
        if name == 'wC':
            (key,) = self.args(index, 1)
            return Expr('environment-index', children=(self.model(key),))
        if name == 'Bp':
            obj, key = self.args(index, 2)
            return Expr('index', children=(self.model(obj), self.model(key)))
        if name == 'aL':
            function, arguments = self.args(index, 2)
            return Expr('call', children=(self.model(function),) + self._list(arguments))
        if name == 'w':
            obj, key, arguments = self.args(index, 3)
            # Retain receiver as a distinct node to avoid evaluating it twice.
            return Expr('method-call', children=(self.model(obj), self.model(key)) + self._list(arguments))
        if name == 'mc':
            cond, yes, no = self.args(index, 3)
            return Expr('conditional', children=(self.model(cond), self.model(yes), self.model(no)))
        if name == 'PZ':
            fields = []
            for field in self.args(index):
                children = self.args(field)
                if self.names.get(self.slots[field - 1]) == 'Pz':
                    if len(children) != 2:
                        raise Unsupported('unsupported table field')
                    fields.append(Expr('keyed-field', children=tuple(self.model(x) for x in children)))
                else:
                    if len(children) != 1:
                        raise Unsupported('unsupported array field')
                    fields.append(Expr('array-field', children=(self.model(children[0]),)))
            return Expr('table', children=tuple(fields))
        raise Unsupported('unsupported VM expression kind')
