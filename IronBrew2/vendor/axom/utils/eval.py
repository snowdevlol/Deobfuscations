def tonum(val):
    if isinstance(val, (int, float)):
        return val
    s = str(val).strip()
    try:
        return int(s, 0)
    except ValueError:
        return float(s)


def computeunary(node):
    if not isinstance(node, dict) or node.get("Type") != "UnopExpr":
        return None
    op = node["Token_Op"]["Source"]
    rhs = node["Rhs"]
    while isinstance(rhs, dict) and rhs.get("Type") == "ParenExpr":
        rhs = rhs["Expression"]
    if op == "#":
        if rhs.get("Type") == "StringLiteral":
            return len(rhs["Token"]["Source"])
        elif rhs.get("Type") == "TableLiteral":
            return len(rhs.get("EntryList", rhs.get("Fields", [])))
        return None
    elif op == "-":
        if rhs.get("Type") == "NumberLiteral":
            v = tonum(rhs["Token"]["Source"])
            return -v
        return None
    return None


def computebinary(lhs, op, rhs):
    l = tonum(lhs)
    r = tonum(rhs)
    if op == "==": return l == r
    elif op == "~=": return l != r
    elif op == "<=": return l <= r
    elif op == ">=": return l >= r
    elif op == "<": return l < r
    elif op == ">": return l > r
    elif op == "-": return l - r
    elif op == "+": return l + r
    elif op == "/": return l / r
    elif op == "^": return l ** r
    elif op == "*": return l * r
    elif op == "%": return l % r
    raise ValueError(f"Unsupported operator: {op}")


def bxor(a, b):
    return (int(a) & 0xFFFFFFFF) ^ (int(b) & 0xFFFFFFFF)


def gbit(bit, start, end=None):
    bit = int(bit)
    if end is not None:
        mask = (1 << (end - start + 1)) - 1
        return (bit >> (start - 1)) & mask
    return (bit >> (start - 1)) & 1


def decompress(bytestring, key):
    words = [bytes([i]) for i in range(256)]
    out = bytearray()
    pos = 0
    n = len(bytestring)
    current = None

    while pos < n:
        length = int(bytestring[pos], 36)
        pos += 1
        entry = int(bytestring[pos:pos + length], 36)
        pos += length

        if current is None:
            current = bytes([entry & 0xFF])
            out.extend(current)
            continue

        if entry < len(words):
            word = words[entry]
        else:
            word = current + current[:1]

        words.append(current + word[:1])
        out.extend(word)
        current = word

    if key:
        k = int(key) & 0xFF
        return bytes(b ^ k for b in out)
    return bytes(out)


def decode(bytestring, key):
    """Decode a Lua 5.1 short-string body and apply the byte XOR key.

    Decimal escapes consume at most three digits; ordinary characters and
    escapes can be mixed. The caller must identify the bytecode literal from
    the VM structure rather than guess from arbitrary strings.
    """
    escapes = {'a': 7, 'b': 8, 'f': 12, 'n': 10, 'r': 13, 't': 9, 'v': 11}
    decoded = bytearray()
    i = 0
    while i < len(bytestring):
        ch = bytestring[i]
        i += 1
        if ch != '\\':
            decoded.extend(ch.encode('utf-8'))
            continue
        if i == len(bytestring):
            raise ValueError('truncated Lua string escape')
        ch = bytestring[i]
        i += 1
        if '0' <= ch <= '9':
            digits = ch
            while i < len(bytestring) and len(digits) < 3 and '0' <= bytestring[i] <= '9':
                digits += bytestring[i]
                i += 1
            value = int(digits)
            if value > 255:
                raise ValueError('Lua decimal escape exceeds 255')
            decoded.append(value)
        elif ch in '\r\n':
            if i < len(bytestring) and bytestring[i] in '\r\n' and bytestring[i] != ch:
                i += 1
            decoded.append(10)
        elif ch in escapes:
            decoded.append(escapes[ch])
        else:
            decoded.extend(ch.encode('utf-8'))
    k = int(key) & 0xFF
    return bytes(b ^ k for b in decoded)
