import sys
from lift import *
from vmsem import RBXVM, analyze
from fold import fold_ast, pass_dead_locals
from structure import thread_jumps

HEADER = '--This File Deobfuscated at Vtrace \u2014 https://discord.gg/pymXGrrxDp\n'

def peep(e):
    if e[0] == 'call' and e[1][0] == 'idx' and e[1][2][0] == 'k' and isinstance(e[1][2][1], str) and e[2] and e[2][0] == e[1][1] \
       and e[1][1][0] in ('var', 'up', 'g'):
        return ('mcall', e[1][1], e[1][2][1], e[2][1:])

def _contains_goto(body):
    for node in body:
        if node[0] == 'goto':
            return True
        if node[0] == 'if' and (_contains_goto(node[2]) or (node[3] is not None and _contains_goto(node[3]))):
            return True
        if node[0] in ('while', 'forin') and _contains_goto(node[2] if node[0] == 'while' else node[3]):
            return True
        if node[0] == 'repeat' and _contains_goto(node[1]):
            return True
    return False


def _find_nil_callee(body):
    """Return the first call whose target became a literal nil during lifting."""
    found = []

    def inspect(e):
        if e[0] == 'call' and e[1] == ('k', None):
            found.append(e)
        return None

    def walk(nodes):
        for node in nodes:
            for expr in node_exprs(node):
                walk_expr(expr, inspect)
            for sub in sub_lists(node):
                walk(sub)

    walk(body)
    return found[0] if found else None


def _find_unresolved_multi(body):
    """Return a multiple-return placeholder that would otherwise print as nil."""
    found = []

    def inspect(expr):
        if expr[0] == 'multi':
            found.append(expr)
        return None

    def walk(nodes):
        for node in nodes:
            for expr in node_exprs(node):
                walk_expr(expr, inspect)
            for sub in sub_lists(node):
                walk(sub)

    walk(body)
    return found[0] if found else None


def _find_invalid_math_call(body):
    """Catch math calls whose required arguments were lost and became nil."""
    required = {'min': 1, 'max': 1, 'clamp': 3}
    found = []

    def inspect(expr):
        if expr[0] != 'call':
            return None
        fn = expr[1]
        if (fn[0] == 'idx' and fn[1] == ('g', 'math') and fn[2][0] == 'k'
                and fn[2][1] in required):
            name = fn[2][1]
            args = expr[2]
            if len(args) < required[name] or any(arg == ('k', None) for arg in args):
                found.append(expr)
        return None

    def walk(nodes):
        for node in nodes:
            for expr in node_exprs(node):
                walk_expr(expr, inspect)
            for sub in sub_lists(node):
                walk(sub)

    walk(body)
    return found[0] if found else None


def _nested_functions(main):
    """Collect the main function and every nested function value in its AST."""
    functions = []
    pending = [main]
    seen = set()
    while pending:
        fn = pending.pop()
        if id(fn) in seen:
            continue
        seen.add(id(fn))
        functions.append(fn)

        def collect_child(expr):
            if expr[0] == 'func':
                pending.append(expr[1])
            return None

        def visit(nodes):
            for node in nodes:
                for expr in node_exprs(node):
                    walk_expr(expr, collect_child)
                for sub in sub_lists(node):
                    visit(sub)

        visit(fn.body)
    return functions


def _is_nil_ast(expr):
    while expr and expr[0] == 'paren':
        expr = expr[1]
    return expr == ('k', None)


def _find_nil_var_callee(main):
    """Find calls through locals that are initialized nil and never assigned a value.

    Captured locals are shared Var objects between the parent and child Funcs, so
    scan every nested body before deciding whether a call target is definitely nil.
    """
    functions = _nested_functions(main)
    nil_defs = set()
    other_defs = set()

    def record(var, expr):
        (nil_defs if _is_nil_ast(expr) else other_defs).add(var)

    for fn in functions:
        def collect_writes(nodes):
            for node in nodes:
                if node[0] == 'local':
                    vars_, values = node[1], node[2]
                    if values is None or not values or (len(values) == 1 and _is_nil_ast(values[0])):
                        for var in vars_:
                            nil_defs.add(var)
                    elif len(values) == len(vars_):
                        for var, value in zip(vars_, values):
                            record(var, value)
                    else:
                        other_defs.update(vars_)
                elif node[0] == 's':
                    stmt = node[1]
                    if stmt[0] == 'asg':
                        for target in stmt[1]:
                            if target[0] == 'var':
                                record(target[1], stmt[2])
                for sub in sub_lists(node):
                    collect_writes(sub)

        collect_writes(fn.body)

    definitely_nil = nil_defs - other_defs
    found = []

    for fn in functions:
        def inspect(expr):
            if expr[0] != 'call':
                return None
            target = expr[1]
            while target and target[0] == 'paren':
                target = target[1]
            if target and target[0] == 'var' and target[1] in definitely_nil:
                found.append(expr)
            elif (target and target[0] == 'up' and isinstance(target[1], int)
                    and 0 <= target[1] < len(fn.upvars)
                    and fn.upvars[target[1]] in definitely_nil):
                found.append(expr)
            return None

        def walk(nodes):
            for node in nodes:
                for expr in node_exprs(node):
                    walk_expr(expr, inspect)
                for sub in sub_lists(node):
                    walk(sub)

        walk(fn.body)
    return found[0] if found else None


def _repair_recursive_nil_captures(main):
    """Restore self-recursive locals when a closure captures its own nil cell.

    Some VM prototypes split one cell into two SSA names: a local is emitted as
    nil, while the closure assigned to an alias captures that same cell and calls
    it recursively. When both Vars share a cell key, inserting the self-assignment
    after the function definition safely reconstructs Lua's forward declaration.
    """
    functions = _nested_functions(main)
    nil_vars = set()
    other_writes = set()

    def collect_writes(nodes):
        for node in nodes:
            if node[0] == 'local':
                vars_, values = node[1], node[2]
                if values is None or not values or (len(values) == 1 and _is_nil_ast(values[0])):
                    nil_vars.update(vars_)
                elif len(values) == len(vars_):
                    for var, value in zip(vars_, values):
                        (nil_vars if _is_nil_ast(value) else other_writes).add(var)
                else:
                    other_writes.update(vars_)
            elif node[0] == 's' and node[1][0] == 'asg':
                stmt = node[1]
                for target in stmt[1]:
                    if target[0] == 'var':
                        (nil_vars if _is_nil_ast(stmt[2]) else other_writes).add(target[1])
            for sub in sub_lists(node):
                collect_writes(sub)

    for fn in functions:
        collect_writes(fn.body)
    candidates = nil_vars - other_writes
    repairs = {}

    def calls_upvalue(child, index):
        found = []

        def inspect(expr):
            if expr[0] == 'call' and expr[1] == ('up', index):
                found.append(expr)
            return None

        def walk(nodes):
            for node in nodes:
                for expr in node_exprs(node):
                    walk_expr(expr, inspect)
                for sub in sub_lists(node):
                    walk(sub)

        walk(child.body)
        return bool(found)

    for fn in functions:
        def find_definitions(nodes):
            for node in nodes:
                if (node[0] == 'local' and len(node[1]) == 1 and node[2]
                        and len(node[2]) == 1 and node[2][0][0] == 'func'):
                    target = node[1][0]
                    child = node[2][0][1]
                    for candidate in candidates:
                        if candidate is target or candidate.key != target.key:
                            continue
                        for index, upvar in enumerate(child.upvars):
                            if upvar is candidate and calls_upvalue(child, index):
                                repairs[(id(fn), id(node))] = (candidate, target)
                                break
                        if (id(fn), id(node)) in repairs:
                            break
                for sub in sub_lists(node):
                    find_definitions(sub)

        find_definitions(fn.body)

    if not repairs:
        return 0
    forward_decls = {captured for captured, _target in repairs.values()}

    def rewrite(nodes, fn):
        out = []
        for node in nodes:
            if node[0] == 'if':
                node = ('if', node[1], rewrite(node[2], fn), rewrite(node[3], fn) if node[3] is not None else None)
            elif node[0] == 'while':
                node = ('while', node[1], rewrite(node[2], fn))
            elif node[0] == 'repeat':
                node = ('repeat', rewrite(node[1], fn), node[2])
            if (node[0] == 'local' and len(node[1]) == 1 and node[1][0] in forward_decls
                    and node[2] and len(node[2]) == 1 and _is_nil_ast(node[2][0])):
                node = ('local', node[1], None)
            out.append(node)
            repair = repairs.get((id(fn), id(node)))
            if repair:
                captured, target = repair
                out.append(('s', ('asg', [('var', captured)], ('var', target))))
        return out

    for fn in functions:
        fn.body = rewrite(fn.body, fn)
    return len(repairs)


def _find_nil_dereference(body):
    """Return the first property/index or method access whose receiver is nil."""
    found = []

    def inspect(e):
        if e[0] == 'idx' and e[1] == ('k', None):
            found.append(e)
        elif e[0] == 'mcall' and e[1] == ('k', None):
            found.append(e)
        return None

    def walk(nodes):
        for node in nodes:
            for expr in node_exprs(node):
                walk_expr(expr, inspect)
            for sub in sub_lists(node):
                walk(sub)

    walk(body)
    return found[0] if found else None


def _find_primitive_dereference(body):
    """Return indexing/method access on a primitive that cannot be a receiver."""
    found = []

    def inspect(e):
        if e[0] in ('idx', 'mcall') and e[1][0] == 'k' and type(e[1][1]) in (bool, int, float):
            found.append(e)
        return None

    def walk(nodes):
        for node in nodes:
            for expr in node_exprs(node):
                walk_expr(expr, inspect)
            for sub in sub_lists(node):
                walk(sub)

    walk(body)
    return found[0] if found else None


def _find_lost_iterator_state(body):
    """Catch a pairs/ipairs iterator later called with a nil state argument."""
    iterators = {}

    def statement(node):
        return node[1] if node[0] == 's' else node

    def collect(nodes):
        for node in nodes:
            st = statement(node)
            if st[0] == 'asg' and len(st[1]) == 1 and st[1][0][0] == 'var':
                expr = st[2]
                while expr[0] == 'paren':
                    expr = expr[1]
                if expr[0] == 'call' and expr[1] in (('g', 'pairs'), ('g', 'ipairs')) and expr[2]:
                    state = expr[2][0]
                    if state != ('k', None):
                        iterators[st[1][0][1]] = state
            for sub in sub_lists(node):
                collect(sub)

    collect(body)
    found = []

    def inspect(e):
        if e[0] == 'call' and e[1][0] == 'var' and e[1][1] in iterators and e[2] and e[2][0] == ('k', None):
            found.append(e)
        return None

    def walk(nodes):
        for node in nodes:
            for expr in node_exprs(node):
                walk_expr(expr, inspect)
            for sub in sub_lists(node):
                walk(sub)

    walk(body)
    return found[0] if found else None


def _state_machine_body(blocks):
    """Faithfully emit a CFG as a Lua-compatible dispatcher when structuring fails.

    The pretty structurer intentionally favours readable if/loop recovery. For
    irreducible graphs it can leave `goto` markers, which the printer used to drop
    silently. This fallback keeps every block and edge without relying on Lua's
    dialect-specific goto support.
    """
    ids = sorted(blocks)
    if not ids:
        return []

    pc = Var(('dispatch',))
    pc.name = '_flow_pc'

    # Registers that cross dispatcher iterations must be declared outside the
    # while body. A local declaration inside a case would be recreated every
    # iteration and would erase values that a later block is supposed to read.
    live_vars = set()
    for block in blocks.values():
        for st in block.stmts:
            for expr in stmt_exprs(st):
                live_vars.update(v for v in vars_in(expr) if v.param is None)
            if st[0] == 'asg':
                live_vars.update(t[1] for t in st[1] if t[0] == 'var' and t[1].param is None)
        for expr in term_exprs(block.term):
            live_vars.update(v for v in vars_in(expr) if v.param is None)
    live_vars.discard(pc)

    def set_pc(target):
        return ('s', ('asg', [('var', pc)], ('k', target)))

    chain = [('break',)]
    for bid in reversed(ids):
        block = blocks[bid]
        body = [('s', st) for st in block.stmts]
        term = block.term
        if term[0] == 'ret':
            body.append(('return', list(term[1])))
        elif term[0] == 'goto':
            body.append(set_pc(term[1]))
        elif term[0] == 'cond':
            body.append(('if', term[1], [set_pc(term[2])], [set_pc(term[3])]))
        else:
            # Unknown terminators are not silently erased; fail closed out of the loop.
            body.append(('break',))
        condition = ('cmp', '==', ('var', pc), ('k', bid))
        chain = [('if', condition, body, chain)]
    entry = ids[0]
    declarations = [('local', sorted(live_vars, key=lambda v: v.uid), None)] if live_vars else []
    declarations.append(('local', [pc], [('k', entry)]))
    return declarations + [('while', ('k', True), chain)]


def decompile_function(res, gi, upvars, stack=()):
    f = Func(gi); f.upvars = upvars
    if gi not in res:
        f.error = 'prototype %s was not reachable / could not be analysed' % gi; return f
    r = res[gi]; proto = r['proto']
    if not any(r.get('sem', [])):
        errors = r.get('errors', {})
        first_pc = min(errors) if errors else 'unknown'
        detail = errors.get(first_pc, 'no successful symbolic instruction results')
        f.error = 'all VM instructions failed symbolic analysis (first failure at pc %s: %s)' % (first_pc, detail)
        return f
    f.vararg = bool(proto['va'])
    try:
        fn = build_function(r)
        var_of = build_webs(fn)
        simplify(fn, peep)
        thread_jumps(fn['blocks'])
        reduce_conditions(fn['blocks'])
        # Never silently discard control flow. Use a program-counter dispatcher
        # when the readable structurer leaves jumps or cannot represent the graph.
        try:
            st = Structurer(fn['blocks'])
            ast = st.run()
        except (KeyError, IndexError, AssertionError, TypeError, ValueError):
            ast = _state_machine_body(fn['blocks'])
        if _contains_goto(ast):
            ast = _state_machine_body(fn['blocks'])
        params = {}
        for v in var_of.values():
            if v.param is not None: params[v.param] = v
        f.params = [params.get(i) or Var(('r', 0, i)) for i in range(proto['np'])]
        ast = fold_ast(ast)
        ast = pass_strip_prelude(ast)
        ast = fold_ast(ast)
        ast = pass_andor(ast); ast = pass_generic_for(ast); ast = pass_loops(ast); ast = pass_ifs(ast); ast = pass_andor(ast); ast = pass_ifs(ast)
        ast = pass_strip_trailing_return(ast)
        ast = pass_dead_locals(ast); ast = pass_dead_locals(ast)
        # extra pass: strip any remaining pure junk after folds
        ast = pass_strip_prelude(ast)
        # closures -> child functions
        def conv(e):
            if e[0] == 'closure':
                ups = []
                for u in e[3]:
                    if u[0] == 'var': ups.append(u[1])
                    elif u[0] == 'upref': ups.append(upvars[u[1]] if u[1] < len(upvars) else Var(('u', u[1])))
                    else: ups.append(Var(('k', 0)))
                if e[1] in stack + (gi,):
                    ch = Func(e[1]); ch.upvars = ups
                else:
                    try:
                        ch = decompile_function(res, e[1], ups, stack + (gi,))
                    except Exception:
                        ch = Func(e[1]); ch.upvars = ups
                return ('func', ch, [('var', u) for u in ups])
        ast = ast_map_exprs(ast, lambda e: walk_expr(e, conv))
        unresolved_multi = _find_unresolved_multi(ast)
        if unresolved_multi is not None:
            raise Unsupported('unresolved multi-result expression would be emitted as nil: %r' % (unresolved_multi,))
        nil_call = _find_nil_callee(ast)
        if nil_call is not None:
            raise Unsupported('unresolved nil function call in decompiled output: %r' % (nil_call,))
        invalid_math_call = _find_invalid_math_call(ast)
        if invalid_math_call is not None:
            raise Unsupported('math function lost required arguments in decompiled output: %r' % (invalid_math_call,))
        nil_deref = _find_nil_dereference(ast)
        if nil_deref is not None:
            raise Unsupported('unresolved nil receiver in decompiled output: %r' % (nil_deref,))
        primitive_deref = _find_primitive_dereference(ast)
        if primitive_deref is not None:
            raise Unsupported('invalid primitive receiver in decompiled output: %r' % (primitive_deref,))
        lost_iterator_state = _find_lost_iterator_state(ast)
        if lost_iterator_state is not None:
            raise Unsupported('pairs/ipairs iterator was called with a nil state after its source table was recovered')
        f.body = ast
    except (Unsupported, RecursionError, KeyError, IndexError, ValueError, AssertionError, TypeError, AttributeError, RuntimeError) as ex:
        import traceback
        f.error = 'failed to decompile (%s: %s)' % (type(ex).__name__, ex)
        f.body = []
        f.trace = traceback.format_exc()
    return f

def finalize(main):
    def decl(f):
        pass_declare(f)
        def walk(b):
            for n in b:
                for e in node_exprs(n):
                    def v(x):
                        if x[0] == 'func': decl(x[1])
                    walk_expr(e, v)
                for sl in sub_lists(n): walk(sl)
        walk(f.body)
    decl(main)
    globs = set(); collect_globals(main, globs)
    namer = Namer(set(g for g in globs if isinstance(g, str)))
    namer.name_func(main, set())
    main.name_report = namer.report


def _find_nested_error(main):
    errors = []

    def inspect_function(fn):
        if fn.error:
            errors.append(fn.error)
            return
        def inspect_expr(expr):
            if expr[0] == 'func':
                inspect_function(expr[1])
            return None
        def walk(nodes):
            for node in nodes:
                for expr in node_exprs(node):
                    walk_expr(expr, inspect_expr)
                for sub in sub_lists(node):
                    walk(sub)
        walk(fn.body)

    inspect_function(main)
    return errors[0] if errors else None


def decompile_source(src, log=lambda *a: None):
    import time as _time
    _t0 = _time.time()
    vm = RBXVM(src, log)
    log('timing: load+locate VM %.1fs' % (_time.time() - _t0))
    log('VM located: %d variants, entry variant %s, roles %s' % (len(vm.variant_ids), vm.entry_variant, {k: v for k, v in vm.roles.items() if k != 'loader'}))
    _t1 = _time.time()
    res = analyze(vm, log)
    log('timing: symbolic analyze %.1fs' % (_time.time() - _t1))
    _t2 = _time.time()
    main = decompile_function(res, 0, [])
    log('timing: decompile+structure %.1fs' % (_time.time() - _t2))
    if main.error:
        raise ValueError('prototype 0: %s' % main.error)
    _t4 = _time.time()
    finalize(main)
    for var, name, confidence, reasons in getattr(main, 'name_report', []):
        log('name %s -> %s (confidence=%d; %s)' % (repr(var), name, confidence, ', '.join(reasons)))
    nested_error = _find_nested_error(main)
    if nested_error:
        raise ValueError('nested prototype: %s' % nested_error)
    _repair_recursive_nil_captures(main)
    from semantic import find_potential_stale_exports
    main.warnings = find_potential_stale_exports(main)
    nil_var_call = _find_nil_var_callee(main)
    if nil_var_call is not None:
        raise ValueError('decompiled output calls a local that is provably nil: %r' % (nil_var_call,))
    _t3 = _time.time()
    log('timing: finalize+checks %.1fs' % (_t3 - _t4))
    out = Printer().block(main.body, Ctx(main, 0))
    log('timing: print %.1fs, total %.1fs' % (_time.time() - _t3, _time.time() - _t0))
    # no error comments in output — header only
    return out, main

