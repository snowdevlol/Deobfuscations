"""Bounded syntactic observations about possible VM wrapper entry and environment.

These observations are deliberately not a binding or control-flow proof. In
particular, the same name can denote different locals, functions can be
reassigned, calls may be unreachable, and the loader can ignore its argument.
They never authorize source output or execute Lua.
"""
from luaparser import astnodes as N

from discover import _match
from exfuscator import _parse, _walk

MAX_CANDIDATES = 16

_ENTRY = _parse('local entry=loader(1,state); return factory(entry,{})(...)').body.body
_ENV = _parse('local environment=getfenv and getfenv(1) or _G').body.body[0]
_PIN_PREFIX = _parse('local env_alias=environment; local pin_alias=pins').body.body
_FACTORY = _parse('function factory(proto,upvalues) return function(...) return runner(proto,upvalues,proto.st,...) end end').body.body[0]
_RESOLVER = _parse('''function resolver(key,frame)
 local state=frame.st
 local cache=state.gm
 if not cache then cache={} state.gm=cache end
 local value=cache[key]
 if value~=nil then return value[1] end
 value=pins[key]
 cache[key]={value}
 return value
end''').body.body[0]


def _offset(node):
    token = getattr(node, 'first_token', None)
    start = getattr(token, 'start', None)
    return start if isinstance(start, int) and start >= 0 else None


def _matches(pattern, candidate):
    names = {}
    if _match(pattern, candidate, names, {}, {}, {}):
        return names
    return None


def _entry_route(tree):
    """Prove a limited lexical invocation shape, conditional on normal flow.

    This checks local declarations and all explicit AST reassignments/shadows,
    not reflective mutation, the loader's semantics or the VM dispatch.
    """
    statements = [s for s in tree.body.body if not isinstance(s, N.SemiColon)]
    if len(statements) != 1:
        return None
    top = statements[0]
    returned = isinstance(top, N.Return)
    if returned:
        if len(top.values) != 1:
            return None
        top = top.values[0]
    if (not isinstance(top, N.Call) or not isinstance(top.func, N.AnonymousFunction)
            or len(top.args) != 1 or not isinstance(top.args[0], N.Dots)
            or len(top.func.args) != 1 or not isinstance(top.func.args[0], N.Varargs)):
        return None
    block = top.func.body
    # Only unconditional `do` nesting, not arbitrary conditionals or loops.
    for _ in range(16):
        items = [s for s in block.body if not isinstance(s, N.SemiColon)]
        if len(items) == 1 and isinstance(items[0], N.Do):
            block = items[0].body
        else:
            break
    else:
        return None
    items = [s for s in block.body if not isinstance(s, N.SemiColon)]
    if len(items) < 2:
        return None
    names = _matches(_ENTRY, items[-2:])
    if not names:
        return None
    wanted = {names['loader'], names['factory']}
    if len(wanted) != 2:
        return None
    declarations, functions = {}, {}
    for stmt in items[:-2]:
        if (isinstance(stmt, N.LocalAssign) and len(stmt.targets) == 1
                and isinstance(stmt.targets[0], N.Name) and stmt.targets[0].id in wanted
                and not stmt.values):
            declarations[stmt.targets[0].id] = declarations.get(stmt.targets[0].id, 0) + 1
        if isinstance(stmt, N.Function) and isinstance(stmt.name, N.Name) and stmt.name.id in wanted:
            functions.setdefault(stmt.name.id, []).append(stmt)
    if any(declarations.get(n) != 1 or len(functions.get(n, ())) != 1 for n in wanted):
        return None
    factory = functions[names['factory']][0]
    f_names = _matches(_FACTORY, factory)
    if not f_names or f_names.get('st') != 'st':
        return None
    # Reject all explicit writes/shadows to these spellings elsewhere, even in
    # unrelated scopes. This is deliberately stronger than lexical resolution.
    for node in _walk(tree):
        if isinstance(node, N.LocalAssign):
            for target in node.targets:
                if isinstance(target, N.Name) and target.id in wanted:
                    if node not in items or len(node.targets) != 1 or node.values:
                        return None
        elif isinstance(node, N.Assign):
            if any(isinstance(t, N.Name) and t.id in wanted for t in node.targets):
                return None
        elif isinstance(node, (N.Function, N.LocalFunction)):
            if (isinstance(node.name, N.Name) and node.name.id in wanted
                    and node not in (functions[names['loader']][0], factory)):
                return None
        if isinstance(node, (N.Function, N.LocalFunction, N.AnonymousFunction)):
            if any(isinstance(a, N.Name) and a.id in wanted for a in node.args):
                return None
        elif isinstance(node, N.Fornum):
            if isinstance(node.target, N.Name) and node.target.id in wanted:
                return None
        elif isinstance(node, N.Forin):
            if any(isinstance(t, N.Name) and t.id in wanted for t in node.targets):
                return None
    # Lua's `local` must precede its function assignment in the same block.
    for name in wanted:
        decl_pos = next(i for i, s in enumerate(items) if isinstance(s, N.LocalAssign)
                        and len(s.targets) == 1 and isinstance(s.targets[0], N.Name)
                        and s.targets[0].id == name and not s.values)
        if decl_pos >= items.index(functions[name][0]):
            return None
    return {'loader': names['loader'], 'factory': names['factory'], 'runner': f_names['runner'],
            'loader_argument': 1, 'initial_upvalues': 'empty table', 'forwarded_arguments': '...',
            'outer_call_returns_result': returned,
            'scope': 'direct lexical bindings and wrapper invocation shape, conditional on reaching the final return',
            'limitations': 'loader-to-vault relation, environment, VM handlers, guards, reflection and equivalence remain unverified'}


def analyze_wrapper(tree):
    """Collect narrow AST shapes, recording ambiguity rather than resolving it."""
    entries, environments, factories, resolvers, print_pins = [], [], [], [], []
    counts = {'entry': 0, 'environment': 0, 'factory': 0, 'resolver': 0, 'print_pin': 0}

    def add(kind, items, value):
        counts[kind] += 1
        if len(items) < MAX_CANDIDATES:
            items.append(value)

    for node in _walk(tree):
        if isinstance(node, N.Block):
            statements = [s for s in node.body if not isinstance(s, N.SemiColon)]
            # Observe the literal pinning idiom, not a scope or dataflow proof.
            # Check only the first two statements to keep analysis linear.
            if len(statements) >= 2:
                names, reverse = {}, {}
                if _match(_PIN_PREFIX, statements[:2], names, reverse, {}, {}):
                    def print_index(value, base):
                        return (isinstance(value, N.Index) and isinstance(value.value, N.Name)
                                and value.value.id == base and isinstance(value.idx, N.String)
                                and value.idx.s == b'print')
                    for stmt in statements[2:]:
                        if (isinstance(stmt, N.Assign) and len(stmt.targets) == len(stmt.values) == 1
                                and print_index(stmt.targets[0], names['pin_alias'])
                                and print_index(stmt.values[0], names['env_alias'])):
                            add('print_pin', print_pins, {'environment': names['environment'],
                                'pin_table': names['pins'], 'offset': _offset(stmt), 'key': 'print'})
            for i, stmt in enumerate(statements):
                if isinstance(stmt, N.LocalAssign):
                    names = _matches(_ENV, stmt)
                    # Unlike local variable names, the spellings getfenv and
                    # _G are part of the observed expression. They may still
                    # be shadowed or rebound, which this analysis does not prove.
                    if names and names.get('getfenv') == 'getfenv' and names.get('_G') == '_G':
                        add('environment', environments, {'local': names['environment'], 'offset': _offset(stmt),
                            'expression': 'getfenv and getfenv(1) or _G'})
                    if i + 1 < len(statements) and isinstance(statements[i + 1], N.Return):
                        names = _matches(_ENTRY, [stmt, statements[i + 1]])
                        if names:
                            add('entry', entries, {'entry_local': names['entry'], 'loader': names['loader'],
                                'state': names['state'], 'factory': names['factory'], 'loader_argument': 1,
                                'offset': _offset(stmt), 'forwarded_arguments': '...', 'initial_upvalues': 'empty table'})
        elif isinstance(node, N.Function):
            names = _matches(_FACTORY, node)
            # Require the literal field name rather than treating it as a
            # renamed local, but make no claim about what that field contains.
            if names and names.get('st') == 'st':
                add('factory', factories, {'factory': names['factory'], 'runner': names['runner'],
                    'offset': _offset(node), 'state_field': 'st'})
            names = _matches(_RESOLVER, node)
            if names and names.get('st') == 'st' and names.get('gm') == 'gm':
                add('resolver', resolvers, {'resolver': names['resolver'], 'pin_table': names['pins'],
                    'offset': _offset(node), 'state_field': 'st', 'cache_field': 'gm'})
    return {
        'status': 'syntactic observations only; bindings and invocation unverified',
        'lexical_entry_route': _entry_route(tree),
        'entry_candidates': entries,
        'environment_candidates': environments,
        'factory_candidates': factories,
        'resolver_candidates': resolvers,
        'print_pin_candidates': print_pins,
        'candidate_counts': counts,
        'truncated': any(count > MAX_CANDIDATES for count in counts.values()),
        'limitations': [
            'candidate names are not resolved across lexical scopes or checked for reassignment',
            'loader argument 1 is not proven to select decoded vault entry or any particular prototype',
            'factory and runner identity, reachability, invocation and handler semantics are unverified',
            'getfenv, _G and any selected environment may be shadowed, rebound or modified',
            'the observations do not establish guard behavior, global bindings or equivalence',
        ],
    }
