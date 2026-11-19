"""Source-driven devirtualizer for Lua table-based virtual machines.

No sample hashes, VM member names, opcode numbers, encryption keys or payload
strings are built in. The input supplies its own decoders and semantics.
"""
from __future__ import annotations

import sys
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from luaparser import ast, astnodes as N
from lupa.lua54 import LuaRuntime, LuaError
from lupa.lua52 import LuaRuntime as Lua52Runtime, LuaError as Lua52Error
from lua_parse import parse as parse_lua


class Unsupported(RuntimeError):
    pass


def walk(node, cls=None):
    return [x for x in ast.walk(node) if cls is None or isinstance(x, cls)]


def source(node):
    return ast.to_lua_source(node)


def member(node, base=None):
    if not isinstance(node, N.Index):
        return None
    if base is not None and not (isinstance(node.value, N.Name) and node.value.id == base):
        return None
    if isinstance(node.idx, N.Name):
        return node.idx.id.encode()
    if isinstance(node.idx, N.String):
        return node.idx.s
    if isinstance(node.idx, N.Number):
        return node.idx.n


@dataclass
class Prototype:
    index: int
    state: object
    code: object
    params: int = 0
    instructions: list = field(default_factory=list)
    lines: list = field(default_factory=list)


class Analyzer:
    def __init__(self, text, timeout=45, instruction_limit=100_000_000, tree=None, runtime=None):
        self.text = text
        self.tree = tree or parse_lua(text)
        statements = self.tree.body.body
        if len(statements) != 1 or not isinstance(statements[0], N.Return):
            raise Unsupported('Expected a returned table-based VM entry point.')
        self.entry = statements[0].values[0]
        if not isinstance(self.entry, N.Invoke) or not isinstance(self.entry.source, N.Table):
            raise Unsupported('Expected return ({...}):entry(...).')
        if runtime is None:
            integer_syntax=(N.BAndOp,N.BOrOp,N.BXorOp,N.UBNotOp,N.BShiftLOp,N.BShiftROp,N.FloorDivOp)
            runtime='lua54' if any(isinstance(node,integer_syntax) for node in walk(self.tree)) else 'lua52'
        self.runtime_name=runtime
        runtime_class=Lua52Runtime if runtime=='lua52' else LuaRuntime
        self.lua = runtime_class(encoding=None, unpack_returned_tuples=True,
                              register_eval=False, register_builtins=False,
                              max_memory=256 * 1024 * 1024,
                              attribute_filter=self.deny_attributes)
        self.guard = self.lua.eval(b'''function(seconds, limit)
            local start, count = os.clock(), 0
            debug.sethook(function()
                count = count + 10000
                if count > limit or os.clock()-start > seconds then
                    error('analysis budget exceeded', 0)
                end
            end, '', 10000)
        end''')
        self.guard(timeout,instruction_limit)
        self.typ = self.lua.eval(b'type')
        self.ident = self.lua.eval(b'tostring')
        self.same = self.lua.eval(b'rawequal')
        self.rawget = self.lua.eval(b'rawget')
        self.getmeta = self.lua.eval(b'debug.getmetatable')
        self.upvalues = self.lua.eval(b'''function(f)
            local r={};for i=1,200 do local n,v=debug.getupvalue(f,i)
            if not n then break end;r[n]=v end;return r end''')
        self.sandbox = self.lua.execute(Path(__file__).with_name('sandbox.lua').read_bytes())
        self.loader = self.lua.eval(b'function(s,e) return assert(load(s,"@input","t",e))() end')
        table = self.entry.source
        raw = text[table.first_token.start:table.last_token.stop + 1]
        self.vm = self.loader(('return '+raw).encode(), self.sandbox)
        self.defs = {}
        def function_definition(value):
            if isinstance(value,N.AnonymousFunction):return value
            if isinstance(value,N.Index) and isinstance(value.value,N.Table):
                wanted=self.loader(('return '+source(value.idx)).encode(),self.sandbox)
                array_index=0
                for nested in value.value.fields:
                    if nested.key is None:
                        array_index+=1;nested_key=array_index
                    else:nested_key=self.loader(('return '+source(nested.key)).encode(),self.sandbox)
                    if nested_key==wanted:return function_definition(nested.value)
            return None
        self.native_sources = {}
        for f in table.fields:
            key = self.loader(('return '+source(f.key)).encode(), self.sandbox)
            definition=function_definition(f.value)
            if definition is not None:
                self.defs[key] = definition
                # Some inputs keep ordinary Lua functions in the VM table. They do
                # not receive the VM as first argument; keep their source as-is.
                if isinstance(f.value,N.AnonymousFunction) and definition.args and isinstance(definition.args[0],N.Name):
                    first=definition.args[0].id
                    uses_vm=any(isinstance(x,(N.Index,N.Invoke)) and isinstance(getattr(x,'value',None) if isinstance(x,N.Index) else x.source,N.Name)
                                and (x.value if isinstance(x,N.Index) else x.source).id==first for x in walk(definition,(N.Index,N.Invoke)))
                    if not uses_vm and f.value.first_token is not None and f.value.last_token is not None:
                        self.native_sources[key]=text[f.value.first_token.start:f.value.last_token.stop+1]
        self.originals = dict(self.vm.items())
        self.names = {self.ident(v): k for k, v in self.originals.items() if self.typ(v) == b'function'}
        self.original_by_id = {self.ident(v): v for v in self.originals.values() if self.typ(v) == b'function'}
        self.timeout = timeout
        self.instruction_limit = instruction_limit
        self.prototypes = []
        self.proto_ids = {}
        self.wrapper_targets = {}
        self.discover()

    @staticmethod
    def deny_attributes(obj, attr, setting):
        raise AttributeError('Python attributes are unavailable in the Lua sandbox')

    def discover(self):
        # A register reader has exactly this data flow, irrespective of names/keys.
        getters = []
        for key, fn in self.defs.items():
            body = [s for s in fn.body.body if not isinstance(s, N.SemiColon)]
            if len(fn.args) == 3 and len(body) == 1 and isinstance(body[0], N.Return):
                v = body[0].values[0]
                if (isinstance(v, N.Index) and isinstance(v.value, N.Index)
                    and isinstance(v.idx, N.Name) and v.idx.id == fn.args[2].id
                    and member(v.value, fn.args[1].id) is not None):
                    getters.append((key, member(v.value, fn.args[1].id)))
        if len(getters) != 1:
            raise Unsupported('Cannot identify a unique register reader.')
        self.getter, self.register_key = getters[0]
        candidates = [(k, f) for k,f in self.defs.items()
                      if len(f.args) == 3 and any(member(x) == b'xpcall' for x in walk(f, N.Index))
                      and walk(f, N.While)]
        if len(candidates) != 1:
            raise Unsupported('Cannot identify a unique VM dispatcher.')
        self.dispatcher, dispatch_fn = candidates[0]
        dispatch_members={self.dispatcher}
        for _ in range(len(self.defs)):
            previous=len(dispatch_members)
            for fn in self.defs.values():
                for assignment in walk(fn,N.Assign):
                    for target,value in zip(assignment.targets,assignment.values):
                        target_key=member(target,fn.args[0].id)
                        if target_key is not None and member(value,fn.args[0].id) in dispatch_members:
                            dispatch_members.add(target_key)
            if len(dispatch_members)==previous:break
        self.initializer = None
        for key, fn in self.defs.items():
            method_aliases={}
            local_values={}
            for stmt in fn.body.body:
                if isinstance(stmt,N.LocalAssign):
                    for target,value in zip(stmt.targets,stmt.values):
                        if isinstance(target,N.Name):
                            method_aliases[target.id]=member(value,fn.args[0].id)
                            local_values[target.id]=value
                if isinstance(stmt, N.Return) and stmt.values and isinstance(stmt.values[0], N.Call):
                    c = stmt.values[0]
                    method=method_aliases.get(c.func.id) if isinstance(c.func,N.Name) else member(c.func,fn.args[0].id)
                    code=(local_values.get(c.args[2].id) if isinstance(c.args[2],N.Name) else c.args[2]) if len(c.args)==3 else None
                    if method in dispatch_members and len(c.args) == 3 and isinstance(code, N.Index):
                        self.initializer = key
                        self.proto_code_key = member(code)
                        state_name = c.args[1].id
                        self.frame_ast = next(s.values[0] for s in fn.body.body
                                              if isinstance(s, N.LocalAssign) and s.targets[0].id == state_name)
                        break
        if self.initializer is None:
            raise Unsupported('Cannot identify the VM frame constructor.')
        self.builder = None
        for key, fn in self.defs.items():
            for stmt in fn.body.body:
                if isinstance(stmt, N.Return) and stmt.values and isinstance(stmt.values[0], N.Table):
                    fields = stmt.values[0].fields
                    found = next((f for f in fields if member(N.Index(f.key, N.Name('_'))) == self.proto_code_key), None)
                    if found and isinstance(found.value, N.Call) and len(fields) >= 4:
                        self.builder = key
                        self.instruction_loader = member(found.value.func)
                        self.proto_param_key = next(member(N.Index(f.key, N.Name('_'))) for f in fields
                                                    if isinstance(f.value, N.OrLoOp) and isinstance(f.value.left, N.Name)
                                                    and f.value.left.id == fn.args[-1].id)
        if self.builder is None:
            raise Unsupported('Cannot identify the prototype decoder.')
        # The lazy loader contains a resolver that writes a function into an instruction.
        loader_ast = self.defs[self.instruction_loader]
        resolvers = []
        for fn in walk(loader_ast, N.LocalFunction):
            if len(fn.args) != 2:
                continue
            for a in walk(fn, N.Assign):
                for t in a.targets:
                    key = member(t, fn.args[0].id)
                    if key is not None:
                        resolvers.append((fn.name.id.encode(), key))
        if len(resolvers) != 1:
            raise Unsupported('Cannot identify the lazy opcode resolver.')
        self.resolver_upvalue, self.handler_key = resolvers[0]
        # Extract scalar aliases in dispatcher to locate its program counter.
        aliases = {}
        for stmt in dispatch_fn.body.body:
            if isinstance(stmt, N.LocalAssign):
                for t,v in zip(stmt.targets,stmt.values):
                    if isinstance(v,N.Number):aliases[t.id] = v.n
        pc_candidates = []
        for a in walk(dispatch_fn, N.Assign):
            for t,v in zip(a.targets,a.values):
                if isinstance(t,N.Index) and isinstance(t.value,N.Name) and t.value.id == dispatch_fn.args[1].id:
                    if isinstance(t.idx,N.Name) and t.idx.id in aliases and isinstance(v,N.AddOp):
                        pc_candidates.append(aliases[t.idx.id])
        if len(set(pc_candidates)) != 1:
            raise Unsupported('Cannot identify the program counter.')
        self.pc_key = pc_candidates[0]
        writes = Counter()
        for fn in self.defs.values():
            if len(fn.args)<2:continue
            for a in walk(fn,N.Assign):
                for t in a.targets:
                    k=member(t,fn.args[1].id)
                    if isinstance(k,(int,float)):writes[k]+=1
        self.write_counts = writes
        self.top_key = next(k for k,_ in writes.most_common() if k != self.pc_key)
        self.setter = next(k for k,f in self.defs.items() if len(f.args)==4 and any(
            isinstance(t,N.Index) and member(t.value,f.args[1].id)==self.register_key
            for a in walk(f,N.Assign) for t in a.targets))
        setter_ast=self.defs[self.setter]
        self.open_key = next(member(v,setter_ast.args[1].id) for a in setter_ast.body.body
                             if isinstance(a,N.LocalAssign) for v in a.values if isinstance(v,N.Index))
        self.operand = next(k for k,f in self.defs.items() if len(f.args)==3 and k != self.getter
                            and any(isinstance(x,N.Index) and member(x.value,f.args[1].id)==self.register_key
                                    for x in walk(f,N.Index)) and walk(f,N.ElseIf)
                            and any(isinstance(x,N.String) and x.s==b'number' for x in walk(f,N.String)) is False
                            and len(source(f))<2000)
        operand_ast=self.defs[self.operand]
        self.nil_member=next(member(x.right,operand_ast.args[0].id) for x in walk(operand_ast,N.EqToOp)
                             if member(x.right,operand_ast.args[0].id) is not None)
        defs=operand_ast.body.body[0]
        token_aliases={target.id:member(value.left,operand_ast.args[2].id)
                       for target,value in zip(defs.targets,defs.values) if isinstance(value,N.OrLoOp)}
        self.register_tag=None;self.immediate_tag=None
        for branch in walk(operand_ast,(N.If,N.ElseIf)):
            test=branch.test
            if not isinstance(test,N.EqToOp) or not isinstance(test.right,N.Number):continue
            returns=walk(branch.body,N.Return)
            if any(isinstance(r.values[0],N.Index) and member(r.values[0].value,operand_ast.args[1].id)==self.register_key for r in returns):
                self.register_tag=test.right.n
                self.token_kind_key=token_aliases[test.left.id]
                index=next(r.values[0].idx for r in returns if isinstance(r.values[0],N.Index)
                           and member(r.values[0].value,operand_ast.args[1].id)==self.register_key)
                self.token_value_key=token_aliases[index.id]
            elif any(isinstance(r.values[0],N.Name) and r.values[0].id in token_aliases for r in returns):
                self.immediate_tag=test.right.n
        if self.register_tag is None or self.immediate_tag is None:
            raise Unsupported('Cannot infer operand tags.')
        self.closure = next(k for k,f in self.defs.items() if len(f.args)==3 and k != self.initializer
                            and any(member(x,f.args[0].id)==self.dispatcher for x in walk(f,N.Index))
                            and any(len(local.args)==1 and any(len(t.fields)==4 for t in walk(local,N.Table))
                                    for local in walk(f,N.LocalFunction)))
        # Closure upvalue cells retain (value, register index, backing registers, open).
        cf=self.defs[self.closure]
        capture=next(f for f in walk(cf,N.LocalFunction) if len(f.args)==1 and any(
            isinstance(x,N.Table) and len(x.fields)==4 for x in walk(f,N.Table)))
        cell=next(x for x in walk(capture,N.Table) if len(x.fields)==4)
        self.cell_index=next(i for i,f in enumerate(cell.fields,1) if isinstance(f.value,N.Name) and f.value.id==capture.args[0].id)
        self.cell_registers=next(i for i,f in enumerate(cell.fields,1) if isinstance(f.value,N.Name) and f.value.id!=capture.args[0].id)
        self.cell_open=next(i for i,f in enumerate(cell.fields,1) if isinstance(f.value,N.TrueExpr))
        self.cell_value=next(i for i in range(1,5) if i not in (self.cell_index,self.cell_registers,self.cell_open))
        self.closure_map=next(member(t.value,cf.args[0].id) for a in walk(cf,N.Assign) for t in a.targets
                              if isinstance(t,N.Index) and isinstance(t.value,N.Index)
                              and member(t.value,cf.args[0].id) is not None
                              and any(isinstance(v,N.AnonymousFunction) for v in a.values))
        self.group = next(k for k,f in self.defs.items() if len(f.args)==3 and walk(f,N.Repeat)
                          and any(member(t,f.args[1].id)==self.pc_key for a in walk(f,N.Assign) for t in a.targets))
        gf=self.defs[self.group]
        group_refs=[member(x,gf.args[0].id) for x in walk(gf,N.Index)]
        child_getter=next(k for k in group_refs if k in self.defs and len(self.defs[k].args)==2
                          and len(self.defs[k].body.body)==1 and isinstance(self.defs[k].body.body[0],N.Return)
                          and isinstance(self.defs[k].body.body[0].values[0],N.OrLoOp))
        self.children_key=member(self.defs[child_getter].body.body[0].values[0].left)
        # Register key in the initial frame points at an empty table; other slots
        # are named from their observed uses rather than fixed layout numbers.
        self.roles={self.register_key:'r',self.open_key:'open',self.pc_key:'pc',self.top_key:'top'}
        self.mutators={k for k,f in self.defs.items() if len(f.args)==3 and
                       len({member(t,f.args[2].id) for a in walk(f,N.Assign) for t in a.targets
                            if member(t,f.args[2].id) is not None})>=5}
        self.up_candidates=set()
        for fn in self.defs.values():
            if len(fn.args)!=3 or len(source(fn))>350:continue
            if not any(isinstance(node,N.Index) and isinstance(node.idx,N.Number)
                       and node.idx.n==self.cell_value for node in walk(fn,N.Index)):continue
            for stmt in fn.body.body:
                if isinstance(stmt,N.LocalAssign):
                    for value in stmt.values:
                        key=member(value,fn.args[1].id)
                        if isinstance(key,(int,float)):self.up_candidates.add(key)

    def is_bootstrap_frame(self,vm,state):
        regs=state[self.register_key]
        if any(self.same(value,vm) for _,value in regs.items()):return True
        # Bootstrap helper closures can hold the VM in a captured cell even
        # when their argument registers are empty. They are not the payload.
        for key in self.up_candidates:
            cells=self.rawget(state,key)
            if self.typ(cells)!=b'table':continue
            for _,cell in cells.items():
                if self.typ(cell)==b'table' and self.same(self.rawget(cell,self.cell_value),vm):return True
        return False

    def capture(self):
        captured=[]
        def callback(vm,state,code):
            if captured:
                raise RuntimeError('payload captured')
            if self.is_bootstrap_frame(vm,state):return
            captured.append((state,code,dict(vm.items())))
            raise RuntimeError('payload captured')
        hook=self.lua.eval(b'''function(dispatch, callback, seconds, limit)
            local d,clock=debug,os.clock;local start,count=clock(),0
            d.sethook(function(kind)
                if kind=='count' then
                    count=count+10000
                    if count>limit or clock()-start>seconds then error('analysis budget exceeded',0) end
                elseif kind=='call' or kind=='tail call' then
                    if d.getinfo(2,'f').func==dispatch then
                        local _,a=d.getlocal(2,1);local _,b=d.getlocal(2,2);local _,c=d.getlocal(2,3)
                        callback(a,b,c)
                    end
                end
            end,'c',10000)
            return function()d.sethook()end
        end''')
        cleanup=hook(self.originals[self.dispatcher],callback,self.timeout,self.instruction_limit)
        try:
            self.vm[self.entry.func.id.encode()](self.vm,self.sandbox)
        except (LuaError,Lua52Error,RuntimeError):
            if not captured:raise
        finally:
            cleanup()
            self.guard(self.timeout,self.instruction_limit)
        if not captured:raise Unsupported('No payload frame was reached.')
        frame,code,snapshot=captured[0]
        for k,v in snapshot.items():self.vm[k]=v
        # Keep original handlers callable after the input has moved them to its registry.
        self.vm_snapshot=snapshot
        self.root=self.add_proto(frame,code)
        self.find_frame_roles(frame)
        # Registry is the table returned by its __index backing store.
        registry_candidates=[]
        def registry_tables(table,depth=0,seen=None):
            seen=set() if seen is None else seen
            identity=self.ident(table)
            if identity in seen or depth>4:return
            seen.add(identity)
            values=list(table.items())
            if sum(isinstance(key,(int,float)) and self.typ(value)==b'function' for key,value in values)>10:
                yield table
                return
            for _,value in values:
                if self.typ(value)==b'table':yield from registry_tables(value,depth+1,seen)
        for k,v in snapshot.items():
            if self.typ(v)!=b'table':continue
            m=self.getmeta(v)
            if not m or self.typ(m[b'__index'])!=b'function':continue
            for _,u in self.upvalues(m[b'__index']).items():
                if self.typ(u)==b'table':
                    registry_candidates.extend((k,storage) for storage in registry_tables(u))
        registry_candidates=list({self.ident(u):(k,u) for k,u in registry_candidates}.values())
        if len(registry_candidates)!=1:raise Unsupported('Cannot identify opcode registry storage.')
        self.registry_name,self.registry_storage=registry_candidates[0]
        self.registry_original=dict(self.registry_storage.items())

    def find_frame_roles(self,frame):
        self.roles.pop(self.top_key,None)
        self.top_key=next(k for k,_ in self.write_counts.most_common() if k!=self.pc_key and isinstance(self.rawget(frame,k),(int,float)))
        self.roles[self.top_key]='top'
        # The upvalue accessor returns the first element of a state-held cell.
        for k,f in self.defs.items():
            if len(f.args)!=3 or len(source(f))>350:continue
            if any(isinstance(x,N.Index) and isinstance(x.idx,N.Number) and x.idx.n==self.cell_value for x in walk(f,N.Index)):
                for stmt in f.body.body:
                    if isinstance(stmt,N.LocalAssign):
                        for v in stmt.values:
                            n=member(v,f.args[1].id)
                            if isinstance(n,(int,float)) and n not in self.roles and self.typ(frame[n])==b'table':self.roles[n]='up'
        for key,value in frame.items():
            if key in self.roles:continue
            if self.typ(value)==b'table':
                m=self.getmeta(value)
                if m and self.typ(m[b'__index'])==b'function':
                    # A constant pool has a string-heavy decoder closure.
                    ups=list(self.upvalues(m[b'__index']).values())
                    deep=ups+ [u for f in ups if self.typ(f)==b'function' for _,u in self.upvalues(f).items()]
                    if any(isinstance(x,bytes) and len(x)>20 for x in deep):
                        self.pool_key=key;self.roles[key]='constants';continue
                if self.rawget(value,b'n') is not None:self.roles[key]='args'
                elif any(isinstance(k,bytes) for k in value.keys()):
                    self.env_key=key;self.roles[key]='env'
                else:self.roles[key]='aux_'+str(key)
        if not hasattr(self,'env_key'):
            # A restricted environment can have no own keys but has an __index table.
            for key,value in frame.items():
                if self.typ(value)==b'table' and key not in (self.register_key,self.open_key) and self.roles.get(key,'').startswith('aux_'):
                    m=self.getmeta(value)
                    if m and self.typ(m[b'__index'])==b'table':self.env_key=key;self.roles[key]='env';break
        if not hasattr(self,'pool_key'):raise Unsupported('Cannot identify the constant pool.')
        self.env_member=next(k for k,v in self.vm.items() if self.typ(v)==b'table' and self.same(v,frame[self.env_key]))
        self.up_key=next(k for k,v in self.roles.items() if v=='up')
        self.args_key=next(k for k,v in self.roles.items() if v=='args')
        self.normalize_method=next(k for k,f in self.defs.items() if len(f.args)==4
             and any(member(x,f.args[1].id)==self.pool_key for x in walk(f,N.Index)))

    def add_proto(self,state,code,params=0):
        identity=self.ident(code)
        if identity in self.proto_ids:return self.proto_ids[identity]
        p=Prototype(len(self.prototypes)+1,state,code,params)
        self.prototypes.append(p);self.proto_ids[identity]=p
        return p

    def unwrap(self,fn):
        todo=[fn];seen=set()
        while todo:
            f=todo.pop(0);ident=self.ident(f)
            if ident in seen:continue
            seen.add(ident)
            if ident in self.wrapper_targets:todo.append(self.wrapper_targets[ident]);continue
            if ident in self.names:return self.names[ident]
            if self.typ(f)==b'function':todo.extend(v for _,v in self.upvalues(f).items() if self.typ(v)==b'function')
        raise Unsupported('Opcode handler cannot be connected to source semantics.')

    def resolver(self,code):
        fn=self.getmeta(code)[b'__index']
        return self.upvalues(fn)[self.resolver_upvalue]

    def handler(self,ins):
        try:return self.unwrap(ins[self.handler_key])
        except Unsupported:
            for _,v in ins.items():
                if self.typ(v)==b'table':
                    for _,f in v.items():
                        if self.typ(f)==b'function':
                            try:return self.unwrap(f)
                            except Unsupported:pass
            raise

    def decode(self,p):
        self.guard(self.timeout,self.instruction_limit)
        resolve=self.resolver(p.code)
        decoded=[]
        pc=1
        while pc<=100000:
            ins=p.code[pc]
            if ins is None:break
            resolve(ins,pc)
            for _ in range(12):
                name=self.handler(ins)
                if name not in self.mutators:break
                decoded_mutation=[]
                def collect_mutation(original,vm,state,child):
                    decoded_mutation.append((child,self.unwrap(original)))
                state=self.lua.table_from(dict(p.state.items()))
                state[self.pc_key]=p.state[self.pc_key]+pc
                self.intercept(lambda:self.originals[name](self.vm,state,ins),collect_mutation)
                if not decoded_mutation:raise Unsupported(f'Self-modifying instruction {pc} did not resolve.')
            else:raise Unsupported('Too many nested instruction encryption layers.')
            children=ins[self.children_key]
            if self.typ(children)==b'table' and len(children)>0:
                nested=[]
                def collect(original,vm,state,child):
                    nested.append((child,self.unwrap(original)))
                factory=self.lua.eval(b'function(f,cb)return function(a,b,c)cb(f,a,b,c)end end')
                for k,f in self.registry_original.items():
                    replacement=factory(f,collect)
                    self.wrapper_targets[self.ident(replacement)]=f
                    self.registry_storage[k]=replacement
                try:
                    # Cached handlers must be resolved through the temporary registry.
                    for _,child in children.items():child[self.handler_key]=None
                    state=self.lua.table_from(dict(p.state.items()));state[self.pc_key]=pc+1
                    self.originals[self.group](self.vm,state,ins)
                finally:
                    for k,f in self.registry_original.items():self.registry_storage[k]=f
                if len(nested)!=len(children):raise Unsupported('A grouped instruction could not be fully expanded.')
                for off,(child,name) in enumerate(nested):decoded.append((pc+off,child,name))
                pc+=len(nested)
            else:
                try:name=self.handler(ins)
                except Unsupported as e:raise Unsupported(f'{e} (instruction {pc}, fields {list(ins.keys())})') from e
                decoded.append((pc,ins,name));pc+=1
        else:raise Unsupported('Instruction limit exceeded while decoding.')
        p.instructions=decoded

    def intercept(self,action,callback):
        factory=self.lua.eval(b'function(f,cb)return function(a,b,c)cb(f,a,b,c)end end')
        for k,f in self.registry_original.items():
            replacement=factory(f,callback)
            self.wrapper_targets[self.ident(replacement)]=f
            self.registry_storage[k]=replacement
        try:return action()
        finally:
            for k,f in self.registry_original.items():self.registry_storage[k]=f

    def constant_operand(self,p,ins,token):
        state=p.state
        self.originals[self.normalize_method](self.vm,state,ins)
        return self.originals[self.operand](self.vm,state,token)

    def make_child(self,p,ins,destination):
        self.guard(self.timeout,self.instruction_limit)
        self.originals[self.closure](self.vm,p.state,ins)
        fn=p.state[self.register_key][destination]
        initializer=self.vm[self.closure_map][fn]
        if self.typ(initializer)!=b'function':raise Unsupported('A closure initializer is missing.')
        state,code=initializer(self.lua.table(),0)
        params=0
        queue=[initializer];seen=set()
        while queue:
            current=queue.pop(0);identity=self.ident(current)
            if identity in seen:continue
            seen.add(identity)
            for _,v in self.upvalues(current).items():
                if self.typ(v)==b'table' and self.same(self.rawget(v,self.proto_code_key),code):params=self.rawget(v,self.proto_param_key) or 0
                elif self.typ(v)==b'function' and len(seen)<40:queue.append(v)
        child=self.add_proto(state,code,params)
        captures=[]
        for i,cell in sorted(state[self.up_key].items()):
            if self.same(cell[self.cell_registers],p.state[self.register_key]):
                captures.append((i,'register',cell[self.cell_index]))
            else:
                found=next((j for j,c in p.state[self.up_key].items() if self.same(c,cell)),None)
                if found is None:raise Unsupported('Cannot resolve a captured upvalue.')
                captures.append((i,'upvalue',found))
        return child,captures


def main(argv=None):
    from runner import main as run
    return run(argv)


if __name__ == '__main__':
    # All stages share one Analyzer/Unsupported class, including CLI execution.
    sys.modules.setdefault('deobf', sys.modules[__name__])
    raise SystemExit(main())
