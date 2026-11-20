"""Recognize numeric loop data flow in the register IR, independently of opcodes."""
from dataclasses import dataclass
from luaparser import ast,astnodes as N


def register(node):
    if (isinstance(node,N.Index) and isinstance(node.value,N.Name) and node.value.id=='r'
            and isinstance(node.idx,N.Number)):
        return int(node.idx.n)


@dataclass(frozen=True)
class NumericLoop:
    preheader:int
    header:int
    tail:int
    exit:int
    counter:int
    limit:int
    step:int


def numeric_loops(model):
    result={}
    for tail,targets in model.successors.items():
        for header in targets:
            if header>tail or tail not in model.instructions:continue
            if header-1 not in model.instructions or {header,tail+1}!=model.successors.get(header-1):continue
            aliases={}
            def resolve(node,seen=frozenset()):
                if isinstance(node,N.Name) and node.id in aliases and node.id not in seen:
                    return resolve(aliases[node.id],seen|{node.id})
                if isinstance(node,N.AddOp):return N.AddOp(resolve(node.left,seen),resolve(node.right,seen))
                return node
            updates=[]
            block=model.instructions[tail]
            for statement in block.body:
                if isinstance(statement,(N.LocalAssign,N.Assign)):
                    for target,value in zip(statement.targets,statement.values):
                        if isinstance(target,N.Name):aliases[target.id]=resolve(value)
                        destination=register(target);value=resolve(value)
                        if (destination is not None and isinstance(value,N.AddOp)
                                and register(resolve(value.left))==destination):
                            step=register(resolve(value.right))
                            if step is not None:updates.append((destination,step))
            if len(updates)!=1:continue
            counter,step=updates[0];limits=set()
            for comparison in ast.walk(block):
                if not isinstance(comparison,(N.LessOrEqThanOp,N.GreaterOrEqThanOp)):continue
                left,right=resolve(comparison.left),resolve(comparison.right)
                if isinstance(left,N.AddOp) and register(left.left)==counter and register(left.right)==step:
                    limit=register(right)
                    if limit is not None:limits.add(limit)
            if len(limits)==1:
                result[header-1]=NumericLoop(header-1,header,tail,tail+1,counter,limits.pop(),step)
    return result


def register_flow(block):
    """Conservative uses and definite writes of one IR instruction."""
    reads=set();writes=set()
    def read(node):
        if node is None:return
        for child in ast.walk(node):
            key=register(child)
            if key is not None and key not in writes:reads.add(key)
            if (isinstance(child,N.Call) and isinstance(child.func,N.Name)
                    and child.func.id=='capture_register' and isinstance(child.args[2],N.Number)):
                key=int(child.args[2].n)
                if key not in writes:reads.add(key)
    for statement in block.body:
        if isinstance(statement,(N.Assign,N.LocalAssign)):
            for value in statement.values:read(value)
            for target in statement.targets:
                key=register(target)
                if key is not None:writes.add(key)
                elif not isinstance(target,N.Name):read(target)
        elif (isinstance(statement,N.Call) and isinstance(statement.func,N.Name)
              and statement.func.id=='write_register' and isinstance(statement.args[2],N.Number)):
            read(statement.args[3]);writes.add(int(statement.args[2].n))
        else:read(statement)
    return reads,writes


def may_write_registers(block):
    """Registers written anywhere in an instruction, including conditional arms.

    This is a may-write set for loop state; it must not replace definite writes
    in the liveness transfer function.
    """
    writes=set()
    for node in ast.walk(block):
        if isinstance(node,N.Assign):
            for target in node.targets:
                key=register(target)
                if key is not None:writes.add(key)
        elif (isinstance(node,N.Call) and isinstance(node.func,N.Name)
              and node.func.id=='write_register' and len(node.args)>=4
              and isinstance(node.args[2],N.Number)):
            writes.add(int(node.args[2].n))
    return writes


def may_capture_registers(block):
    """Registers captured anywhere in an IR instruction."""
    return {int(node.args[2].n) for node in ast.walk(block)
            if isinstance(node,N.Call) and isinstance(node.func,N.Name)
            and node.func.id=='capture_register' and len(node.args)>=3
            and isinstance(node.args[2],N.Number)}


def live_registers(model):
    flow={pc:register_flow(block) for pc,block in model.instructions.items()}
    live={pc:set() for pc in model.successors}
    changed=True
    while changed:
        changed=False
        for pc in sorted(model.instructions,reverse=True):
            reads,writes=flow[pc]
            after=set().union(*(live[target] for target in model.successors[pc]))
            current=reads|(after-writes)
            if current!=live[pc]:live[pc]=current;changed=True
    return flow,live


def bounded_loops(model,args):
    """Whether numeric loop bounds follow directly from constants/arguments."""
    loops=model.numeric if model.numeric is not None else numeric_loops(model)
    if not loops or set(model.loops)-{loop.header for loop in loops.values()}:return False
    registers={i:value for i,value in enumerate(args[:model.params])}
    for loop in loops.values():
        aliases={}
        def value(node):
            if isinstance(node,N.Number):return node.n
            if isinstance(node,N.Name):return aliases.get(node.id)
            key=register(node)
            if key is not None:return registers.get(key)
            return None
        for pc in sorted(model.instructions):
            if pc>=loop.preheader:break
            for statement in model.instructions[pc].body:
                if isinstance(statement,(N.Assign,N.LocalAssign)):
                    values=[value(v) for v in statement.values]
                    for target,v in zip(statement.targets,values):
                        key=register(target)
                        if key is not None:registers[key]=v
                        elif isinstance(target,N.Name):aliases[target.id]=v
                elif (isinstance(statement,N.Call) and isinstance(statement.func,N.Name)
                        and statement.func.id=='write_register' and isinstance(statement.args[2],N.Number)):
                    registers[int(statement.args[2].n)]=value(statement.args[3])
        if not all(isinstance(registers.get(key),(int,float)) for key in (loop.counter,loop.limit,loop.step)):return False
    return True


def terminal_path(model,start,limit=16):
    exit_node=max(model.instructions)+1
    seen=set()
    pc=start
    for _ in range(limit):
        if pc not in model.instructions or pc in seen:return False
        seen.add(pc)
        targets=model.successors[pc]
        if targets=={exit_node}:
            return any(isinstance(node,N.Return) for node in ast.walk(model.instructions[pc]))
        if len(targets)!=1:return False
        pc=next(iter(targets))
    return False


def called_registers(block):
    aliases={}
    for statement in block.body:
        if isinstance(statement,(N.LocalAssign,N.Assign)):
            for target,value in zip(statement.targets,statement.values):
                if isinstance(target,N.Name):aliases[target.id]=value
    result=set()
    for node in ast.walk(block):
        if not isinstance(node,N.Call):continue
        function=node.func;seen=set()
        while isinstance(function,N.Name) and function.id in aliases and function.id not in seen:
            seen.add(function.id);function=aliases[function.id]
        key=register(function)
        if key is not None:result.add(key)
    return result
