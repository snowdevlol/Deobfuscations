"""Bound active Lua locals in generated source with explicit lexical blocks.

The readable compiler gives every generated local a unique name. Values that
cross a block boundary live in a named context table; other locals keep their
ordinary names and are closed at the end of their block.
"""
from luaparser import astnodes as N


def limit_scopes(tree,slots=48):
    used=set()
    def scan(node):
        if isinstance(node,N.Name):used.add(node.id)
        for key,value in vars(node).items():
            if key.startswith('_') or key=='comments':continue
            if isinstance(value,N.Node):scan(value)
            elif isinstance(value,list):
                for child in value:
                    if isinstance(child,N.Node):scan(child)
    scan(tree);counter=0
    def fresh():
        nonlocal counter
        while True:
            counter+=1;name='context_'+str(counter)
            if name not in used:used.add(name);return name
    def declarations(statement):
        if isinstance(statement,N.LocalAssign):return [target.id for target in statement.targets]
        if isinstance(statement,N.LocalFunction):return [statement.name.id]
        return []
    def references(node,out):
        if isinstance(node,N.Name):out.add(node.id);return
        if isinstance(node,N.Index):
            references(node.value,out)
            if node.notation!=N.IndexNotation.DOT:references(node.idx,out)
            return
        if isinstance(node,N.Field):
            if node.between_brackets and node.key is not None:references(node.key,out)
            references(node.value,out);return
        if isinstance(node,N.Invoke):
            references(node.source,out)
            for arg in node.args:references(arg,out)
            return
        if isinstance(node,N.LocalAssign):
            for value in node.values:references(value,out)
            return
        if isinstance(node,N.LocalFunction):references(node.body,out);return
        for key,value in vars(node).items():
            if key.startswith('_') or key=='comments':continue
            if isinstance(value,N.Node):references(value,out)
            elif isinstance(value,list):
                for child in value:
                    if isinstance(child,N.Node):references(child,out)
    def field(context,name):return N.Index(N.Name(name),N.Name(context))
    def replace(node,context,exported):
        if isinstance(node,N.Name):return field(context,node.id) if node.id in exported else node
        if isinstance(node,N.Index):
            node.value=replace(node.value,context,exported)
            if node.notation!=N.IndexNotation.DOT:node.idx=replace(node.idx,context,exported)
            return node
        if isinstance(node,N.Field):
            if node.between_brackets and node.key is not None:node.key=replace(node.key,context,exported)
            node.value=replace(node.value,context,exported);return node
        if isinstance(node,N.Invoke):
            node.source=replace(node.source,context,exported)
            node.args=[replace(arg,context,exported) for arg in node.args];return node
        for key,value in list(vars(node).items()):
            if key.startswith('_') or key=='comments':continue
            if isinstance(value,N.Node):setattr(node,key,replace(value,context,exported))
            elif isinstance(value,list):
                setattr(node,key,[replace(child,context,exported) if isinstance(child,N.Node) else child for child in value])
        return node
    def process(node):
        for key,value in list(vars(node).items()):
            if key.startswith('_') or key=='comments':continue
            if isinstance(value,N.Node):process(value)
            elif isinstance(value,list):
                for child in value:
                    if isinstance(child,N.Node):process(child)
        if not isinstance(node,N.Block):return
        if sum(len(declarations(statement)) for statement in node.body)<=slots:return
        groups=[];current=[];count=0
        for statement in node.body:
            names=declarations(statement)
            if current and count+len(names)>slots:groups.append(current);current=[];count=0
            current.append(statement);count+=len(names)
        if current:groups.append(current)
        owners={name:i for i,group in enumerate(groups) for statement in group for name in declarations(statement)}
        exported=set()
        for i,group in enumerate(groups):
            refs=set()
            for statement in group:references(statement,refs)
            exported.update(name for name in refs if name in owners and owners[name]!=i)
        context=fresh() if exported else None
        result=[N.LocalAssign([N.Name(context)],[N.Table([])])] if context else []
        for group in groups:
            body=[]
            for statement in group:
                names=declarations(statement)
                if context and isinstance(statement,N.LocalAssign) and any(name in exported for name in names):
                    remaining=[N.Name(name) for name in names if name not in exported]
                    if remaining:body.append(N.LocalAssign(remaining,[]))
                    targets=[field(context,name) if name in exported else N.Name(name) for name in names]
                    values=[replace(value,context,exported) for value in statement.values]
                    if values:body.append(N.Assign(targets,values))
                elif context and isinstance(statement,N.LocalFunction) and statement.name.id in exported:
                    name=statement.name.id
                    body.append(N.Assign([field(context,name)],[N.AnonymousFunction(statement.args,replace(statement.body,context,exported))]))
                else:body.append(replace(statement,context,exported) if context else statement)
            result.append(N.Do(N.Block(body)))
        node.body=result
    process(tree)
    return tree
