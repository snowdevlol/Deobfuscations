"""Opt-in candidate entry-point preview, not a verified recovered program."""
from .vm_analysis import analyse_proto
from .vm_reconstruction import reconstruct


def _synthetic_names(root):
    """Choose names that cannot shadow decoded global reads or writes.

    Scan the whole prototype tree because a nested function can reference a
    global hidden by any enclosing generated register or factory name.
    """
    globals_ = set()
    max_stack = 0
    todo = [root]
    while todo:
        chunk = todo.pop()
        todo.extend(chunk.Protos)
        max_stack = max(max_stack, min(chunk.MaxStack, 180))
        for inst in chunk.Instructions:
            if inst.opname in ("GETGLOBAL", "SETGLOBAL") and inst.g and isinstance(inst.F, int) and 0 <= inst.F < len(chunk.Constants):
                name = chunk.Constants[inst.F]
                if isinstance(name, str):
                    globals_.add(name)
    for suffix_count in range(65):
        prefix = "Arena" + "_" * suffix_count
        if all(prefix + str(i) not in globals_ for i in range(1, max_stack + 1)):
            break
    else:
        prefix = None  # Existing __herc_rN names cannot shadow allowed globals.
    factory = "__herc_candidate_entry" if "candidate_entry" in globals_ else "candidate_entry"
    return prefix, factory


def readable_preview(chunk, status="PARTIAL_SUCCESS"):
    if status not in {"PARTIAL_SUCCESS", "UNSUPPORTED_OPCODE", "RECONSTRUCTION_ERROR"}:
        raise ValueError("invalid partial status")
    prefix, factory = _synthetic_names(chunk)
    result = reconstruct(analyse_proto(chunk, 'main'), [0], connect_closures=True,
                         allow_ambiguous_empty=True, compact_dispatch=True, register_prefix=prefix)
    if not result.source:
        return None, result.reason
    bindings = ', '.join(sorted(result.runtime_bindings))
    text = ('-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.\n'
            f'-- Status: {status}\n'
            '-- This entry is not called; bindings and register names are synthetic.\n'
            '-- __herc_ambiguous_empty is an unknown empty-wire value, not a guessed constant.\n'
            '-- VM behavior and control flow may differ; do not execute unknown code.\n\n'
            f'local function {factory}({bindings})\n'
            '    return ' + result.source.replace('\n', '\n    ') + '\nend\n')
    return text, ''
