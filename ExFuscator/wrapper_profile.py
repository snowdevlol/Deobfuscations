"""Conservative outer result syntax evidence, not a VM or authenticity proof.

Classifies only a sole top-level anonymous vararg IIFE statement or return.
This doesn't prove that the decoded prototype is actually the invoked function,
that guards permit invocation, or any property of modified wrappers.
"""
from luaparser import astnodes as N


def inspect_wrapper_result(tree):
    result = {'classification': 'unknown', 'warning': 'Wrapper result behavior and VM binding are not established.'}
    if not isinstance(tree, N.Chunk) or not isinstance(tree.body, N.Block):
        return result
    statements = [s for s in tree.body.body if not isinstance(s, N.SemiColon)]
    if len(statements) != 1:
        return result
    stmt = statements[0]
    if isinstance(stmt, N.Return):
        if len(stmt.values) != 1:
            return result
        call = stmt.values[0]
        kind = 'direct-return-call'
    elif isinstance(stmt, N.Call):
        call = stmt
        kind = 'discarded-call-results'
    else:
        return result
    if not (isinstance(call, N.Call) and not call.wrapped and isinstance(call.func, N.AnonymousFunction)
            and len(call.func.args) == 1 and isinstance(call.func.args[0], N.Varargs)
            and len(call.args) == 1 and isinstance(call.args[0], N.Dots)):
        return result
    result['classification'] = kind
    result['warning'] = ('Syntactic outer wrapper observation only; not proof of VM binding, guard success or equivalence. '
                         + ('A call statement discards all call results; the VM-entry model does not reproduce that outer result policy.'
                            if kind == 'discarded-call-results' else
                            'The top-level return forwards this call; runtime behavior is unverified.'))
    return result
