"""Static discovery of *candidate* V11 data-envelope parameters.

Matches two narrowly defined arithmetic fragments in Lua syntax trees. This is
not VM detection, source recovery or a proof that the wrapper uses the fragments
at runtime; other control flow, functions, libraries and side effects are not
verified. Results must not be used to select a decompiler without independent
verification. No Lua or input-defined functions are evaluated.
"""
from dataclasses import dataclass
from v11_codecs import EnvelopeSpec, Unsupported, split_envelope

MAX_SOURCE = 1024 * 1024
MAX_FIELDS = 64

# Names are placeholders unified by the matcher, not names expected in input.
_LENGTH = '''local function lengthfn(index)
  local factor, result, state = 1, 0, (base + index * step) % 256
  for counter = 1, 4 do
    local raw = readbyte()
    if not raw then return nil end
    local mask = (maskbase + state + counter * maskstep + index * step) % 256
    local decoded = xorf(raw, mask)
    result = result + decoded * factor
    factor = factor * 256
    state = (state + decoded + feedback + counter * index) % 256
  end
  return result
end'''
_PAIR = '''local function readbyte()
  local hi, lo = bytef(payload, position + 1), bytef(payload, position)
  if not lo or not hi or lo < 65 or lo > 80 or hi < 80 or hi > 95 then return nil end
  position = position + 2
  return (lo - 65) * 16 + (hi - 80)
end'''


@dataclass(frozen=True)
class EnvelopeCandidate:
    spec: EnvelopeSpec
    payload_field: str
    sections: tuple[bytes, bytes]


def _match(pattern, node, names, reverse):
    """Match AST nodes exactly, modulo a one-to-one renaming of names."""
    from luaparser import astnodes as N
    if type(pattern) is not type(node):
        return False
    if isinstance(pattern, N.String) and pattern.s == b'__V11_PREFIX__':
        if not 1 <= len(node.s) <= 64:
            return False
        old = names.get('__literal_prefix__')
        if old is not None:
            return old == node.s
        names['__literal_prefix__'] = node.s
        return True
    if isinstance(pattern, N.Name):
        before, after = pattern.id, node.id
        if before in names:
            return names[before] == after
        if after in reverse:
            return False
        names[before], reverse[after] = after, before
        return True
    if isinstance(pattern, N.Node):
        for key, value in vars(pattern).items():
            if key.startswith('_') or key in ('comments', 'wrapped'):
                continue
            if not hasattr(node, key) or not _match(value, getattr(node, key), names, reverse):
                return False
        return True
    if isinstance(pattern, list):
        # Semicolons are syntax only, unlike statements and operators.
        a = [x for x in pattern if not isinstance(x, N.SemiColon)]
        b = [x for x in node if not isinstance(x, N.SemiColon)]
        return len(a) == len(b) and all(_match(x, y, names, reverse) for x, y in zip(a, b))
    return pattern == node


def _name(node):
    from luaparser import astnodes as N
    return node.id if isinstance(node, N.Name) else None


def _call_number(node, name, number):
    from luaparser import astnodes as N
    return (isinstance(node, N.Call) and _name(node.func) == name and len(node.args) == 1
            and isinstance(node.args[0], N.Number) and node.args[0].n == number)


def _owner_candidate(owner, fields, length_pattern, pair_pattern):
    from luaparser import astnodes as N
    body = owner.body.body
    if not owner.args or _name(owner.args[0]) is None:
        return []
    constants = {}
    for stmt in body:
        if isinstance(stmt, N.LocalAssign):
            for target, value in zip(stmt.targets, stmt.values):
                if _name(target) is not None and isinstance(value, N.Number) and isinstance(value.n, int):
                    # Repeated declarations make this scope ambiguous.
                    if target.id in constants:
                        return []
                    constants[target.id] = value.n
    out = []
    for length_fn in body:
        if not isinstance(length_fn, N.LocalFunction):
            continue
        bindings, reverse = {}, {}
        if not _match(length_pattern, length_fn, bindings, reverse):
            continue
        needed = ('base', 'step', 'maskbase', 'maskstep', 'feedback')
        if any(bindings[k] not in constants or not 0 <= constants[bindings[k]] <= 255 for k in needed):
            continue
        for pair_fn in body:
            if not isinstance(pair_fn, N.LocalFunction) or _name(pair_fn.name) != bindings['readbyte']:
                continue
            pair_names, used = {}, {}
            if not _match(pair_pattern, pair_fn, pair_names, used) or pair_names['readbyte'] != bindings['readbyte']:
                continue
            merged = {**bindings, **pair_names}
            # The pair reader starts at byte one and reads an outer string field.
            if constants.get(merged['position']) != 1:
                continue
            payload_fields = set()
            for stmt in body:
                if not isinstance(stmt, N.LocalAssign):
                    continue
                for target, value in zip(stmt.targets, stmt.values):
                    if (_name(target) == merged['payload'] and isinstance(value, N.Index)
                            and _name(value.value) == _name(owner.args[0]) and _name(value.idx) in fields):
                        payload_fields.add(value.idx.id)
            if len(payload_fields) != 1:
                continue
            payload_field = next(iter(payload_fields))
            tags = []
            for stmt in body:
                if not isinstance(stmt, N.If) or not isinstance(stmt.test, N.NotEqToOp):
                    continue
                call = stmt.test.right
                tag_name = _name(stmt.test.left)
                tag_read = any(isinstance(x, N.LocalAssign) and len(x.targets) == len(x.values) == 1
                               and _name(x.targets[0]) == tag_name and isinstance(x.values[0], N.Call)
                               and _name(x.values[0].func) == merged['readbyte'] and not x.values[0].args
                               for x in body)
                if (not tag_name or not tag_read or not isinstance(call, N.Call)
                        or _name(call.func) != merged['xorf'] or len(call.args) != 2):
                    continue
                number, expr = call.args
                if not isinstance(number, N.Number) or not isinstance(number.n, int) or not 0 <= number.n <= 255:
                    continue
                if not isinstance(expr, N.ModOp) or not isinstance(expr.right, N.Number) or expr.right.n != 256:
                    continue
                addition = expr.left
                if (isinstance(addition, N.AddOp) and _name(addition.right) == merged['base']
                        and isinstance(addition.left, N.AddOp)
                        and _name(addition.left.left) and _name(addition.left.right)):
                    lengths = (_name(addition.left.left), _name(addition.left.right))
                    found_lengths = any(isinstance(x, N.LocalAssign) and len(x.targets) == 2 and len(x.values) == 2
                                        and tuple(map(_name, x.targets)) == lengths
                                        and _call_number(x.values[0], merged['lengthfn'], 1)
                                        and _call_number(x.values[1], merged['lengthfn'], 2)
                                        for x in body)
                    if found_lengths:
                        tags.append(number.n)
            if len(tags) != 1:
                continue
            spec = EnvelopeSpec(*(constants[merged[k]] for k in needed), tag=tags[0])
            try:
                sections = split_envelope(fields[payload_field], spec, max_input=MAX_SOURCE, max_section=MAX_SOURCE)
            except Unsupported:
                continue
            out.append(EnvelopeCandidate(spec, payload_field, sections))
    return out


def discover_envelope(text):
    """Return one structurally suggested envelope or reject ambiguous/unknown.

    A valid 8-bit header and a fragment match are not evidence that executing
    the wrapper reaches these functions or uses standard XOR/string semantics.
    """
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_SOURCE:
        raise Unsupported('source limit')
    from lua_parse import parse
    from luaparser import astnodes as N
    try:
        tree = parse(text)
        body = tree.body.body
        if len(body) != 1 or not isinstance(body[0], N.Return) or len(body[0].values) != 1:
            raise Unsupported('unexpected wrapper')
        invoke = body[0].values[0]
        if not isinstance(invoke, N.Invoke) or not isinstance(invoke.source, N.Table):
            raise Unsupported('unexpected wrapper')
        if len(invoke.source.fields) > MAX_FIELDS:
            raise Unsupported('wrapper field limit')
        fields = {}
        owners = []
        for field in invoke.source.fields:
            key = _name(field.key)
            if key is None:
                continue
            if key in fields:
                raise Unsupported('duplicate wrapper field')
            fields[key] = field.value.s if isinstance(field.value, N.String) else None
            if isinstance(field.value, N.AnonymousFunction):
                owners.append(field.value)
        payloads = {k:v for k,v in fields.items() if isinstance(v, bytes)}
        length_pattern = parse(_LENGTH).body.body[0]
        pair_pattern = parse(_PAIR).body.body[0]
        candidates = [candidate for owner in owners
                      for candidate in _owner_candidate(owner, payloads, length_pattern, pair_pattern)]
        if len(candidates) != 1:
            raise Unsupported('no unique envelope candidate')
        return candidates[0]
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('invalid or unsupported wrapper') from exc

# Fragment for proposing an alphabet and the observed base-91 algorithm. It is
# deliberately not a complete program or side-effect matcher.
_ALPHABET_LOOP = '''for index = 1, #alphabet do
  lookup[bytef(alphabet, index)] = index - 1
end'''
_BASE91_LOOP = '''for index = 1, #input do
 local digit = lookup[bytef(input, index)]
 if digit ~= nil then
  if pending < 0 then
   pending = digit
  else
   pending = pending + digit * radix
   if pending % 8192 > 88 then
    buffer = buffer + pending * 2 ^ bits
    bits = bits + 13
   else
    buffer = buffer + pending * 2 ^ bits
    bits = bits + 14
   end
   while bits >= 8 do
    count = count + 1
    output[count] = charf(buffer % 256)
    buffer = floorf(buffer / 256)
    bits = bits - 8
   end
   pending = -1
  end
 end
end'''


@dataclass(frozen=True)
class AlphabetCandidate:
    alphabet: bytes
    table_field: str
    decoder_field: str


def _key_name(key):
    from luaparser import astnodes as N
    if isinstance(key, N.Name):
        return key.id
    if isinstance(key, N.String):
        try:
            return key.s.decode('utf8')
        except UnicodeDecodeError:
            return None
    return None


def _lookup_assignment(stmt, lookup, instance):
    from luaparser import astnodes as N
    if not isinstance(stmt, N.Assign) or len(stmt.targets) != 1 or len(stmt.values) != 1:
        return None
    target = stmt.targets[0]
    if not isinstance(target, N.Index) or _name(target.value) != instance or _name(stmt.values[0]) != lookup:
        return None
    return _key_name(target.idx)


def _alphabet_in_entry(entry, loop_pattern):
    from luaparser import astnodes as N
    if not entry.args or not _name(entry.args[0]):
        return []
    body = [stmt for stmt in entry.body.body if not isinstance(stmt, N.SemiColon)]
    candidates = []
    for i in range(len(body) - 2):
        declaration, loop, store = body[i:i + 3]
        if not isinstance(declaration, N.LocalAssign) or len(declaration.targets) != len(declaration.values):
            continue
        names, reverse = {}, {}
        if not _match(loop_pattern, loop, names, reverse):
            continue
        values = {_name(k): v for k, v in zip(declaration.targets, declaration.values)}
        alphabet = values.get(names['alphabet'])
        lookup = values.get(names['lookup'])
        if (not isinstance(alphabet, N.String) or len(alphabet.s) != 91 or len(set(alphabet.s)) != 91
                or not isinstance(lookup, N.Table) or lookup.fields):
            continue
        table_field = _lookup_assignment(store, names['lookup'], _name(entry.args[0]))
        if table_field:
            candidates.append((alphabet.s, table_field))
    return candidates


def _decoder_reads_mapping(fn, field, loop_pattern):
    from luaparser import astnodes as N
    if not fn.args or not _name(fn.args[0]):
        return False
    body = fn.body.body
    matches = 0
    for loop in body:
        names, reverse = {}, {}
        if not _match(loop_pattern, loop, names, reverse):
            continue
        if len(fn.args) < 2 or names['input'] != _name(fn.args[1]):
            continue
        found_mapping = found_radix = False
        for stmt in body:
            if not isinstance(stmt, N.LocalAssign):
                continue
            for target, value in zip(stmt.targets, stmt.values):
                if (_name(target) == names['lookup'] and isinstance(value, N.Index)
                        and _name(value.value) == _name(fn.args[0]) and _key_name(value.idx) == field):
                    found_mapping = True
                if _name(target) == names['radix'] and isinstance(value, N.Number) and value.n == 91:
                    found_radix = True
        if found_mapping and found_radix:
            matches += 1
    return matches == 1


def discover_alphabet(text):
    """Propose a Base91 alphabet from a matching loop and lookup initializer.

    Syntactic evidence is not proof of runtime reachability or library behavior.
    This research interface is not a deobfuscation-success classifier.
    """
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_SOURCE:
        raise Unsupported('source limit')
    from lua_parse import parse
    from luaparser import astnodes as N
    try:
        root = parse(text).body.body
        if len(root) != 1 or not isinstance(root[0], N.Return) or len(root[0].values) != 1:
            raise Unsupported('unexpected wrapper')
        invoke = root[0].values[0]
        if not isinstance(invoke, N.Invoke) or not isinstance(invoke.source, N.Table):
            raise Unsupported('unexpected wrapper')
        if len(invoke.source.fields) > MAX_FIELDS:
            raise Unsupported('wrapper field limit')
        alpha_loop = parse(_ALPHABET_LOOP).body.body[0]
        decode_loop = parse(_BASE91_LOOP).body.body[0]
        candidates = []
        for field in invoke.source.fields:
            call = field.value
            if not isinstance(call, N.Call) or call.args or not isinstance(call.func, N.AnonymousFunction):
                continue
            body = call.func.body.body
            entries = [s.values[0] for s in body if isinstance(s, N.Return) and len(s.values) == 1
                       and isinstance(s.values[0], N.AnonymousFunction)]
            builders = [s for s in body if isinstance(s, N.LocalFunction)]
            if len(entries) != 1 or len(builders) != 1:
                continue
            tables = [v for stmt in builders[0].body.body if isinstance(stmt, N.LocalAssign)
                      for v in stmt.values if isinstance(v, N.Table) and v.fields]
            if len(tables) != 1 or len(tables[0].fields) > 512:
                continue
            for alphabet, table_field in _alphabet_in_entry(entries[0], alpha_loop):
                for item in tables[0].fields:
                    decoder_field = _key_name(item.key)
                    if decoder_field and isinstance(item.value, N.AnonymousFunction):
                        if _decoder_reads_mapping(item.value, table_field, decode_loop):
                            candidates.append(AlphabetCandidate(alphabet, table_field, decoder_field))
        if len(candidates) != 1:
            raise Unsupported('no unique alphabet candidate')
        return candidates[0]
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('invalid or unsupported wrapper') from exc

_COMPRESSION_WRAPPER = '''local function wrapper(self, data)
 if data == nil or "" == data then return data or "" end
 local env = self.envfield
 local substring, prefix = env.string.sub, "__V11_PREFIX__"
 local prefixlen = #prefix
 if #data <= prefixlen or substring(data, 1, prefixlen) ~= prefix then return data end
 local compressed, position = self.blockreader(self, data, prefixlen + 1)
 local expected
 expected, position = self.intreader(self, data, position)
 if not compressed or nil == expected or position ~= #data + 1 then return data end
 local result = self.inflater(self, expected, compressed)
 return result or data
end'''


@dataclass(frozen=True)
class CompressionCandidate:
    prefix: bytes
    wrapper_field: str
    inflater_field: str
    block_reader_field: str
    integer_reader_field: str


def discover_compression(text):
    """Propose an LZ-wrapper prefix and helper names from a narrow AST shape.

    Helper definitions and control flow are not proven by this match, so do not
    use the result alone as evidence of source equivalence or VM compatibility.
    """
    if not isinstance(text, str) or len(text.encode('utf8')) > MAX_SOURCE:
        raise Unsupported('source limit')
    from lua_parse import parse
    from luaparser import astnodes as N
    try:
        root = parse(text).body.body
        if len(root) != 1 or not isinstance(root[0], N.Return) or len(root[0].values) != 1:
            raise Unsupported('unexpected wrapper')
        invoke = root[0].values[0]
        if not isinstance(invoke, N.Invoke) or not isinstance(invoke.source, N.Table):
            raise Unsupported('unexpected wrapper')
        if len(invoke.source.fields) > MAX_FIELDS:
            raise Unsupported('wrapper field limit')
        # Parse a local function so the AST matches a table anonymous function's
        # parameters and body while deliberately ignoring the outer declaration.
        pattern = parse(_COMPRESSION_WRAPPER).body.body[0]
        fields = {}
        for field in invoke.source.fields:
            key = _key_name(field.key)
            if key is not None:
                if key in fields:
                    raise Unsupported('duplicate wrapper field')
                fields[key] = field.value
        found = []
        for key, fn in fields.items():
            if not isinstance(fn, N.AnonymousFunction):
                continue
            names, reverse = {}, {}
            if not (_match(pattern.args, fn.args, names, reverse)
                    and _match(pattern.body, fn.body, names, reverse)):
                continue
            if names['string'] != 'string' or names['sub'] != 'sub':
                continue
            if not all(isinstance(fields.get(names[name]), N.AnonymousFunction)
                       for name in ('inflater', 'blockreader', 'intreader')):
                continue
            found.append(CompressionCandidate(names['__literal_prefix__'], key,
                                              names['inflater'], names['blockreader'], names['intreader']))
        if len(found) != 1:
            raise Unsupported('no unique compression-wrapper candidate')
        return found[0]
    except Unsupported:
        raise
    except Exception as exc:
        raise Unsupported('invalid or unsupported wrapper') from exc
