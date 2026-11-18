"""Opt-in candidate entry-point preview, not a verified recovered program."""
from .vm_analysis import analyse_proto
from .vm_reconstruction import reconstruct


def readable_preview(chunk, status="PARTIAL_SUCCESS"):
    if status not in {"PARTIAL_SUCCESS", "UNSUPPORTED_OPCODE", "RECONSTRUCTION_ERROR"}:
        raise ValueError("invalid partial status")
    result = reconstruct(analyse_proto(chunk, 'main'), [0], connect_closures=True,
                         allow_ambiguous_empty=True, compact_dispatch=True)
    if not result.source:
        return None, result.reason
    bindings = ', '.join(sorted(result.runtime_bindings))
    text = ('-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.\n'
            f'-- Status: {status}\n'
            '-- This entry is not called; bindings and register names are synthetic.\n'
            '-- __herc_ambiguous_empty is an unknown empty-wire value, not a guessed constant.\n'
            '-- VM behavior and control flow may differ; do not execute unknown code.\n\n'
            f'local function candidate_entry({bindings})\n'
            '    return ' + result.source.replace('\n', '\n    ') + '\nend\n')
    return text, ''
