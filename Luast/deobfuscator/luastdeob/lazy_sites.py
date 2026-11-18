"""Conservative syntactic discovery of lazy-buffer sites, not VM execution.

Names are inspected only within a devirtualized state's direct statements. The
result is a lexical hint, not dataflow, proof of execution, or decrypted text.
"""
from __future__ import annotations

import hashlib

from . import ast_nodes as A
from .devirt import Program

MAX_STATES = 4096
MAX_SITES = 64
MAX_PREFIX_STATEMENTS = 10000
MAX_LOOP_NODES = 50000


def _unparen(node):
    while isinstance(node, A.Paren):
        node = node.inner
    return node


def _buffer_call(node, field: bytes):
    if not isinstance(node, A.Call):
        return False
    fn = _unparen(node.func)
    return (isinstance(fn, A.Index) and isinstance(fn.obj, A.Name)
            and fn.obj.name == "buffer" and isinstance(fn.key, A.String)
            and fn.key.value == field)


def _pool_ref(node, bindings, pool):
    """Follow simple lexical aliases only. Never evaluate an expression."""
    seen = set()
    for _ in range(32):
        node = _unparen(node)
        if isinstance(node, A.Name):
            if node.name in seen or node.name not in bindings:
                return None
            seen.add(node.name)
            node = bindings[node.name]
            continue
        if isinstance(node, A.Index):
            name = _unparen(node.obj)
            names_seen = set()
            while isinstance(name, A.Name) and name.name != pool:
                if name.name in names_seen or name.name not in bindings:
                    return None
                names_seen.add(name.name)
                name = _unparen(bindings[name.name])
            key = _unparen(node.key)
            if (isinstance(name, A.Name) and name.name == pool
                    and isinstance(key, A.Number) and isinstance(key.value, int)
                    and not isinstance(key.value, bool) and key.value > 0):
                return key.value
        return None
    return None


def _update_bindings(bindings, stmt):
    if isinstance(stmt, A.LocalAssign):
        names, values = stmt.names, stmt.values
    elif isinstance(stmt, A.Assign) and all(isinstance(target, A.Name) for target in stmt.targets):
        names, values = [target.name for target in stmt.targets], stmt.values
    else:
        return
    # Multiple assignment/return arity and references may have changed; keep
    # no assumptions about these names. Single bindings remain syntactic only.
    if len(names) != 1 or len(values) != 1:
        for name in names:
            bindings.pop(name, None)
        return
    bindings[names[0]] = values[0]


def find_lazy_sites(program: Program, snapshot: dict) -> list[dict]:
    """Locate narrow known-shape loops and record only non-secret metadata.

    Only direct buffer.fromstring/readu16 AST calls are recognized. A reference
    to a pool slot is followed through simple lexical bindings; calls and table
    mutations are *not* evaluated. Thus snapshot bytes, slot linkage, state
    reachability and later effects are not verified. No payload is decrypted.
    """
    if not isinstance(program, Program) or len(program.states) > MAX_STATES:
        return []
    sites = []
    for sid in sorted(program.states):
        state = program.states[sid]
        if len(state.stmts) > MAX_PREFIX_STATEMENTS:
            continue
        bindings = {}
        for statement in state.stmts:
            if isinstance(statement, A.While):
                nodes = []
                for node in A.walk(statement):
                    if len(nodes) >= MAX_LOOP_NODES:
                        nodes = []
                        break
                    nodes.append(node)
                fromstring = [n for n in nodes if _buffer_call(n, b"fromstring") and len(n.args) == 1]
                readlen = [n for n in nodes if _buffer_call(n, b"readu16")]
                if len(fromstring) == 1 and readlen:
                    index = _pool_ref(fromstring[0].args[0], bindings, program.table_var)
                    value = snapshot.get(index)
                    if index is not None and isinstance(value, bytes):
                        sites.append({
                            "state_id": sid,
                            "ciphertext_pool_index_hint": index,
                            "snapshot_bytes": len(value),
                            "snapshot_sha256": hashlib.sha256(value).hexdigest(),
                            "classification": "syntactic_hint_only",
                            "reachability_verified": False,
                            "keys_verified": False,
                            "plaintext_recovered": False,
                        })
                        if len(sites) >= MAX_SITES:
                            return sites
            _update_bindings(bindings, statement)
    return sites
