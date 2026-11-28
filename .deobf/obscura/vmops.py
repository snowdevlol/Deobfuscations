"""The VM's builtin operator tables, read out of the payload itself.

`lf(id, a, b)` and `lg(id, a)` are plain if-chains in the payload, so the names
below are not inferred from usage — they are the operations the VM performs.
Note that several are written with the operands swapped (e.g. id 2 is `b>=a`).
"""

BINARY = {
    1: ("a / b", "{a} / {b}"),
    2: ("b >= a", "{b} >= {a}"),
    3: ("a * b", "{a} * {b}"),
    4: ("a ^ b", "{a} ^ {b}"),
    5: ("b < a", "{b} < {a}"),
    6: ("a - b", "{a} - {b}"),
    7: ("a == b", "{a} == {b}"),
    8: ("a + b", "{a} + {b}"),
    9: ("floor(a / b)", "math.floor({a} / {b})"),
    10: ("b <= a", "{b} <= {a}"),
    11: ("not (a == b)", "{a} ~= {b}"),
    12: ("b > a", "{b} > {a}"),
    13: ("a % b", "{a} % {b}"),
    14: ("a .. b", "{a} .. {b}"),
}

UNARY = {
    1: ("not a", "not {a}"),
    2: ("#a", "#{a}"),
    3: ("-a", "-{a}"),
}


def binary(identifier, left, right):
    entry = BINARY.get(identifier)
    if entry is None:
        return f"builtin[{identifier}]({left}, {right})"
    return entry[1].format(a=left, b=right)


def unary(identifier, value):
    entry = UNARY.get(identifier)
    if entry is None:
        return f"builtin[{identifier}]({value})"
    return entry[1].format(a=value)
