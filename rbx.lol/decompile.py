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
        if node[0] in ('while',) and _contains_goto(node[2]):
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
        ast = pass_andor(ast); ast = pass_loops(ast); ast = pass_ifs(ast); ast = pass_andor(ast); ast = pass_ifs(ast)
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
        nil_call = _find_nil_callee(ast)
        if nil_call is not None:
            raise Unsupported('unresolved nil function call in decompiled output: %r' % (nil_call,))
        nil_deref = _find_nil_dereference(ast)
        if nil_deref is not None:
            raise Unsupported('unresolved nil receiver in decompiled output: %r' % (nil_deref,))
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
    Namer(set(g for g in globs if isinstance(g, str))).name_func(main, set())

def decompile_source(src, log=lambda *a: None):
    vm = RBXVM(src, log)
    log('VM located: %d variants, entry variant %s, roles %s' % (len(vm.variant_ids), vm.entry_variant, {k: v for k, v in vm.roles.items() if k != 'loader'}))
    res = analyze(vm, log)
    main = decompile_function(res, 0, [])
    if main.error:
        raise ValueError('prototype 0: %s' % main.error)
    finalize(main)
    out = Printer().block(main.body, Ctx(main, 0))
    # no error comments in output — header only
    return out, main
