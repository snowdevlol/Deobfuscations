"""Conservative must-dataflow for VM cached assignments, without execution.

Analysis is limited to the structurally verified VM representation. Outputs
are symbolic objects in memory only; this is not a Lua source generator.
"""
from collections import deque
from inspect_v13 import MAX_VALUES, Unsupported
from vm_model import ExpressionModel
from vm_statements import StatementModel, Stmt


def resolve_caches(root, expressions, *, verified_fused=False):
    if not isinstance(root, dict) or not isinstance(expressions, ExpressionModel):
        raise Unsupported('invalid cache analysis input')
    protos, transitions = root.get(b's'), root.get(b'h')
    if not isinstance(protos, dict) or not isinstance(transitions, dict):
        raise Unsupported('invalid cache analysis graph')
    builder = StatementModel(expressions, verified_fused=verified_fused)
    resolved = {}
    unresolved = set()
    steps = 0
    for proto_id, proto in protos.items():
        if not isinstance(proto, dict):
            raise Unsupported('invalid cache prototype')
        blocks, start = proto.get(b'G'), proto.get(b'n')
        if not isinstance(blocks, dict) or start not in blocks or len(blocks) > MAX_VALUES:
            raise Unsupported('invalid cache control-flow entry')
        graph = {}
        statements = {}
        for label, block in blocks.items():
            if not isinstance(block, list) or len(block) != 4 or not all(isinstance(x, int) and not isinstance(x, bool) for x in block):
                raise Unsupported('invalid cache block')
            node, kind, direct, _ = block
            statements[label] = builder.statement(node)
            if kind == 27:
                children = [direct]
            elif kind == 189:
                children = transitions.get(node)
                if not isinstance(children, list) or len(children) > 2:
                    raise Unsupported('invalid cache control-flow successors')
            else:
                raise Unsupported('unsupported cache control-flow kind')
            children = [x for x in children if x != 0]
            if any(not isinstance(x, int) or isinstance(x, bool) or x not in blocks for x in children):
                raise Unsupported('invalid cache branch target')
            graph[label] = children

        incoming = {start: {}}
        todo = deque([start])
        while todo:
            label = todo.popleft()
            steps += 1
            if steps > MAX_VALUES * 8:
                raise Unsupported('cache dataflow limit exceeded')
            state = dict(incoming[label])
            statement = statements[label]
            if statement.kind == 'unresolved-cache-setup':
                targets, metadata = statement.value
                if len(targets) != len(statement.expressions) or len(metadata) != 3 * len(targets):
                    raise Unsupported('invalid cache setup')
                for i, target in enumerate(targets):
                    if expressions.operation(target) != 'QU':
                        raise Unsupported('cache setup targets a non-cache instruction')
                    first, second, mode = metadata[3*i:3*i+3]
                    register = first - second
                    if register < 0 or mode not in (0, 1, 2):
                        raise Unsupported('invalid cached target')
                    state[target] = (mode, register, statement.expressions[i])
            for target in graph[label]:
                if target not in incoming:
                    incoming[target] = dict(state)
                    todo.append(target)
                else:
                    # A definition is safe only if all incoming paths agree.
                    common = {key: val for key, val in incoming[target].items()
                              if key in state and state[key] == val}
                    if common != incoming[target]:
                        incoming[target] = common
                        todo.append(target)
        for label, statement in statements.items():
            if statement.kind != 'unresolved-cached-assignment':
                continue
            node = statement.value
            state = incoming.get(label)
            key = (proto_id, label)
            if state is None or node not in state:
                unresolved.add(key)
            else:
                mode, register, expr = state[node]
                resolved[key] = Stmt('cached-assignment', (mode, register), (expr,))
    return resolved, unresolved
