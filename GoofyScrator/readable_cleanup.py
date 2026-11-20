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
        if isinstance(node,N.Assign) and not isinstance(node,N.LocalAssign):
            for target in node.targets:
                # A later write still depends on the local declaration even
                # when its value is never read: otherwise it becomes global.
                if isinstance(target,N.Name):out[target.id]+=1
                elif isinstance(target,N.Index):reads(target,out)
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


def discard_evaluations(values):
    """Keep call expressions whole; discard only literal inert values.

    Extracting nested calls changes short-circuiting and can suppress errors
    and metamethods. Unknown expressions retain their original declaration.
    """
    result=[]
    inert=(N.Number,N.String,N.Nil,N.TrueExpr,N.FalseExpr,N.AnonymousFunction)
    for value in values:
        if isinstance(value,inert):continue
        if isinstance(value,(N.Call,N.Invoke)):result.append(value);continue
        return None
    return result


def remove_dead_phi_locals(tree):
    """Remove unique generated top-level temporaries with dead literal writes.

    Reads, shadowing, nonliteral writes, multi-target assignments and writes
    before the declaration disable the transformation.
    """
    import re
    counts=reads(tree)
    writes={}
    declarations=Counter()
    for node in ast.walk(tree):
        if isinstance(node,N.LocalAssign):
            declarations.update(t.id for t in node.targets if isinstance(t,N.Name))
        elif isinstance(node,N.LocalFunction):
            declarations[node.name.id]+=1
        if isinstance(node,(N.AnonymousFunction,N.LocalFunction,N.Function,N.Method)):
            declarations.update(arg.id for arg in node.args if isinstance(arg,N.Name))
        if isinstance(node,N.Fornum) and isinstance(node.target,N.Name):declarations[node.target.id]+=1
        if isinstance(node,N.Forin):declarations.update(t.id for t in node.targets if isinstance(t,N.Name))
        if isinstance(node,N.Assign) and not isinstance(node,N.LocalAssign):
            for target in node.targets:
                if isinstance(target,N.Name):writes.setdefault(target.id,[]).append(node)
    dead=set()
    inert=(N.Number,N.String,N.Nil,N.TrueExpr,N.FalseExpr)
    for statement in tree.body.body:
        if not isinstance(statement,N.LocalAssign) or len(statement.targets)!=1:continue
        target=statement.targets[0]
        if not isinstance(target,N.Name) or not re.fullmatch(r'value_\d+',target.id):continue
        name=target.id;assignments=writes.get(name,[])
        if declarations[name]!=1 or not assignments or counts[name]!=len(assignments):continue
        if len(statement.values)>1 or any(not isinstance(v,inert) for v in statement.values):continue
        position=getattr(statement.first_token,'start',None)
        if position is None:continue
        if any(len(a.targets)!=1 or len(a.values)!=1 or not isinstance(a.values[0],inert)
               or getattr(a.first_token,'start',-1)<=position for a in assignments):continue
        dead.add(name)
    if not dead:return
    for block in blocks(tree):
        block.body=[statement for statement in block.body
                    if not (isinstance(statement,(N.LocalAssign,N.Assign)) and len(statement.targets)==1
                            and isinstance(statement.targets[0],N.Name) and statement.targets[0].id in dead)]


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
    remove_dead_phi_locals(tree)
    for _ in range(10):
        changed=False
        counts=reads(tree)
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
                        preserved=discard_evaluations(statement.values)
                        if preserved is not None:
                            out.extend(preserved);changed=True;continue
                        out.append(statement);continue
                    last=max(used)
                    if last+1<len(statement.targets):statement.targets=statement.targets[:last+1];changed=True
                if isinstance(statement,(N.If,N.ElseIf)):
                    while isinstance(statement.test,N.ULNotOp) and isinstance(statement.test.operand,N.ULNotOp):
                        statement.test=statement.test.operand.operand;changed=True
                    if not statement.body.body and isinstance(statement.orelse,N.Block):
                        statement.test=N.ULNotOp(statement.test)
                        statement.body=statement.orelse;statement.orelse=None;changed=True
                        if isinstance(statement.test.operand,N.ULNotOp):statement.test=statement.test.operand.operand
                    if not statement.body.body and not statement.orelse and discard_evaluations([statement.test]) == []:changed=True;continue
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
            # Re-evaluating a complex receiver can have effects; never collapse
            # f().method(f()) into f():method().
            if (isinstance(receiver,N.Name) and isinstance(node.args[0],N.Name)
                    and receiver.id==node.args[0].id):return N.Invoke(receiver,node.func.idx,node.args[1:])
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
    # String keys that are valid identifiers can use the shorter equivalent
    # Lua field syntax. Keep keywords, unusual bytes and dynamic keys intact.
    import re
    reserved=set('and break do else elseif end false for function goto if in local nil not or repeat return then true until while continue'.split())
    def field_name(key):
        if not isinstance(key,N.String) or not isinstance(key.s,bytes):return None
        if not re.fullmatch(rb'[A-Za-z_][A-Za-z_0-9]*',key.s):return None
        text=key.s.decode('ascii')
        return None if text in reserved else text
    for node in ast.walk(tree):
        if isinstance(node,N.Index) and node.notation==N.IndexNotation.SQUARE:
            name=field_name(node.idx)
            if name is not None:node.idx=N.Name(name);node.notation=N.IndexNotation.DOT
        elif isinstance(node,N.Field) and node.between_brackets:
            name=field_name(node.key)
            if name is not None:node.key=N.Name(name);node.between_brackets=False
    separate_statements(tree)
    # Print from the syntax tree, so multiline callbacks retain correct indentation.
    result='\n'.join(line.rstrip() for line in ast.to_lua_source(tree).splitlines())+'\n'
    import re
    result=re.sub(r'^([ \t]*);\n[ \t]*\(', r'\1;(', result, flags=re.M)
    return re.sub(r'= \{\s*\n\s*\}', '= {}', result)
