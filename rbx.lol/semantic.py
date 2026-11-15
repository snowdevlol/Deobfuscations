"""Conservative semantic naming and reference analysis for rbx.lol's lifted AST.

The module only changes names through the existing Var objects in lift.Namer;
it never rewrites expressions or control flow.  Inferences carry confidence
scores and are applied only above the caller's threshold.
"""

from lift import node_exprs, sub_lists, walk_expr


FUNCTION_PARAMETERS = {
    'Clamp': ['value', 'minimum', 'maximum'],
    'DeepCopy': ['source'],
    'GetRoot': ['character'],
    'GetDistance': ['firstPart', 'secondPart'],
    'CreateTween': ['instance', 'duration', 'properties'],
    'TrackConnection': ['connection'],
    'CreateInstance': ['className', 'properties', 'parent'],
    'GetPlayersInRange': ['maxDistance'],
    'SortByDistance': ['players'],
    'FormatNumber': ['value'],
    'CalculatePercentage': ['value', 'total'],
    'CreateNotification': ['message', 'duration'],
    'SetupPlayerTracking': ['player'],
}


def _scope_nodes(body):
    """Walk statements in one lexical function, excluding nested Func bodies."""
    for node in body:
        yield node
        for child in sub_lists(node):
            yield from _scope_nodes(child)


def _child_functions(fn):
    found = []
    seen = set()

    def in_body(body):
        for node in body:
            for expr in node_exprs(node):
                def collect(x):
                    if x[0] == 'func' and id(x[1]) not in seen:
                        seen.add(id(x[1]))
                        found.append(x[1])
                    return None
                walk_expr(expr, collect)
            for child in sub_lists(node):
                in_body(child)

    in_body(fn.body)
    return found


def _all_functions(root):
    result = []
    pending = [root]
    seen = set()
    while pending:
        fn = pending.pop()
        if id(fn) in seen:
            continue
        seen.add(id(fn))
        result.append(fn)
        pending.extend(_child_functions(fn))
    return result


def _scope_bindings(fn):
    """Resolve stable local function definitions and simple variable aliases."""
    definitions = {}
    aliases = {}
    table_defs = {}

    def bind(var, expr):
        if expr[0] == 'func':
            definitions.setdefault(var, set()).add(expr[1])
        elif expr[0] == 'var':
            aliases.setdefault(var, set()).add(expr[1])
        if expr[0] in ('tkv', 'tablelit', 'newtable'):
            table_defs.setdefault(var, []).append(expr)

    for node in _scope_nodes(fn.body):
        if node[0] == 'local' and node[2]:
            for var, expr in zip(node[1], node[2]):
                bind(var, expr)
        elif node[0] == 's' and node[1][0] == 'asg':
            stmt = node[1]
            if len(stmt[1]) == 1 and stmt[1][0][0] == 'var':
                bind(stmt[1][0][1], stmt[2])

    def resolve(var, seen=None):
        seen = set() if seen is None else seen
        if var in seen:
            return None
        seen.add(var)
        funcs = definitions.get(var, set())
        if len(funcs) == 1:
            return next(iter(funcs))
        if funcs:
            return None
        targets = aliases.get(var, set())
        if len(targets) == 1:
            return resolve(next(iter(targets)), seen)
        return None

    function_vars = {}
    all_vars = set(definitions) | set(aliases)
    for var in all_vars:
        target = resolve(var)
        if target is not None:
            function_vars[var] = target
    return function_vars, table_defs


def _return_export_hints(fn):
    """Map uniquely exported table fields to their actual Var identities."""
    names = {}
    function_names = {}
    for node in _scope_nodes(fn.body):
        if node[0] != 'return':
            continue
        for expr in node[1]:
            if expr[0] != 'tkv':
                continue
            for key, value in expr[1]:
                if key[0] != 'k' or not isinstance(key[1], str):
                    continue
                field = key[1]
                if value[0] == 'var':
                    names.setdefault(value[1], set()).add(field)
                elif value[0] == 'func':
                    function_names.setdefault(id(value[1]), set()).add(field)
    hints = {var: (next(iter(fields)), 1.0) for var, fields in names.items() if len(fields) == 1}
    f_hints = {fid: (next(iter(fields)), 1.0) for fid, fields in function_names.items() if len(fields) == 1}
    return hints, f_hints


def _expr_path(expr):
    if expr[0] == 'g':
        return expr[1]
    if expr[0] == 'idx' and expr[2][0] == 'k' and isinstance(expr[2][1], str):
        parent = _expr_path(expr[1])
        return parent + '.' + expr[2][1] if parent else None
    return None


def _features(fn):
    result = {
        'calls': [], 'methods': [], 'properties': set(), 'table_keys': set(),
        'table_key_sets': [], 'write_fields': set(), 'table_writes': [],
        'returns': set(), 'magnitude_sub': False, 'insert_vars': set(),
        'iterator_vars': set(), 'clear_vars': set(), 'call_vars': set(), 'globals': set(),
    }

    def resolved_var(expr):
        if expr[0] == 'var':
            return expr[1]
        if expr[0] == 'up' and isinstance(expr[1], int) and 0 <= expr[1] < len(fn.upvars):
            return fn.upvars[expr[1]]
        return None

    def inspect(expr):
        kind = expr[0]
        if kind == 'g':
            result['globals'].add(expr[1])
        elif kind == 'call':
            path = _expr_path(expr[1])
            result['calls'].append((path, expr[2]))
            target = resolved_var(expr[1])
            if target is not None:
                result['call_vars'].add(target)
            if path == 'table.insert' and expr[2]:
                target = resolved_var(expr[2][0])
                if target is not None: result['insert_vars'].add(target)
            if path == 'table.clear' and expr[2]:
                target = resolved_var(expr[2][0])
                if target is not None: result['clear_vars'].add(target)
            if path in ('ipairs', 'pairs') and expr[2]:
                target = resolved_var(expr[2][0])
                if target is not None: result['iterator_vars'].add(target)
        elif kind == 'mcall':
            result['methods'].append((expr[2], expr[1], expr[3]))
        elif kind == 'idx' and expr[2][0] == 'k' and isinstance(expr[2][1], str):
            result['properties'].add(expr[2][1])
            base = expr[1]
            if expr[2][1] == 'Magnitude' and base[0] == 'bin' and base[1] == '-':
                result['magnitude_sub'] = True
        elif kind == 'tkv':
            keys = {k[1] for k, _ in expr[1] if k[0] == 'k' and isinstance(k[1], str)}
            result['table_keys'].update(keys)
            result['table_key_sets'].append(keys)
        return None

    for node in _scope_nodes(fn.body):
        if node[0] == 'return':
            result['returns'].update(e[1] for e in node[1] if e[0] == 'var')
        if node[0] == 's' and node[1][0] == 'setidx':
            _tag, obj, key, value = node[1]
            if key[0] == 'k' and isinstance(key[1], str):
                result['write_fields'].add(key[1])
            if obj[0] == 'var':
                result['table_writes'].append((obj[1], key, value))
        for expr in node_exprs(node):
            walk_expr(expr, inspect)
    return result


def _is_param_property(receiver, fn, prop):
    aliases = set(fn.params)
    changed = True
    while changed:
        changed = False
        for node in _scope_nodes(fn.body):
            pairs = []
            if node[0] == 'local' and node[2]:
                pairs.extend(zip(node[1], node[2]))
            elif node[0] == 's' and node[1][0] == 'asg' and len(node[1][1]) == 1 and node[1][1][0][0] == 'var':
                pairs.append((node[1][1][0][1], node[1][2]))
            for target, value in pairs:
                if value[0] == 'var' and value[1] in aliases and target not in aliases:
                    aliases.add(target)
                    changed = True
    return (receiver[0] == 'idx' and receiver[1][0] == 'var'
            and receiver[1][1] in aliases and receiver[2] == ('k', prop))


def _function_candidate(fn, feat, recursive, recursive_vars, connection_tables):
    call_names = {name for name, _args in feat['calls'] if name}
    methods = {name for name, _receiver, _args in feat['methods']}
    fields = feat['table_keys'] | feat['write_fields']
    params = len(fn.params)

    if params == 3 and {'math.max', 'math.min'} <= call_names:
        return 'Clamp', 0.96
    if recursive and ('pairs' in call_names or 'pairs' in feat['globals']) and 'type' in call_names and feat['table_writes']:
        return 'DeepCopy', 0.96
    if any(name == 'FindFirstChild' and args and args[0] == ('k', 'HumanoidRootPart')
           for name, _receiver, args in feat['methods']):
        return 'GetRoot', 0.94
    if feat['magnitude_sub'] and any(x[0] == 'return' for x in _scope_nodes(fn.body)):
        return 'GetDistance', 0.93
    if {'Create', 'Play'} <= methods and 'TweenInfo.new' in call_names:
        return 'CreateTween', 0.96
    if any(var in connection_tables for var in feat['insert_vars'] & set(fn.upvars)):
        return 'TrackConnection', 0.96
    if 'Instance.new' in call_names and ('pairs' in call_names or 'pairs' in feat['globals']) and 'Parent' in fields:
        return 'CreateInstance', 0.97
    if {'Objects', 'Players', 'Settings', 'SessionId', 'StartedAt'} <= fields:
        return 'InitializeCache', 0.97
    if ('GetPlayers' in methods and 'UserId' in feat['properties'] and 'Players' in fields
            and feat['table_writes']):
        return 'UpdatePlayerCache', 0.94
    connected_character_events = set()
    for name, receiver, _args in feat['methods']:
        if name == 'Connect':
            for event in ('CharacterAdded', 'CharacterRemoving'):
                if _is_param_property(receiver, fn, event):
                    connected_character_events.add(event)
    if connected_character_events == {'CharacterAdded', 'CharacterRemoving'}:
        return 'SetupPlayerTracking', 0.96
    return None, 0.0


def _connection_tables(functions):
    inserts, cleared, iterator_disconnect = set(), set(), set()
    for fn in functions:
        feat = _features(fn)
        inserts.update(feat['insert_vars'])
        cleared.update(feat['clear_vars'])
        if 'Disconnect' in {name for name, _receiver, _args in feat['methods']}:
            iterator_disconnect.update(feat['iterator_vars'])
    return inserts & cleared & iterator_disconnect


def _table_role_hints(fn, table_defs, connection_tables):
    hints = {}
    for var in connection_tables:
        hints[var] = ('Connections', 0.97)

    feat = _features(fn)
    for var, exprs in table_defs.items():
        keys = set()
        for expr in exprs:
            if expr[0] == 'tkv':
                keys.update(k[1] for k, _ in expr[1] if k[0] == 'k' and isinstance(k[1], str))
        if {'Enabled', 'Smoothness', 'MaxDistance', 'UpdateRate'} <= keys:
            hints[var] = ('defaultSettings', 0.95)
        elif {'Objects', 'Players', 'Settings', 'SessionId', 'StartedAt'} <= keys:
            hints.setdefault(var, ('newCache', 0.94))
        elif {'Id', 'Uptime', 'PlayerCount', 'PlaceId', 'JobId', 'Timestamp'} <= keys:
            hints[var] = ('sessionInformation', 0.96)
        elif len(keys & {'Size', 'Position', 'BackgroundColor3', 'BorderSizePixel', 'TextColor3', 'Text', 'TextSize', 'Font'}) >= 3:
            hints[var] = ('uiProperties', 0.90)

    inserts = feat['insert_vars']
    if 'GetPlayers' in {name for name, _receiver, _args in feat['methods']} and 'Magnitude' in feat['properties']:
        for var in inserts & feat['returns']:
            hints.setdefault(var, ('nearbyPlayers', 0.89))

    for var, key, value in feat['table_writes']:
        user_id_key = (key[0] == 'idx' and key[1][0] == 'var' and key[2] == ('k', 'UserId'))
        if user_id_key and value[0] == 'call':
            hints.setdefault(var, ('playersByUserId', 0.92))
    return hints


def analyze_scope(fn, threshold=0.80):
    """Return confident Var/function/parameter hints for one lexical function."""
    function_vars, table_defs = _scope_bindings(fn)
    export_vars, exported_functions = _return_export_hints(fn)
    descendants = _all_functions(fn)
    conn_tables = _connection_tables(descendants)

    var_hints = dict(export_vars)
    function_hints = dict(exported_functions)
    features_by_func = {id(child): _features(child) for child in descendants}
    role_hints = _table_role_hints(fn, table_defs, conn_tables)
    for var, hint in role_hints.items():
        if var not in var_hints and hint[1] >= threshold:
            var_hints[var] = hint

    recursive_calls = {}
    # Lifted closure references may use a distinct Var object for the same
    # captured cell.  Compare stable AST keys here, not Python object identity.
    function_vars_by_key = {var.key: target for var, target in function_vars.items()}
    for child in descendants[1:]:
        feat = features_by_func[id(child)]
        called = set()
        for var in feat['call_vars']:
            if function_vars_by_key.get(var.key) is child:
                called.add(var)
        recursive = bool(called)
        if recursive:
            recursive_calls[id(child)] = called
        name, confidence = _function_candidate(child, feat, recursive, called, conn_tables)
        if name is None or confidence < threshold:
            continue
        function_hints.setdefault(id(child), (name, confidence))
        bound_vars = [var for var, target in function_vars.items() if target is child]
        if not bound_vars:
            continue
        # Prefer the actual recursive alias in a forward declaration. This keeps
        # the recursive reference and declaration attached to the same Var.
        recursive_aliases = [var for var in called if var in bound_vars]
        if recursive_aliases:
            canonical = recursive_aliases[0]
            var_hints.setdefault(canonical, (name, confidence))
            for bound in bound_vars:
                if bound is not canonical and bound not in var_hints:
                    impl = name[0].lower() + name[1:] + 'Implementation'
                    var_hints[bound] = (impl, max(0.82, confidence - 0.12))
        else:
            for bound in bound_vars:
                var_hints.setdefault(bound, (name, confidence))

    # Export keys are authoritative, including when the exported Var is a simple
    # alias of a function defined in this scope.
    for var, hint in export_vars.items():
        target = function_vars.get(var)
        if target is not None:
            function_hints[id(target)] = hint

    return {
        'variables': {v: hint for v, hint in var_hints.items() if hint[1] >= threshold},
        'functions': {fid: hint for fid, hint in function_hints.items() if hint[1] >= threshold},
        'parameters': {fid: FUNCTION_PARAMETERS.get(name, [])
                       for fid, (name, _score) in function_hints.items()
                       if name in FUNCTION_PARAMETERS and _score >= threshold},
        'confidence': {v: score for v, (_name, score) in var_hints.items() if score >= threshold},
    }


def _table_value(expr, local_defs, seen=None):
    seen = set() if seen is None else seen
    if expr[0] in ('tkv', 'tablelit', 'newtable'):
        return True
    if expr[0] == 'var' and expr[1] not in seen:
        seen.add(expr[1])
        defs = local_defs.get(expr[1], [])
        return bool(defs) and all(_table_value(d, local_defs, seen.copy()) for d in defs)
    return False


def _function_reassignment(fn, target):
    local_defs = {}
    for node in _scope_nodes(fn.body):
        if node[0] == 'local' and node[2]:
            for var, expr in zip(node[1], node[2]):
                local_defs.setdefault(var, []).append(expr)
    for node in _scope_nodes(fn.body):
        if node[0] == 's' and node[1][0] == 'setup':
            index, value = node[1][1], node[1][2]
            if isinstance(index, int) and 0 <= index < len(fn.upvars) and fn.upvars[index] is target:
                if value != ('var', target) and _table_value(value, local_defs):
                    return True
        if node[0] == 's' and node[1][0] == 'asg':
            stmt = node[1]
            if any(t[0] == 'var' and t[1] is target for t in stmt[1]):
                if stmt[2] != ('var', target) and _table_value(stmt[2], local_defs):
                    return True
    return False


def find_potential_stale_exports(main):
    """Warn when an exported table value can be replaced by an exported closure.

    This is diagnostic only: no AST or runtime behavior is changed.
    """
    functions = _all_functions(main)
    function_by_var = {}
    for fn in functions:
        local_map, _ = _scope_bindings(fn)
        function_by_var.update(local_map)

    exported_values = {}
    exported_functions = {}
    for node in _scope_nodes(main.body):
        if node[0] != 'return':
            continue
        for expr in node[1]:
            if expr[0] != 'tkv':
                continue
            for key, value in expr[1]:
                if key[0] != 'k' or not isinstance(key[1], str):
                    continue
                if value[0] == 'var':
                    exported_values[key[1]] = value[1]
                    if value[1] in function_by_var:
                        exported_functions[key[1]] = function_by_var[value[1]]
                elif value[0] == 'func':
                    exported_functions[key[1]] = value[1]

    def called_functions(fn):
        targets = set()
        for node in _scope_nodes(fn.body):
            for expr in node_exprs(node):
                def visit(x):
                    if x[0] == 'call':
                        callee = x[1]
                        var = callee[1] if callee[0] == 'var' else None
                        if callee[0] == 'up' and isinstance(callee[1], int) and callee[1] < len(fn.upvars):
                            var = fn.upvars[callee[1]]
                        if var in function_by_var:
                            targets.add(function_by_var[var])
                    return None
                walk_expr(expr, visit)
        return targets

    reachable = {}
    for export_name, root in exported_functions.items():
        seen = set()
        pending = [root]
        while pending:
            fn = pending.pop()
            if id(fn) in seen:
                continue
            seen.add(id(fn))
            reachable.setdefault(export_name, []).append(fn)
            pending.extend(called_functions(fn))

    warnings = []
    for field, var in exported_values.items():
        for export_name, called in reachable.items():
            source = next((fn for fn in called if _function_reassignment(fn, var)), None)
            if source is None:
                continue
            reassigner = next((name for name, fn in function_by_var.items() if fn is source), None)
            reassigner_name = getattr(reassigner, 'name', None) or 'a reachable local function'
            warnings.append(
                "possible stale exported reference: field '%s' captures local '%s', "
                "which exported function '%s' may replace with a new table via '%s'; "
                "the decompiler left behavior unchanged" % (
                    field, getattr(var, 'name', None) or 'table', export_name, reassigner_name))
            break
    return warnings
