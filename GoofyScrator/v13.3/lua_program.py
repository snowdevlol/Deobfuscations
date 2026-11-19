"""Experimental linker for the restricted, source-producing VM subset.

Input consists of verified IR, not Lua source. This is not connected to the
sample inspector: the sample's constant provenance and runtime conditions have
not been proved. Unsupported behavior rejects the entire program in memory.

external_environment is an opt-in interface: the caller must supply the real,
truthy initial environment, and prove that external getfenv/setfenv/debug or
native-closure behavior cannot observe or alter per-closure environments.
Those conditions have NOT been established for the external sample.
"""
from inspect_v13 import MAX_DECODED, Unsupported
from lua_subset import lower_subset


def lower_program(root, expressions, *, verified_compiler=False, verified_literals=False, verified_runtime=False, control_flow="acyclic", verified_cache=False, external_environment=False):
    if verified_compiler is not True or verified_literals is not True or verified_runtime is not True:
        raise Unsupported('compiler, literal provenance and runtime mode must be verified')
    if type(external_environment) is not bool:
        raise Unsupported('invalid external environment flag')
    if not isinstance(root, dict) or not isinstance(root.get(b's'), dict):
        raise Unsupported('invalid linked program prototypes')
    prototypes = root[b's']
    entry = root.get(b'v')
    if type(entry) is not int or not 1 <= entry <= 2**53 - 1 or entry not in prototypes:
        raise Unsupported('invalid linked program entry')
    if not isinstance(prototypes[entry], dict) or prototypes[entry].get(b'p') != []:
        raise Unsupported('linked program entry must not have inherited cells')
    pending, built = {entry}, {}
    size = 0
    while pending:
        ident = min(pending)
        pending.remove(ident)
        if ident in built:
            continue
        if type(ident) is not int or not 1 <= ident <= 2**53 - 1:
            raise Unsupported('invalid linked closure ID')
        if len(built) >= 10000:
            raise Unsupported('linked closure limit exceeded')
        discovered = set()
        source = lower_subset(root, ident, expressions, verified_compiler=True,
                              verified_literals=True, verified_runtime=True,
                              _factory=True, _closure_ids=discovered, control_flow=control_flow, verified_cache=verified_cache,
                              _environment=external_environment)
        if not source.startswith('return function('):
            raise Unsupported('invalid internal closure output')
        line = 'factories[' + str(ident) + '] = ' + source[len('return '):]
        size += len(line)
        if size > MAX_DECODED - 1000:
            raise Unsupported('linked program output limit exceeded')
        built[ident] = line
        pending.update(discovered - built.keys())
    entry_args = '{}, initial_environment' if external_environment else '{}'
    body = ('local factories = {}\n' + ''.join(built[i] for i in sorted(built))
            + 'return factories[' + str(entry) + '](' + entry_args + ')\n')
    # The caller supplies the actual initial environment value. Each closure
    # gets its own cell seeded at creation. This does not simulate getfenv,
    # setfenv or debug access; the caller must prove these cannot affect it.
    return ('return function(initial_environment)\n' + body + 'end\n') if external_environment else body
