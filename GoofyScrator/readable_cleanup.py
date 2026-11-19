"""Conservative cleanup of generated locals, tuple plumbing and formatting."""
from collections import Counter
from luaparser import ast, astnodes as N


def nodes(value):
    if isinstance(value,N.Node):yield value
    elif isinstance(value,list):
        for item in value:yield from nodes(item)


def children(node):
    for key,value in vars(node).items():
        if not key.startswith('_') and key!='comments':yield from nodes(value)


def reads(node,out=None):
    if out is None:out=Counter()
    if isinstance(node,N.Name):out[node.id]+=1;return out
    if isinstance(node,N.Index):
        reads(node.value,out)
        if node.notation!=N.IndexNotation.DOT:reads(node.idx,out)
        return out
    if isinstance(node,(N.Assign,N.LocalAssign)):
        for value in node.values:reads(value,out)
        if isinstance(node,N.Assign):
            for target in node.targets:
                if isinstance(target,N.Index):reads(target,out)
        return out
    if isinstance(node,(N.AnonymousFunction,N.LocalFunction)):
        reads(node.body,out);return out
    if isinstance(node,N.Fornum):
        reads(node.start,out);reads(node.stop,out)
        if isinstance(node.step,N.Node):reads(node.step,out)
        reads(node.body,out);return out
    if isinstance(node,N.Invoke):
        reads(node.source,out)
        for arg in node.args:reads(arg,out)
        return out
    for item in children(node):reads(item,out)
    return out


def iscall(node,name):return isinstance(node,N.Call) and isinstance(node.func,N.Name) and node.func.id==name


def effects(node):
    if isinstance(node,N.Call):
        if iscall(node,'pack_values') or iscall(node,'unpack_values'):
            return [s for arg in node.args for s in effects(arg)]
        return [node]
    if isinstance(node,N.Invoke):return [node]
    if isinstance(node,(N.AnonymousFunction,N.LocalFunction)):return []
    return [s for child in children(node) for s in effects(child)]


def strip_results(block):
    result=[]
    for statement in block.body:
        if isinstance(statement,N.Return):
            result.extend(s for value in statement.values for s in effects(value))
            statement.values=[]
        elif not isinstance(statement,(N.LocalFunction,N.AnonymousFunction)):
            for node in children(statement):
                if isinstance(node,N.Block):strip_results(node)
                elif isinstance(node,N.ElseIf):strip_branch_results(node)
        result.append(statement)
    block.body=result


def strip_branch_results(node):
    strip_results(node.body)
    if isinstance(node.orelse,N.Block):strip_results(node.orelse)
    elif isinstance(node.orelse,N.ElseIf):strip_branch_results(node.orelse)


def blocks(tree):
    return [node for node in ast.walk(tree) if isinstance(node,N.Block)]


def separate_statements(tree):
    """Insert ';' only before statements that would otherwise continue a call."""
    for block in blocks(tree):
        out=[]
        for statement in block.body:
            if isinstance(statement,N.SemiColon):continue
            head=(statement.targets[0] if isinstance(statement,N.Assign) else statement.func if isinstance(statement,N.Call)
                  else statement.source if isinstance(statement,N.Invoke) else None)
            if out and head is not None and ast.to_lua_source(head).startswith('('):out.append(N.SemiColon())
            out.append(statement)
        block.body=out


def cleanup(source):
    from lua_parse import parse
    tree=parse(source)
    for block in blocks(tree):block.body=[s for s in block.body if not isinstance(s,N.SemiColon)]
    for _ in range(10):
        changed=False
        counts=reads(tree)
        locals_={t.id for x in ast.walk(tree) if isinstance(x,N.LocalAssign) for t in x.targets if isinstance(t,N.Name)}
        # A tuple used solely at index 1 can be represented by a normal local.
        occurrences={}
        bad=set()
        def index_uses(node,parent=None):
            if isinstance(node,N.Name):
                if isinstance(parent,N.Index) and parent.value is node and isinstance(parent.idx,N.Number) and parent.idx.n==1:
                    occurrences.setdefault(node.id,[]).append(parent)
                elif not (isinstance(parent,(N.LocalAssign,N.Assign)) and node in parent.targets):bad.add(node.id)
            if isinstance(node,N.Index):
                index_uses(node.value,node)
                if node.notation!=N.IndexNotation.DOT:index_uses(node.idx,node)
                return
            for child in children(node):index_uses(child,node)
        index_uses(tree)
        replacements={}
        for node in ast.walk(tree):
            if isinstance(node,N.LocalAssign) and len(node.targets)==1 and len(node.values)==1 and iscall(node.values[0],'pack_values'):
                name=node.targets[0].id
                if name in occurrences and name not in bad and len(node.values[0].args)==1:
                    node.values=node.values[0].args;changed=True
                    replacements.update({id(index):N.Name(name) for index in occurrences[name]})
        if replacements:
            def replace(node):
                for key,value in list(vars(node).items()):
                    if key.startswith('_') or key=='comments':continue
                    if isinstance(value,N.Node):setattr(node,key,replacements.get(id(value),value));replace(getattr(node,key))
                    elif isinstance(value,list):
                        for i,item in enumerate(value):
                            if isinstance(item,N.Node):value[i]=replacements.get(id(item),item);replace(value[i])
            replace(tree)
        processed=set()
        def block_pass(block):
            nonlocal changed
            # Nested callbacks are reachable through several enclosing calls;
            # the pass is idempotent, so each block is cleaned once per round.
            if id(block) in processed:return
            processed.add(id(block))
            out=[]
            for statement in block.body:
                for child in children(statement):
                    if isinstance(child,N.Block):block_pass(child)
                    elif isinstance(child,N.ElseIf):branch_pass(child)
                    elif isinstance(child,N.AnonymousFunction):block_pass(child.body)
                    elif isinstance(child,N.Call):
                        for descendant in ast.walk(child):
                            if isinstance(descendant,N.AnonymousFunction):block_pass(descendant.body)
                if isinstance(statement,N.LocalFunction) and not counts[statement.name.id]:changed=True;continue
                if isinstance(statement,N.LocalAssign):
                    used=[i for i,t in enumerate(statement.targets) if counts[t.id]]
                    if not used:
                        out.extend(s for v in statement.values for s in effects(v));changed=True;continue
                    last=max(used)
                    if last+1<len(statement.targets):statement.targets=statement.targets[:last+1];changed=True
                    if len(statement.targets)==1 and len(statement.values)==1 and iscall(statement.values[0],'pcall'):
                        call=statement.values[0]
                        if call.args and isinstance(call.args[0],N.AnonymousFunction):strip_results(call.args[0].body)
                elif isinstance(statement,N.Assign) and all(isinstance(t,N.Name) and t.id in locals_ and not counts[t.id] for t in statement.targets):
                    out.extend(s for v in statement.values for s in effects(v));changed=True;continue
                if isinstance(statement,(N.If,N.ElseIf)):
                    while isinstance(statement.test,N.ULNotOp) and isinstance(statement.test.operand,N.ULNotOp):
                        statement.test=statement.test.operand.operand;changed=True
                    if not statement.body.body and isinstance(statement.orelse,N.Block):
                        statement.test=N.ULNotOp(statement.test)
                        statement.body=statement.orelse;statement.orelse=None;changed=True
                        if isinstance(statement.test.operand,N.ULNotOp):statement.test=statement.test.operand.operand
                    if not statement.body.body and not statement.orelse:changed=True;continue
                out.append(statement)
            block.body=out
        def branch_pass(node):
            block_pass(node.body)
            if isinstance(node.orelse,N.Block):block_pass(node.orelse)
            elif isinstance(node.orelse,N.ElseIf):branch_pass(node.orelse)
        block_pass(tree.body)
        if not changed:break
    # Local names reflect the calls that produced them, without claiming original
    # identifiers. Keep the unique numeric suffix to avoid shadowing collisions.
    rename={}
    for node in ast.walk(tree):
        if isinstance(node,N.LocalAssign) and len(node.targets)==1 and len(node.values)==1 and isinstance(node.values[0],N.Call):
            old=node.targets[0].id;call=node.values[0];hint=None;func=call.func
            while isinstance(func,N.OrLoOp) and isinstance(func.right,N.Nil):func=func.left
            if isinstance(func,N.Name):hint='ok' if func.id=='pcall' else func.id
            elif isinstance(func,N.Index) and isinstance(func.idx,N.Name):
                hint=func.idx.id
                if hint=='new' and isinstance(func.value,N.Name):hint=func.value.id.lower()
            if hint and old.rsplit('_',1)[-1].isdigit():rename[old]=hint+'_'+old.rsplit('_',1)[-1]
    protected={id(node.idx) for node in ast.walk(tree) if isinstance(node,N.Index) and node.notation==N.IndexNotation.DOT}
    for node in ast.walk(tree):
        if isinstance(node,N.Name) and id(node) not in protected and node.id in rename:node.id=rename[node.id]
        if isinstance(node,N.AnonymousFunction) and node.body.body and isinstance(node.body.body[-1],N.Return) and not node.body.body[-1].values:
            node.body.body.pop()
    def methods(node):
        for key,value in list(vars(node).items()):
            if key.startswith('_') or key=='comments':continue
            if isinstance(value,list):
                for i,item in enumerate(value):
                    if isinstance(item,N.Node):value[i]=methods(item)
            elif isinstance(value,N.Node):setattr(node,key,methods(value))
        if isinstance(node,N.Call) and isinstance(node.func,N.Index) and node.func.notation==N.IndexNotation.DOT and isinstance(node.func.idx,N.Name) and node.args:
            receiver=node.func.value
            if ast.to_lua_source(receiver)==ast.to_lua_source(node.args[0]):return N.Invoke(receiver,node.func.idx,node.args[1:])
        return node
    tree=methods(tree)
    def terminal(statement):
        if isinstance(statement,N.Return):return True
        if isinstance(statement,(N.If,N.ElseIf)) and statement.body.body and terminal(statement.body.body[-1]):
            if isinstance(statement.orelse,N.Block):return bool(statement.orelse.body) and terminal(statement.orelse.body[-1])
            if isinstance(statement.orelse,N.ElseIf):return terminal(statement.orelse)
        return False
    exited=set()
    def exits(block):
        if id(block) in exited:return
        exited.add(id(block))
        out=[]
        for statement in block.body:
            for child in children(statement):
                if isinstance(child,N.Block):exits(child)
                elif isinstance(child,N.ElseIf):exits(child.body)
                elif isinstance(child,N.Call):
                    for descendant in ast.walk(child):
                        if isinstance(descendant,N.AnonymousFunction):exits(descendant.body)
            # Prefer a short early exit when the alternative continues.
            if isinstance(statement,N.If) and isinstance(statement.orelse,N.Block) and len(statement.orelse.body)==1 and isinstance(statement.orelse.body[0],N.Return):
                rest=statement.body.body
                statement.body=statement.orelse;statement.orelse=None
                statement.test=N.ULNotOp(statement.test)
                if isinstance(statement.test.operand,N.ULNotOp):statement.test=statement.test.operand.operand
                out.append(statement);out.extend(rest)
                if rest and terminal(rest[-1]):break
                continue
            out.append(statement)
            if terminal(statement):break
        block.body=out
    exits(tree.body)
    if tree.body.body and isinstance(tree.body.body[-1],N.Return) and not tree.body.body[-1].values:tree.body.body.pop()
    from scope_limit import limit_scopes
    limit_scopes(tree)
    separate_statements(tree)
    # Print from the syntax tree, so multiline callbacks retain correct indentation.
    result='\n'.join(line.rstrip() for line in ast.to_lua_source(tree).splitlines())+'\n'
    import re
    result=re.sub(r'^([ \t]*);\n[ \t]*\(', r'\1;(', result, flags=re.M)
    return re.sub(r'= \{\s*\n\s*\}', '= {}', result)
