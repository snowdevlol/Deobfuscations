from flow import *

def AND(a, b): return ('bin', 'and', a, b)
def OR(a, b): return ('bin', 'or', a, b)


def _single_natural_loop_order(blocks):
    """Lay out a simple reducible loop with its dominating header first.

    The CFG builder's block IDs are analysis IDs, not source order.  Sorting
    them can put a loop's condition after its body, making a natural loop look
    like a jump-heavy graph to Structurer.  This deliberately handles only one
    natural loop with a single header exit; anything more complex keeps the
    existing order and, if needed, the faithful dispatcher fallback.
    """
    nodes = set(blocks)
    if len(nodes) < 2:
        return None
    entry = min(nodes)
    succ = {node: tuple(target for target in blocks[node].succ if target in nodes) for node in nodes}
    if any(len(succ[node]) != len(blocks[node].succ) for node in nodes):
        return None
    pred = {node: [] for node in nodes}
    for source, targets in succ.items():
        for target in targets:
            pred[target].append(source)

    # Most prototypes are acyclic. Avoid the iterative dominator analysis for
    # them; this pass exists only to repair loop-header layout.
    indegree_all = {node: len(pred[node]) for node in nodes}
    acyclic_ready = [node for node, degree in indegree_all.items() if degree == 0]
    acyclic_count = 0
    while acyclic_ready:
        node = acyclic_ready.pop()
        acyclic_count += 1
        for target in succ[node]:
            indegree_all[target] -= 1
            if indegree_all[target] == 0:
                acyclic_ready.append(target)
    if acyclic_count == len(nodes):
        return None

    # A back-edge is safe to structure as a loop only when its target
    # dominates its source.  This excludes irreducible cycles.
    dominators = {node: set(nodes) for node in nodes}
    dominators[entry] = {entry}
    changed = True
    while changed:
        changed = False
        for node in sorted(nodes - {entry}):
            parents = pred[node]
            common = set.intersection(*(dominators[parent] for parent in parents)) if parents else set()
            updated = {node} | common
            if updated != dominators[node]:
                dominators[node] = updated
                changed = True

    back_edges = [(source, target) for source in nodes for target in succ[source]
                  if target in dominators[source]]
    headers = {target for _, target in back_edges}
    if len(headers) != 1:
        return None
    header = next(iter(headers))
    back_edges = set(back_edges)
    latches = {source for source, target in back_edges if target == header}
    if not latches or blocks[header].term[0] != 'cond':
        return None

    loop = {header, *latches}
    work = list(latches)
    while work:
        node = work.pop()
        for parent in pred[node]:
            if parent not in loop and header in dominators[parent]:
                loop.add(parent)
                if parent != header:
                    work.append(parent)

    # Keep the loop single-entry with one header exit. Conditional back edges
    # from body blocks are valid and are represented as continues by Structurer.
    inside = [target for target in succ[header] if target in loop]
    outside = [target for target in succ[header] if target not in loop]
    if len(inside) != 1 or len(outside) != 1 or len(succ[header]) != 2:
        return None
    if any(header not in dominators[node] for node in loop):
        return None
    if any(source not in loop and target in loop and target != header
           for source in nodes for target in succ[source]):
        return None
    if any(target not in loop for node in loop - {header} for target in succ[node]):
        return None
    # The induced body must become acyclic after loop-back edges are removed.
    indegree = {node: 0 for node in loop}
    for source in loop:
        for target in succ[source]:
            if target in loop and target != header:
                indegree[target] += 1
    ready = [node for node, degree in indegree.items() if degree == 0]
    visited_count = 0
    while ready:
        node = ready.pop()
        visited_count += 1
        for target in succ[node]:
            if target in loop and target != header:
                indegree[target] -= 1
                if indegree[target] == 0:
                    ready.append(target)
    if visited_count != len(loop):
        return None

    # Lay out every loop block in topological order after removing the edges
    # back to the header. Unlike the previous latch-only ordering, this also
    # handles conditional back edges and nested if/else paths inside the loop.
    loop_indegree = {node: 0 for node in loop}
    for source in loop:
        for target in succ[source]:
            if target in loop and (source, target) not in back_edges:
                loop_indegree[target] += 1
    loop_ready = sorted(node for node, degree in loop_indegree.items() if degree == 0)
    loop_order = []
    while loop_ready:
        node = loop_ready.pop(0)
        loop_order.append(node)
        for target in succ[node]:
            if target in loop and (node, target) not in back_edges:
                loop_indegree[target] -= 1
                if loop_indegree[target] == 0:
                    loop_ready.append(target)
                    loop_ready.sort()
    if len(loop_order) != len(loop):
        return None

    # Collapse the natural loop into one layout region. A stable topological
    # sort of the remaining DAG keeps branch predecessors before their join,
    # while expanding the loop contiguously for Structurer.region().
    loop_group = ('loop', header)
    def group(node):
        return loop_group if node in loop else node

    groups = {group(node) for node in nodes}
    group_succ = {node: set() for node in groups}
    group_indegree = {node: 0 for node in groups}
    for source in nodes:
        for target in succ[source]:
            if (source, target) in back_edges:
                continue
            left, right = group(source), group(target)
            if left != right and right not in group_succ[left]:
                group_succ[left].add(right)
                group_indegree[right] += 1

    def group_key(node):
        return header if node == loop_group else node

    ready = sorted((node for node, degree in group_indegree.items() if degree == 0), key=group_key)
    group_order = []
    while ready:
        node = ready.pop(0)
        group_order.append(node)
        for target in sorted(group_succ[node], key=group_key):
            group_indegree[target] -= 1
            if group_indegree[target] == 0:
                ready.append(target)
                ready.sort(key=group_key)
    if len(group_order) != len(groups):
        return None

    order = []
    for node in group_order:
        order.extend(loop_order if node == loop_group else [node])
    positions = {node: index for index, node in enumerate(order)}
    if len(order) != len(nodes) or set(order) != nodes:
        return None
    if any(positions[target] <= positions[source] for source in nodes for target in succ[source]
           if (source, target) not in back_edges):
        return None
    return order


def reduce_conditions(blocks):
    def recompute():
        for b in blocks.values(): b.pred = []
        for b in blocks.values():
            for s in b.succ: blocks[s].pred.append(b.id)
    changed = True
    while changed:
        changed = False
        recompute()
        for x in sorted(blocks):
            X = blocks.get(x)
            if X is None or X.term[0] != 'cond': continue
            c1, t, f = X.term[1], X.term[2], X.term[3]
            for which in ('f', 't'):
                y = f if which == 'f' else t
                Y = blocks.get(y)
                if Y is None or y == x or Y.stmts or Y.term[0] != 'cond' or Y.pred != [x]: continue
                c2, t2, f2 = Y.term[1], Y.term[2], Y.term[3]
                new = None
                if which == 'f':
                    if t2 == t: new = (OR(c1, c2), t, f2)
                    elif f2 == t: new = (AND(neg(c1), c2), t2, t)
                else:
                    if f2 == f: new = (AND(c1, c2), t2, f)
                    elif t2 == f: new = (AND(c1, neg(c2)), f2, f)
                if new:
                    X.term = ('cond', new[0], new[1], new[2]); X.succ = [new[1], new[2]]
                    del blocks[y]; changed = True; break
            if changed: break

class Structurer:
    def __init__(s, blocks):
        s.blocks = blocks
        s.order = _single_natural_loop_order(blocks) or sorted(blocks)
        s.pos = {b: i for i, b in enumerate(s.order)}
        s.gotos = set()
        s.back = {}
        for b in s.order:
            for t in blocks[b].succ:
                if s.pos[t] <= s.pos[b]:
                    s.back[s.pos[t]] = max(s.back.get(s.pos[t], -1), s.pos[b])
    def run(s): return s.region(0, len(s.order), None)

    def jump(s, tp, i, hi, loop):
        if loop:
            if tp == loop['exit']: return [('break',)]
            if tp == loop['head']: return None if i + 1 == loop['exit'] else [('continue',)]
        if tp == i + 1 or tp == hi: return None
        s.gotos.add(tp); return [('goto', tp)]

    def region(s, lo, hi, loop, skip_head=False):
        out = []; i = lo
        while i < hi:
            if i in s.back and not (skip_head and i == lo) and s.back[i] >= i and s.back[i] < hi:
                j = s.back[i]
                lp = {'head': i, 'exit': j + 1}
                body = s.region(i, j + 1, lp, skip_head=True)
                out.append(('while', ('k', True), body)); i = j + 1; continue
            b = s.blocks[s.order[i]]
            for st in b.stmts: out.append(('s', st))
            t = b.term
            if t[0] == 'ret': out.append(('return', t[1])); i += 1; continue
            if t[0] == 'goto':
                r = s.jump(s.pos[t[1]], i, hi, loop)
                if r: out.extend(r)
                i += 1; continue
            c, tt, tf = t[1], t[2], t[3]
            pt, pf = s.pos[tt], s.pos[tf]
            if pt == pf:
                r = s.jump(pt, i, hi, loop)
                if r: out.extend(r)
                i += 1; continue
            last_of_loop = loop is not None and i + 1 == loop['exit']
            if last_of_loop and loop['head'] in (pt, pf):
                # conditional back edge at the end of a loop: stay in loop when cond leads to head
                out.append(('if', neg(c) if pt == loop['head'] else c, [('break',)], None))
                i += 1; continue
            if pf == i + 1: J, jc = pt, c
            elif pt == i + 1: J, jc = pf, neg(c)
            else:
                a = s.jump(pt, i, hi, loop) or [('goto', pt)]; bb = s.jump(pf, i, hi, loop) or [('goto', pf)]
                out.append(('if', c, a, bb)); i += 1; continue
            special = loop is not None and J in (loop['exit'], loop['head'])
            if special or J > hi or J < i:
                tgt = s.jump(J, i, hi, loop)
                out.append(('if', jc, tgt or [], None)); i += 1; continue
            if J == hi:
                body = s.region(i + 1, hi, loop)
                out.append(('if', neg(jc), body, None)); i = hi; continue
            A_lo, A_hi = i + 1, J
            last = s.blocks[s.order[A_hi - 1]]
            else_hi = None
            if last.term[0] == 'goto':
                K = s.pos[last.term[1]]
                if K > J and K <= hi and not (loop and K in (loop['exit'], loop['head'])): else_hi = K
            if else_hi is not None:
                thn = s.region(A_lo, A_hi, loop)
                if thn and thn[-1] == ('goto', else_hi): thn.pop()
                els = s.region(J, else_hi, loop)
                out.append(('if', neg(jc), thn, els)); i = else_hi
            else:
                thn = s.region(A_lo, A_hi, loop)
                out.append(('if', neg(jc), thn, None)); i = J
        return out

def thread_jumps(blocks):
    """Retarget edges that pass through empty forwarding blocks, then drop unreachable blocks."""
    def final(t):
        seen = set()
        while t in blocks and not blocks[t].stmts and blocks[t].term[0] == 'goto' and t not in seen:
            seen.add(t); t = blocks[t].term[1]
        return t
    for b in blocks.values():
        t = b.term
        if t[0] == 'goto': b.term = ('goto', final(t[1]))
        elif t[0] == 'cond': b.term = ('cond', t[1], final(t[2]), final(t[3]))
    reach = set(); work = [min(blocks)]
    while work:
        x = work.pop()
        if x in reach or x not in blocks: continue
        reach.add(x); t = blocks[x].term
        if t[0] == 'goto': work.append(t[1])
        elif t[0] == 'cond': work.extend([t[2], t[3]])
    for k in list(blocks):
        if k not in reach: del blocks[k]
    for b in blocks.values(): b.pred = []
    for b in blocks.values():
        t = b.term
        b.succ = [t[1]] if t[0] == 'goto' else ([t[2], t[3]] if t[0] == 'cond' else [])
        for s in b.succ: blocks[s].pred.append(b.id)
