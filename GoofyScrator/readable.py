"""Evaluate pure Lua data flow and reconstruct structured, dispatcher-free source.

The register representation is an internal IR. It is never accepted as the
finished readable output. Unknown calls remain calls; pure source closures can
be evaluated in a restricted oracle, with external accesses detected.
"""
from __future__ import annotations

import math
import re
import weakref
from dataclasses import dataclass, field
from functools import lru_cache
from itertools import count
from collections import Counter

from luaparser import ast, astnodes as N
from lupa.lua54 import LuaRuntime, LuaError
from lupa.lua52 import LuaRuntime as Lua52Runtime, LuaError as Lua52Error

from deobf import Unsupported
from lua_parse import parse as parse_lua
from lifter import OPS, literal

_origins=count(1)


@dataclass(frozen=True)
class Symbol:
    code: str
    kind: str | None = None
    op: str | None = None
    args: tuple = ()


@dataclass(frozen=True)
class Expansion:
    code: str
    packet: object = None
    start: int = 1


@dataclass(eq=False)
class Table:
    data: dict = field(default_factory=dict)
    name: str | None = None
    environment: bool = False
    meta: object = None
    splices: list = field(default_factory=list)
    origin: int = field(default_factory=lambda:next(_origins),repr=False)
    runtime: bool = False


@dataclass(eq=False)
class Packet:
    name: str


@dataclass(eq=False)
class Iterator:
    name: str
    arity: int = 1


@dataclass(frozen=True)
class Native:
    code: str
    fn: object = field(compare=False,repr=False)


@dataclass(eq=False)
class Closure:
    model: object
    up: Table
    environment: Table
    origin: int = field(default_factory=lambda:next(_origins),repr=False)


@dataclass(eq=False)
class LocalClosure:
    node: object
    scope: dict
    origin: int = field(default_factory=lambda:next(_origins),repr=False)


@dataclass
class Model:
    index: int
    params: int
    instructions: dict
    successors: dict = field(default_factory=dict)
    postdom: dict = field(default_factory=dict)
    loops: dict = field(default_factory=dict)
    numeric: object = None
    register_flow: object = None


@dataclass(frozen=True)
class NodeSet:
    """Compact postdominator set: one bit per CFG node, shared node ordering."""
    bits: int
    nodes: tuple = field(compare=False,repr=False)
    positions: dict = field(compare=False,repr=False)

    def __len__(self):return self.bits.bit_count()

    def __iter__(self):
        bits=self.bits
        while bits:
            low=bits & -bits
            yield self.nodes[low.bit_length()-1]
            bits^=low

    def __and__(self,other):
        if isinstance(other,NodeSet) and other.nodes is self.nodes:
            return NodeSet(self.bits & other.bits,self.nodes,self.positions)
        bits=0
        for node in other:
            position=self.positions.get(node)
            if position is not None:bits|=1<<position
        return NodeSet(self.bits & bits,self.nodes,self.positions)


@dataclass
class Frame:
    model: Model
    scope: dict
    pc: object = 1
    returned: list | None = None
    failed: bool = False
    facts: dict = field(default_factory=dict)
    native: bool = False


@dataclass
class Fork:
    test: Symbol
    yes: Frame
    no: Frame
    yes_lines: list
    no_lines: list


class PathEnd(Exception):
    pass


def known_truth(value):
    if isinstance(value,(Symbol,Expansion)):return None
    return value is not None and value is not False


def same(a,b):
    if a is b:return True
    if isinstance(a,Symbol) and isinstance(b,Symbol):return a.code==b.code
    if type(a)!=type(b):return False
    if isinstance(a,(Table,Closure,LocalClosure)):return a.origin==b.origin
    return a==b if isinstance(a,(int,float,bool,bytes,str,type(None),Native)) else False


# ---------------------------------------------------------------------------
# Abstract state copies.
#
# Every unresolved branch needs private copies of the abstract state for its
# two sides. The state graph reaches nearly the whole program (through captured
# upvalues), while a branch touches only a few objects. Copies are therefore
# lazy: a shell records its source and copies the source's contents on first
# access. Before a source object is accessed (and possibly mutated), it first
# fills all pending shells, so every shell observes the state at copy time.
# Tables and closures have lazy fields, implemented as non-data descriptors:
# once an object is materialized, attribute access is an ordinary dict lookup.
# An object with pending shells is "detached": its lazy fields move to
# `_frozen`, which routes the next access through the descriptor.

_LAZY_FIELDS={}
_MUTABLE=frozenset((Table,Closure,LocalClosure,Frame,dict,list))


class _Lazy:
    __slots__=('name',)
    def __init__(self,name):self.name=name
    def __get__(self,obj,owner=None):
        if obj is None:return self
        _materialize(obj)
        return obj.__dict__[self.name]


class _World:
    """One copy of the state: original id -> (original, copy or copy reference)."""
    __slots__=('memo','__weakref__')
    def __init__(self):self.memo={}


def _detach(obj):
    state=obj.__dict__
    if '_frozen' not in state and '_src' not in state:
        state['_frozen']=tuple(state.pop(name) for name in _LAZY_FIELDS[type(obj)])


def _materialize(obj):
    """Make obj's lazy fields present and fill shells waiting on it."""
    state=obj.__dict__
    if '_src' in state:
        _materialize(state['_src'][0])
        if '_src' in state:_fill(obj)
    frozen=state.pop('_frozen',None)
    if frozen is not None:
        for name,value in zip(_LAZY_FIELDS[type(obj)],frozen):state[name]=value
    dependents=state.pop('_deps',None)
    if dependents:
        for reference in dependents:
            shell=reference()
            if shell is not None and '_src' in shell.__dict__:_fill(shell)


_touch=_materialize


def _fill(shell):
    state=shell.__dict__
    source,world=state.pop('_src')
    origin=source.__dict__
    if type(shell) is Table:
        data=origin['data']
        if _MUTABLE.isdisjoint(map(type,data)):
            copy=dict(data)
            for key,value in data.items():
                if type(value) in _MUTABLE:copy[key]=_translate(value,world)
        else:copy={_translate(key,world):_translate(value,world) for key,value in data.items()}
        state['data']=copy;state['meta']=_translate(origin['meta'],world);state['splices']=list(origin['splices'])
    else:
        state['up']=_translate(origin['up'],world);state['environment']=_translate(origin['environment'],world)
    if state.get('_deps'):_detach(shell)


def _translate(value,world):
    kind=type(value)
    if kind not in _MUTABLE:return value
    entry=world.memo.get(id(value))
    if entry is not None and entry[0] is value:
        copy=entry[1]() if kind in _LAZY_FIELDS else entry[1]
        if copy is not None:return copy
    new=object.__new__
    if kind in _LAZY_FIELDS:
        copy=new(kind);state=dict(value.__dict__)
        for name in _LAZY_FIELDS[kind]:state.pop(name,None)
        state.pop('_frozen',None);state.pop('_deps',None)
        state['_src']=(value,world);copy.__dict__=state
        world.memo[id(value)]=(value,weakref.ref(copy))
        if '_src' not in value.__dict__:_detach(value)
        value.__dict__.setdefault('_deps',[]).append(weakref.ref(copy))
        return copy
    if kind is dict:
        copy={};world.memo[id(value)]=(value,copy)
        copy.update((key,_translate(item,world)) for key,item in value.items())
        return copy
    if kind is list:
        copy=[];world.memo[id(value)]=(value,copy)
        copy.extend(_translate(item,world) for item in value)
        return copy
    copy=new(kind);state=dict(value.__dict__);copy.__dict__=state
    world.memo[id(value)]=(value,copy)
    if kind is Frame:state['facts']=dict(state['facts'])
    state['scope']=_translate(state['scope'],world)
    return copy


def untouched(copy,source):
    """Whether `copy` is a still-unfilled lazy copy of `source`."""
    state=getattr(copy,'__dict__',None)
    return state is not None and '_src' in state and state['_src'][0] is source


def snapshot(value):
    """Lazily copy `value`; `restore(world)` later undoes all changes since."""
    world=_World()
    return world,_translate(value,world)


def restore(world):
    """Copy back every snapshot copy that was filled, i.e. whose source changed."""
    entries=[(original,(copy() if type(original) in _LAZY_FIELDS else copy))
             for original,copy in world.memo.values()]
    entries=[(original,copy) for original,copy in entries if copy is not None]
    inverse={id(copy):original for original,copy in entries}
    mutable=_MUTABLE
    def back(v):return inverse.get(id(v),v) if type(v) in mutable else v
    for original,out in entries:
        kind=type(original)
        if kind in _LAZY_FIELDS:
            if '_src' in out.__dict__:continue  # Never filled: the source is unchanged.
            _touch(original)
        if kind is Table:
            original.meta=back(out.meta);original.data={back(k):back(v) for k,v in out.data.items()}
            original.splices=list(out.splices);original.name=out.name;original.runtime=out.runtime
        elif kind is Closure:original.up=back(out.up);original.environment=back(out.environment)
        elif kind is LocalClosure:original.scope=back(out.scope)
        elif kind is Frame:
            original.scope=back(out.scope);original.pc=out.pc;original.returned=out.returned
            original.failed=out.failed;original.facts=dict(out.facts);original.native=out.native
        elif kind is dict:
            items={k:back(v) for k,v in out.items()};original.clear();original.update(items)
        else:original[:]=[back(v) for v in out]


def clone(value,memo=None,pairs=None):
    """Copy the abstract state. Without `memo`/`pairs` the copy is lazy."""
    if memo is None and pairs is None:return _translate(value,_World())
    return _eager_clone(value,memo,pairs)


def _eager_clone(value,memo=None,pairs=None):
    mutable=_MUTABLE
    memo={} if memo is None else memo
    lookup=memo.get;new=object.__new__
    pending=[]
    def shell(v):
        identity=id(v)
        out=lookup(identity)
        if out is not None:return out
        kind=type(v)
        if kind is dict:out={}
        elif kind is list:out=[]
        else:
            if kind in _LAZY_FIELDS:_materialize(v)
            out=new(kind);state=dict(v.__dict__)
            if kind is Frame:state['facts']=dict(state['facts'])
            out.__dict__=state
        memo[identity]=out;pending.append((v,out))
        if pairs is not None:pairs.append((v,out))
        return out
    if type(value) not in mutable:return value
    result=shell(value)
    while pending:
        original,out=pending.pop()
        kind=type(original)
        if kind is Table:
            state=out.__dict__
            meta=state['meta']
            if type(meta) in mutable:state['meta']=lookup(id(meta)) or shell(meta)
            source=original.data
            if mutable.isdisjoint(map(type,source)):
                data=dict(source)
                for key,item in source.items():
                    if type(item) in mutable:data[key]=lookup(id(item)) or shell(item)
            else:
                data={(key if type(key) not in mutable else lookup(id(key)) or shell(key)):
                      (item if type(item) not in mutable else lookup(id(item)) or shell(item))
                      for key,item in source.items()}
            state['data']=data;state['splices']=list(state['splices'])
        elif kind is Closure:
            state=out.__dict__
            for name in ('up','environment'):
                item=state[name]
                if type(item) in mutable:state[name]=lookup(id(item)) or shell(item)
        elif kind is LocalClosure or kind is Frame:
            state=out.__dict__;item=state['scope']
            if type(item) in mutable:state['scope']=lookup(id(item)) or shell(item)
        elif kind is dict:
            out.update(original)
            for key,item in original.items():
                if type(item) in mutable:out[key]=lookup(id(item)) or shell(item)
        else:out.extend(item if type(item) not in mutable else lookup(id(item)) or shell(item) for item in original)
    return result


_LAZY_FIELDS[Table]=('data','meta','splices')
_LAZY_FIELDS[Closure]=('up','environment')
for _kind,_names in _LAZY_FIELDS.items():
    for _name in _names:setattr(_kind,_name,_Lazy(_name))


# IR blocks repeat with different register numbers and constants. Each shape is
# parsed once; instances copy only the nodes on the paths to number literals.
_TOKENS=re.compile(r'"(?:[^"\\\n]|\\.)*"|\'(?:[^\'\\\n]|\\.)*\'|--[^\n]*|\[=*\[|(?<![\w.])\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])')
_PLACEHOLDER=7_000_000_000_000


@lru_cache(maxsize=8192)
def _parse_shape(shape):
    return parse_lua(shape).body


def _instantiate(node,values):
    if isinstance(node,N.Number) and isinstance(node.n,int) and _PLACEHOLDER<=node.n<_PLACEHOLDER+len(values):
        return N.Number(values[node.n-_PLACEHOLDER])
    changes=None
    for key,value in vars(node).items():
        if isinstance(value,N.Node):
            copy=_instantiate(value,values)
            if copy is not value:(changes:=changes or {})[key]=copy
        elif isinstance(value,list) and value and isinstance(value[0],N.Node):
            copies=[_instantiate(item,values) if isinstance(item,N.Node) else item for item in value]
            if any(a is not b for a,b in zip(copies,value)):(changes:=changes or {})[key]=copies
    if changes is None:return node
    out=object.__new__(type(node));out.__dict__=dict(node.__dict__);out.__dict__.update(changes)
    return out


@lru_cache(maxsize=4096)
def parse_block(text):
    values=[];parts=[];last=0
    for match in _TOKENS.finditer(text):
        token=match.group()
        if token[0] in '"\'' :continue
        if token[0] in '-[':return _parse_shape(text)  # Comments/long strings: parse as-is.
        parts.append(text[last:match.start()]);parts.append(str(_PLACEHOLDER+len(values)));last=match.end()
        values.append(float(token) if any(c in token for c in '.eE') else int(token))
    if not values:return _parse_shape(text)
    parts.append(text[last:])
    return _instantiate(_parse_shape(''.join(parts)),values)


def make_models(prototypes):
    return {p.index:DeferredModel(p) for p in prototypes}


class DeferredModel:
    """Decode control flow only for functions the readable pass actually enters."""
    def __init__(self,prototype):
        self.index,self.params=prototype.index,prototype.params
        self.lines=prototype.lines
        self.model=None

    def ensure(self):
        if self.model is None:
            model=Model(self.index,self.params,{pc:parse_block('\n'.join(lines)) for pc,lines in self.lines})
            finish_models({self.index:model})
            self.model=model
        return self.model

    @property
    def instructions(self):return self.ensure().instructions
    @property
    def successors(self):return self.ensure().successors
    @property
    def postdom(self):return self.ensure().postdom
    @property
    def loops(self):return self.ensure().loops
    @property
    def numeric(self):
        from flow import numeric_loops
        model=self.ensure()
        if model.numeric is None:model.numeric=numeric_loops(model)
        return model.numeric
    @property
    def register_flow(self):return self.ensure().register_flow
    @register_flow.setter
    def register_flow(self,value):self.ensure().register_flow=value


def finish_models(models):
    for m in models.values():
        pcs=set(m.instructions);exit_node=max(pcs)+1
        for pc,block in m.instructions.items():
            targets={pc+1}
            statements=[x for x in block.body if not isinstance(x,N.SemiColon)]
            for node in ast.walk(block):
                if isinstance(node,N.Assign):
                    for t,v in zip(node.targets,node.values):
                        if isinstance(t,N.Name) and t.id=='pc':
                            if not isinstance(v,N.Number):raise Unsupported('Readable reconstruction needs statically known jump targets.')
                            targets.add(int(v.n))
            if statements and isinstance(statements[-1],N.Assign) and any(isinstance(x,N.Name) and x.id=='pc' for x in statements[-1].targets):
                targets={int(statements[-1].values[0].n)}
            if statements and isinstance(statements[-1],N.Do) and any(isinstance(x,N.Return) for x in statements[-1].body.body):targets={exit_node}
            m.successors[pc]={p if p in pcs else exit_node for p in targets}
        m.successors[exit_node]=set()
        nodes=tuple(sorted(pcs|{exit_node}));positions={pc:i for i,pc in enumerate(nodes)}
        all_bits=(1<<len(nodes))-1
        post={pc:((1<<positions[exit_node]) if pc==exit_node else all_bits) for pc in nodes}
        changed=True
        while changed:
            changed=False
            for pc in sorted(pcs,reverse=True):
                succ=m.successors[pc]
                new=all_bits
                for target in succ:new &= post[target]
                new |= 1<<positions[pc]
                if new!=post[pc]:post[pc]=new;changed=True
        m.postdom={pc:NodeSet(bits,nodes,positions) for pc,bits in post.items()}
        m.loops={}
        for pc,targets in m.successors.items():
            for target in targets:
                if target<=pc and target in pcs:m.loops.setdefault(target,set()).update(p for p in pcs if target<=p<=pc)
    return models


class OracleMiss(Exception):
    pass


class Oracle:
    """Execute source closures only when external reads/effects can be excluded."""
    def __init__(self,low_source,models,layout,runtime='lua54'):
        from pathlib import Path
        self.models=models;self.layout=layout
        runtime_class=Lua52Runtime if runtime=='lua52' else LuaRuntime
        self.lua=runtime_class(encoding=None,unpack_returned_tuples=True,register_eval=False,
                            register_builtins=False,max_memory=128*1024*1024)
        self.typ=self.lua.eval(b'type');self.ident=self.lua.eval(b'tostring');self.equal=self.lua.eval(b'rawequal')
        self.getmeta=self.lua.eval(b'debug.getmetatable')
        self.base=self.lua.execute(Path(__file__).with_name('sandbox.lua').read_bytes())
        self.flag=self.lua.table()
        self.environment=self.lua.eval(b'''function(base, flag)
            local env={}
            for k,v in pairs(base)do env[k]=v end
            for _,name in ipairs({'math','string','table','bit32'})do
                local original=base[name]
                if original then
                    local allowed={}
                    for k,v in pairs(original)do allowed[k]=v end
                    if name=='math' then
                        for _,key in ipairs({'random','randomseed'})do
                            allowed[key]=function()flag.effect='stateful native';error('stateful native',0)end
                        end
                    end
                    env[name]=setmetatable({}, {__index=allowed,__newindex=function()
                        flag.effect='library write';error('library write',0)
                    end,__pairs=function()return next,allowed,nil end})
                end
            end
            env._G=env;env._ENV=env;env.getfenv=function()return env end
            return setmetatable(env,{__index=function(_,key)
                flag.effect='read:'..tostring(key);error('external environment read',0)
            end,__newindex=function(_,key)
                flag.effect='write:'..tostring(key);error('external environment write',0)
            end})
        end''')(self.base,self.flag)
        exported=re.sub(r'return functions\[1\]\(environment, \{\}\)\(\.\.\.\)\s*$',
                        'return functions',low_source)
        if exported==low_source:
            exported=re.sub(r'return function_1\(environment, \{\}\)\(\.\.\.\)\s*$',
                            'return {'+', '.join('function_'+str(i) for i in models)+'}',low_source)
        if exported==low_source:raise Unsupported('Cannot construct pure-closure oracle from internal Lua.')
        loader=self.lua.eval(b'function(s,e)return assert(load(s,"@internal","t",e))()end')
        self.factories=loader(exported.encode(),self.base)
        self.native_by_code={};self.code_by_native={}
        for key,v in self.base.items():
            if self.typ(v)==b'function':self.register(key.decode(),v)
            elif self.typ(v)==b'table' and key in (b'string',b'table',b'math',b'bit32'):
                for name,fn in v.items():
                    if self.typ(fn)==b'function':self.register(key.decode()+'.'+name.decode(),fn)
        self.register('getfenv',self.environment[b'getfenv'])
        self.runner=self.lua.eval(b'''function(fn,args,n,flag)
            local start,count=os.clock(),0
            flag.effect=nil
            debug.sethook(function()
                count=count+10000
                if count>10000000 or os.clock()-start>0.5 then
                    flag.effect='budget';error('pure evaluation limit',0)
                end
            end,'',10000)
            local packed=table.pack(pcall(fn,table.unpack(args,1,n)))
            debug.sethook()
            return packed
        end''')
        self.folded=0;self.strings=set()
        self.misses=Counter()

    def register(self,code,fn):
        self.native_by_code[code]=fn;self.code_by_native[self.ident(fn)]=code

    def abstract_environment(self):
        out=Table(environment=True,name='_ENV')
        for key,v in self.base.items():
            if isinstance(key,bytes) and key in (b'_G',b'_ENV'):out.data[key]=out
            elif self.typ(v)==b'function':out.data[key]=Native(key.decode(),v)
            elif self.typ(v)==b'table' and key in (b'string',b'table',b'math',b'bit32'):
                out.data[key]=Table({name:Native(key.decode()+'.'+name.decode(),fn) if self.typ(fn)==b'function' else fn for name,fn in v.items()},key.decode())
        return out

    def convert(self,value,memo,back):
        if value is None or isinstance(value,(bytes,int,float,bool)):return value
        if isinstance(value,Native):
            if value.code in ('math.random','math.randomseed','setfenv'):raise OracleMiss('stateful native')
            return self.native_by_code[value.code]
        if isinstance(value,Table):
            if value.runtime:raise OracleMiss('runtime table')
            if value.environment:return self.environment
            if id(value) in memo:return memo[id(value)]
            out=self.lua.table();memo[id(value)]=out;back[self.ident(out)]=value
            for k,v in value.data.items():out[self.convert(k,memo,back)]=self.convert(v,memo,back)
            if value.meta is not None:self.lua.eval(b'setmetatable')(out,self.convert(value.meta,memo,back))
            return out
        if isinstance(value,Closure):
            if id(value) in memo:return memo[id(value)]
            up=self.lua.table()
            result=self.factories[value.model.index](self.environment,up)
            memo[id(value)]=result
            for i,cell in value.up.data.items():
                # Backing register tables are an IR detail. Preserve actual captured
                # values and aliases; reject unresolved values before calling Lua.
                vkey,ikey,rkey,okey=self.layout
                converted=self.lua.table();up[i]=converted
                converted[vkey]=self.convert(cell.data.get(vkey),memo,back)
                converted[ikey]=cell.data.get(ikey,0)
                converted[rkey]=self.lua.table();converted[okey]=False
                back[self.ident(converted)]=cell
            return result
        raise OracleMiss('unresolved argument or capture')

    def unconvert(self,value,memo,back):
        if value is None or isinstance(value,(bytes,int,float,bool)):return value
        typ=self.typ(value)
        if typ==b'function':
            code=self.code_by_native.get(self.ident(value))
            if code:return Native(code,self.native_by_code[code])
            raise OracleMiss('closure-valued result')
        if typ==b'table':
            if self.equal(value,self.environment):raise OracleMiss('environment-valued result')
            if self.getmeta(value) is not None:raise OracleMiss('metatable-valued result')
            identity=self.ident(value)
            if identity in memo:return memo[identity]
            target=back.get(identity,Table());memo[identity]=target
            data={self.unconvert(k,memo,back):self.unconvert(v,memo,back) for k,v in value.items()}
            # Captured cell bookkeeping remains controlled by the abstract machine.
            if identity in back and self.layout[3] in target.data:
                target.data[self.layout[0]]=data.get(self.layout[0])
            else:_touch(target);target.data=data
            return target
        raise OracleMiss('unsupported native result')

    def evaluate(self,closure,args):
        memo={};back={}
        fn=self.convert(closure,memo,back)
        packet=self.lua.table()
        for i,arg in enumerate(args,1):packet[i]=self.convert(arg,memo,back)
        environment_before=dict(self.environment.items())
        result=self.runner(fn,packet,len(args),self.flag)
        environment_after=dict(self.environment.items())
        changed=set(environment_before)!=set(environment_after) or any(not self.equal(v,environment_after.get(k)) for k,v in environment_before.items())
        if changed:
            rawset=self.lua.eval(b'rawset')
            for k in set(environment_after)|set(environment_before):rawset(self.environment,k,environment_before.get(k))
        if self.flag[b'effect'] or changed or not result[1]:raise OracleMiss('external dependency or failed constant evaluation')
        # A failed conversion must not partially mutate the abstract state.
        world=_World();staged={key:_translate(value,world) for key,value in back.items()}
        values=[self.unconvert(result[i],{},staged) for i in range(2,int(result[b'n'])+1)]
        for identity,original in list(back.items()):
            converted=next((v for v in memo.values() if self.typ(v)==b'table' and self.ident(v)==identity),None)
            if converted is not None:self.unconvert(converted,{},staged)
        canonical={value.origin:value for value in back.values()}
        def commit(value,seen=None):
            if seen is None:seen=set()
            if isinstance(value,Table):
                target=canonical.get(value.origin,value)
                if '_src' in value.__dict__:
                    # Never accessed by the conversion: the source is unchanged.
                    source=value.__dict__['_src'][0]
                    return target if target is not value else source
                if value.origin in seen:return target
                seen.add(value.origin)
                data={k:commit(v,seen) for k,v in value.data.items()};_touch(target);target.data=data;return target
            return value
        for value in staged.values():commit(value)
        values=[commit(v) for v in values]
        self.folded+=1
        self.strings.update(v for v in values if isinstance(v,bytes))
        return values


class Compiler:
    def __init__(self,models,oracle,layout):
        self.models=models;self.oracle=oracle;self.layout=layout
        self.lines=[];self.counter=0;self.steps=0;self.call_depth=0
        instructions=sum(len(model.lines) if isinstance(model,DeferredModel) else len(model.instructions)
                         for model in models.values())
        self.step_limit=max(5_000_000,instructions*800)
        self.frame=None;self.closure_names={};self.definitions=[]
        self.environment=oracle.abstract_environment()
        self.environment.data[b'getfenv']=Native('getfenv',oracle.base[b'getfenv'])
        self.loop_stack=[];self.register_bindings={}
        self.materializing=[];self.active_closures={};self.unrolling=set();self.discarded=[]

    def fresh(self,hint='value'):
        self.counter+=1
        hint=re.sub(r'[^A-Za-z0-9_]+','_',hint).strip('_') or 'value'
        if hint[0].isdigit():hint='value_'+hint
        return hint+'_'+str(self.counter)

    def emit(self,line):
        # A statement starting with '(' would continue the previous line as a call.
        if line.startswith('('):line=';'+line
        self.lines.append(line)

    def render(self,value):
        if isinstance(value,(Symbol,Expansion)):return value.code
        if isinstance(value,Packet):return value.name
        if isinstance(value,Iterator):return value.name
        if isinstance(value,Native):return value.code
        if isinstance(value,Table):
            if value.environment:return '_ENV'
            if value.name:return value.name
            if value.meta is not None:
                self.expose_table(value);return value.name
            return '{'+', '.join('['+self.render(k)+'] = '+self.render(v) for k,v in value.data.items() if v is not None)+'}'
        if isinstance(value,Closure):return self.materialize(value)
        if isinstance(value,LocalClosure):
            previous_frame=self.frame;previous_lines=self.lines;self.lines=[]
            self.frame=Frame(previous_frame.model,dict(value.scope))
            parameters=[]
            for p in value.node.args:
                if isinstance(p,(N.Dots,N.Varargs)):raise Unsupported('Residual variadic anonymous function is unsupported.')
                name=self.fresh('argument');parameters.append(name);self.frame.scope[p.id]=Symbol(name)
            try:self.block(value.node.body)
            except PathEnd:pass
            if self.frame.returned:self.emit('return '+', '.join(self.render(v) for v in self.frame.returned))
            body=self.lines;self.lines=previous_lines;self.frame=previous_frame
            return '(function('+', '.join(parameters)+')\n'+'\n'.join('    '+line for line in body)+'\nend)'
        return literal(value)

    def get(self,obj,key):
        if isinstance(obj,tuple) and obj==('factories',):return ('factory',int(key))
        if isinstance(obj,bytes):
            if not isinstance(key,bytes):return None
            try:code='string.'+key.decode('ascii')
            except UnicodeDecodeError:return None
            fn=self.oracle.native_by_code.get(code)
            return Native(code,fn) if fn is not None else None
        if isinstance(obj,Packet):
            if key==b'n':return Symbol(obj.name+'.n','number','count',(obj,))
            return Symbol(obj.name+'['+self.render(key)+']',op='element',args=(obj,key))
        if isinstance(obj,Table):
            if obj.runtime:
                suffix='.'+key.decode() if isinstance(key,bytes) and re.fullmatch(rb'[A-Za-z_]\w*',key) else '['+self.render(key)+']'
                return Symbol(obj.name+suffix)
            if key in obj.data:return obj.data[key]
            if isinstance(key,Symbol) and getattr(self,'dynamic_loop',None):
                index,start,stop=self.dynamic_loop
                affine=self.affine(key,index)
                if affine is not None:
                    first=affine+start
                    for destination,packet,origin in reversed(obj.splices):
                        if first>=destination:
                            source_index=self.operation('+',key,origin-destination)
                            return self.get(packet,source_index)
            if isinstance(key,(int,float)):
                for destination,packet,origin in reversed(obj.splices):
                    if key>=destination:return self.get(packet,key-destination+origin)
            if isinstance(obj.meta,Table):
                index=obj.meta.data.get(b'__index')
                if isinstance(index,Table):return self.get(index,key)
                if index is not None:return self.call(index,[obj,key],1)
            if obj.environment:
                code=key.decode() if isinstance(key,bytes) and re.fullmatch(rb'[A-Za-z_]\w*',key) else '_ENV['+self.render(key)+']'
                return Symbol(code)
            return None
        if isinstance(obj,Symbol):
            if isinstance(key,bytes) and re.fullmatch(rb'[A-Za-z_]\w*',key):return Symbol(obj.code+'.'+key.decode())
            return Symbol(obj.code+'['+self.render(key)+']')
        raise Unsupported('Readable reconstruction cannot index '+repr(obj)+' with '+repr(key))

    def set(self,obj,key,value):
        if isinstance(obj,Table):
            binding=self.register_bindings.get((obj.origin,key))
            if binding is not None:
                if isinstance(value,Table):self.expose_table(value)
                self.emit(binding.code+' = '+self.render(value));obj.data[key]=binding;return
            if not obj.runtime and any(obj.origin in loop['mutable'] for loop in self.loop_stack):
                context=next(loop for loop in reversed(self.loop_stack) if obj.origin in loop['mutable'])
                previous=self.lines;self.lines=context['prefix']
                self.expose_table(obj);self.lines=previous
            if obj.runtime:
                self.emit(obj.name+'['+self.render(key)+'] = '+self.render(value));return
            if isinstance(key,Symbol) and getattr(self,'dynamic_loop',None) and isinstance(value,Symbol) and value.op=='element':
                index,start,stop=self.dynamic_loop;packet,source_index=value.args
                destination=self.affine(key,index);origin=self.affine(source_index,index)
                if destination is not None and origin is not None:
                    first=destination+start
                    obj.data={k:v for k,v in obj.data.items() if not isinstance(k,(int,float)) or k<first}
                    obj.splices.append((first,packet,origin+start));return
            if key not in obj.data and isinstance(obj.meta,Table):
                index=obj.meta.data.get(b'__newindex')
                if isinstance(index,Table):self.set(index,key,value);return
                if index is not None:self.call(index,[obj,key,value],0);return
            obj.data[key]=value;return
        if isinstance(obj,Symbol):self.emit(self.render(self.get(obj,key))+' = '+self.render(value));return
        raise Unsupported('Unsupported abstract table assignment.')

    def expressions(self,nodes,wanted=None):
        values=[]
        for i,node in enumerate(nodes):
            count=1 if i<len(nodes)-1 else (max(1,wanted-len(values)) if wanted is not None else -1)
            v=self.eval(node,count)
            values.extend(v if isinstance(v,tuple) else (v,))
        if wanted is not None:return (values+[None]*wanted)[:wanted]
        return values

    def results(self,values,wanted):
        if wanted==0:return None
        if wanted>0 and values and isinstance(values[-1],Expansion) and values[-1].packet:
            expansion=values[-1];prefix=values[:-1]
            values=prefix+[self.get(expansion.packet,expansion.start+i) for i in range(max(0,wanted-len(prefix)))]
        if wanted==1:return values[0] if values else None
        return tuple(values if wanted<0 else (values+[None]*wanted)[:wanted])

    def conditional_expression(self,node,inside_argument=False):
        """Render a narrow residual expression without evaluating it eagerly.

        Only scalar/symbol bindings are accepted. Calls to interpreter helpers,
        captured closures, concrete tables and nested call arguments remain
        unresolved; they need branch-aware abstract-state and tuple handling.
        """
        if isinstance(node,N.Name):
            value=self.frame.scope[node.id] if node.id in self.frame.scope else self.intrinsic(node.id)
            if isinstance(value,(Symbol,Native,bytes,int,float,bool,type(None))):
                return '('+self.render(value)+')'
        elif isinstance(node,(N.Number,N.String,N.Nil,N.TrueExpr,N.FalseExpr)):
            return ast.to_lua_source(node)
        elif isinstance(node,N.Index):
            # Numeric reads of the internal register bank can be replaced by
            # their current scalar binding, but never by a concrete table or
            # a runtime/metatable-backed read.
            if (isinstance(node.value,N.Name) and node.value.id=='r'
                and isinstance(node.idx,N.Number) and node.idx.n==int(node.idx.n)):
                registers=self.frame.scope.get('r')
                if isinstance(registers,Table) and not registers.runtime and registers.meta is None and not registers.splices:
                    value=registers.data.get(node.idx.n)
                    if isinstance(value,(Symbol,Native,bytes,int,float,bool,type(None))):
                        return '('+self.render(value)+')'
                raise Unsupported('UNRESOLVED: short-circuit register read needs conditional state handling.')
            target=self.conditional_expression(node.value,inside_argument)
            if node.notation==N.IndexNotation.DOT and isinstance(node.idx,N.Name):
                return '('+target+').'+node.idx.id
            key=self.conditional_expression(node.idx,inside_argument)
            return '('+target+')['+key+']'
        elif isinstance(node,N.Call) and not inside_argument:
            # Call arguments may expand their final result. Until that is
            # represented explicitly, never parenthesize a nested call there.
            fn=self.conditional_expression(node.func,True)
            args=[self.conditional_expression(a,True) for a in node.args]
            return '('+fn+')('+', '.join(args)+')'
        elif type(node) in OPS or isinstance(node,(N.Concat,N.AndLoOp,N.OrLoOp)):
            op=(OPS[type(node)][0] if type(node) in OPS else '..' if isinstance(node,N.Concat)
                else 'and' if isinstance(node,N.AndLoOp) else 'or')
            left=self.conditional_expression(node.left,inside_argument)
            right=self.conditional_expression(node.right,inside_argument)
            return '('+left+' '+op+' '+right+')'
        elif isinstance(node,(N.ULNotOp,N.UMinusOp,N.ULengthOP)):
            op='not ' if isinstance(node,N.ULNotOp) else '-' if isinstance(node,N.UMinusOp) else '#'
            return '('+op+self.conditional_expression(node.operand,inside_argument)+')'
        raise Unsupported('UNRESOLVED: short-circuit expression needs conditional state or tuple handling.')

    def eval(self,node,wanted=1):
        self.steps+=1
        if self.steps>self.step_limit:raise Unsupported('Readable reconstruction step limit exceeded.')
        if isinstance(node,(int,float)):return node
        if isinstance(node,N.Number):return node.n
        if isinstance(node,N.String):return self.oracle.lua.eval(ast.to_lua_source(node).encode())
        if isinstance(node,N.Nil):return None
        if isinstance(node,N.TrueExpr):return True
        if isinstance(node,N.FalseExpr):return False
        if isinstance(node,N.Name):
            if node.id in self.frame.scope:return self.frame.scope[node.id]
            if node.id=='pc':return self.frame.pc
            return self.intrinsic(node.id)
        if isinstance(node,N.Index):
            key=node.idx.id.encode() if node.notation==N.IndexNotation.DOT and isinstance(node.idx,N.Name) else self.eval(node.idx)
            return self.get(self.eval(node.value),key)
        if isinstance(node,N.Table):
            out=Table();sequence=1
            for f in node.fields:
                if f.key is None:key=sequence;sequence+=1
                elif isinstance(f.key,N.Name) and not f.between_brackets:key=f.key.id.encode()
                else:key=self.eval(f.key)
                out.data[key]=self.eval(f.value)
            return out
        if isinstance(node,N.AnonymousFunction):return LocalClosure(node,dict(self.frame.scope))
        if isinstance(node,N.Dots):return self.results(self.frame.scope.get('...',[]),wanted)
        if isinstance(node,(N.AndLoOp,N.OrLoOp)):
            left=self.eval(node.left);t=known_truth(left)
            if t is not None:
                if (isinstance(node,N.AndLoOp) and not t) or (isinstance(node,N.OrLoOp) and t):return left
                return self.eval(node.right)
            op='and' if isinstance(node,N.AndLoOp) else 'or'
            if not isinstance(node.right,(N.Name,N.Number,N.String,N.Nil,N.TrueExpr,N.FalseExpr)):
                # Keep the right side inside Lua's short circuit and capture
                # the resulting single value once, at this exact instruction.
                right=self.conditional_expression(node.right)
                name=self.fresh('short');self.emit('local '+name+' = ('+self.render(left)+' '+op+' '+right+')')
                return Symbol(name)
            right=self.eval(node.right)
            return Symbol('('+self.render(left)+' '+op+' '+self.render(right)+')',op=op,args=(left,right))
        if type(node) in OPS:
            left,right=self.eval(node.left),self.eval(node.right);op,fn=OPS[type(node)]
            if isinstance(node,(N.EqToOp,N.NotEqToOp)) and not isinstance(left,Symbol) and not isinstance(right,Symbol):
                eq=same(left,right);return eq if isinstance(node,N.EqToOp) else not eq
            if not isinstance(left,Symbol) and not isinstance(right,Symbol):return fn(left,right)
            code='('+self.render(left)+' '+op+' '+self.render(right)+')'
            if code in self.frame.facts:return self.frame.facts[code]
            inverse={'==':'~=','~=':'==','<':'>=','>=':'<','>':'<=','<=':'>'}.get(op)
            if inverse:
                opposite='('+self.render(left)+' '+inverse+' '+self.render(right)+')'
                if opposite in self.frame.facts:return not self.frame.facts[opposite]
            return Symbol(code,'boolean' if isinstance(node,N.RelOp) else None,op,(left,right))
        if isinstance(node,N.Concat):
            left,right=self.eval(node.left),self.eval(node.right)
            if isinstance(left,(bytes,int,float)) and isinstance(right,(bytes,int,float)):
                def text(v):return v if isinstance(v,bytes) else str(int(v) if int(v)==v else v).encode()
                return text(left)+text(right)
            return Symbol('('+self.render(left)+' .. '+self.render(right)+')','string','..',(left,right))
        if isinstance(node,N.ULNotOp):
            v=self.eval(node.operand);t=known_truth(v)
            return not t if t is not None else Symbol('(not '+self.render(v)+')','boolean','not',(v,))
        if isinstance(node,N.UMinusOp):
            v=self.eval(node.operand);return -v if isinstance(v,(int,float)) else Symbol('(-'+self.render(v)+')')
        if isinstance(node,N.ULengthOP):
            v=self.eval(node.operand)
            if isinstance(v,bytes):return len(v)
            if isinstance(v,Table):
                if v.runtime:return Symbol('#'+v.name,'number')
                i=0
                while v.data.get(i+1) is not None:i+=1
                return i
            return Symbol('#'+self.render(v),'number')
        if isinstance(node,N.Call):return self.call(self.eval(node.func),self.expressions(node.args),wanted)
        if isinstance(node,N.Invoke):
            obj=self.eval(node.source);return self.call(self.get(obj,node.func.id.encode()),[obj]+self.expressions(node.args),wanted)
        raise Unsupported('Unsupported readable expression '+type(node).__name__)

    def intrinsic(self,name):
        if name=='functions':return ('factories',)
        if name in ('write_register','capture_register','pack_values','unpack_values'):return ('intrinsic',name)
        match=re.fullmatch(r'function_(\d+)',name)
        if match:return ('factory',int(match[1]))
        native=self.oracle.native_by_code.get(name)
        return Native(name,native) if native else Symbol(name)

    def call(self,fn,args,wanted=1):
        if isinstance(fn,tuple):
            if fn[0]=='factory':return Closure(self.models[fn[1]],args[1],args[0])
            name=fn[1]
            if name=='write_register':
                regs,opened,index,value=args
                if isinstance(value,Expansion) and value.packet is None:
                    # Evaluate a residual call once; registers hold its first result.
                    name=self.fresh('value');self.emit('local '+name+' = '+value.code);value=Symbol(name)
                self.set(regs,index,value)
                cell=self.get(opened,index)
                if isinstance(cell,Table):self.set(cell,self.layout[0],value)
                return None
            if name=='capture_register':
                regs,opened,index=args;cell=self.get(opened,index)
                if cell is None:
                    vkey,ikey,rkey,okey=self.layout
                    cell=Table({vkey:self.get(regs,index),ikey:index,rkey:regs,okey:True});self.set(opened,index,cell)
                return cell
            if name=='pack_values':
                if any(isinstance(a,Expansion) for a in args):
                    name=self.fresh('results');self.emit('local '+name+' = pack_values('+', '.join(self.render(v) for v in args)+')')
                    return Packet(name)
                return Table({b'n':len(args),**{i:v for i,v in enumerate(args,1)}})
            if name=='unpack_values':
                obj=args[0];start=args[1] if len(args)>1 else 1
                stop=args[2] if len(args)>2 else (self.eval_length(obj))
                if isinstance(obj,Table) and isinstance(start,(int,float)) and isinstance(stop,(int,float)):
                    return self.results([obj.data.get(i) for i in range(int(start),int(stop)+1)],wanted)
                if isinstance(obj,Table) and obj.splices and isinstance(start,(int,float)):
                    destination,packet,origin=obj.splices[-1]
                    prefix=[obj.data.get(i) for i in range(int(start),int(destination))]
                    tail=Expansion('unpack_values('+packet.name+', '+str(int(origin))+', '+packet.name+'.n)',packet,int(origin))
                    return self.results(prefix+[tail],wanted)
                return Expansion('unpack_values('+', '.join(self.render(v) for v in args)+')')
        if isinstance(fn,Closure):
            if not any(isinstance(a,(Symbol,Expansion)) for a in args):
                try:return self.results(self.oracle.evaluate(fn,args),wanted)
                except OracleMiss as exc:self.oracle.misses[(fn.model.index,str(exc))]+=1
            from flow import bounded_loops
            if fn.model.loops and not bounded_loops(fn.model,args):
                return self.external(Symbol(self.materialize(fn),'function'),args,wanted)
            return self.results(self.run_closure(fn,args),wanted)
        if isinstance(fn,Iterator):
            header=getattr(self,'current_pc',None)
            if header not in self.frame.model.loops:raise Unsupported('Iterator call outside a structured loop.')
            start=getattr(self,'instruction_lines_start',None)
            if start is None or start[0] is not self.lines or start[1]!=len(self.lines):
                raise Unsupported('Iterator header has unsupported preceding effects.')
            # Snapshot scalar registers that the body can change and a later
            # iteration or exit can read. Without bindings, compiling one
            # symbolic iteration discarded changes and emitted e.g. return 0.
            from flow import live_registers,may_write_registers,may_capture_registers
            model=self.frame.model;region=model.loops[header]
            if model.register_flow is None:model.register_flow=live_registers(model)
            _,live=model.register_flow
            exits=set().union(*(model.successors[pc]-region for pc in region))
            exit_live=set().union(*(live.get(exit_pc,set()) for exit_pc in exits))
            header_writes=may_write_registers(model.instructions[header])
            if header_writes & exit_live:
                raise Unsupported('Iterator values used after loop are unsupported.')
            needed=set(live[header]) | exit_live
            written=set().union(*(may_write_registers(model.instructions[pc]) for pc in region if pc!=header))
            # Open captures may be observed through a closure after the loop,
            # even if no later instruction reads the register directly. Until
            # these cells can be joined safely, reject rather than lose writes.
            captured=set(self.frame.scope['open'].data)
            captured.update(*(may_capture_registers(model.instructions[pc]) for pc in region))
            if written & captured:
                raise Unsupported('Iterator loop modifies a captured register.')
            carried=written & needed
            if carried & header_writes:
                raise Unsupported('Iterator loop overwrites a live control register.')
            regs=self.frame.scope['r'];bindings=dict(self.register_bindings)
            for key in sorted(carried):
                if (regs.origin,key) in self.register_bindings:continue
                value=self.get(regs,key)
                if isinstance(value,Table):self.expose_table(value)
                variable=Symbol(self.fresh('loop_value'))
                self.emit('local '+variable.code+' = '+self.render(value))
                regs.data[key]=variable;self.register_bindings[(regs.origin,key)]=variable
            for value in list(self.frame.scope['r'].data.values()):
                if isinstance(value,Table) and not value.environment and value.meta is None and value.name is None:
                    name=self.fresh('values');initial=self.render(value);value.name=name;value.runtime=True
                    self.emit('local '+name+' = '+initial)
            matches=[Symbol(self.fresh('match' if fn.arity==1 else ('key' if i==0 else 'item'))) for i in range(fn.arity)]
            self.pending_iterator=(self.frame,header,fn,matches,bindings)
            return self.results(matches,wanted)
        if isinstance(fn,Table) and isinstance(fn.meta,Table) and fn.meta.data.get(b'__call') is not None:
            return self.call(fn.meta.data[b'__call'],[fn]+args,wanted)
        if isinstance(fn,LocalClosure):
            if any(isinstance(x,(N.Dots,N.Varargs)) for x in fn.node.args) and any(isinstance(x,N.Call) and isinstance(x.func,N.Name) and x.func.id=='select' for x in ast.walk(fn.node)):
                return self.call(('intrinsic','pack_values'),args,wanted)
            previous=self.frame;self.frame=Frame(previous.model,dict(fn.scope))
            for i,p in enumerate(fn.node.args):self.frame.scope[p.id]=args[i] if i<len(args) else None
            try:self.block(fn.node.body)
            except PathEnd:pass
            values=self.frame.returned or [];self.frame=previous
            return self.results(values,wanted)
        if isinstance(fn,Native):
            if fn.code=='getfenv':return self.frame.scope['env']
            if fn.code=='type':
                v=args[0]
                if isinstance(v,Symbol):return v.kind.encode() if v.kind else Symbol('type('+self.render(v)+')','string')
                if isinstance(v,(Table,Closure,LocalClosure,Native,Iterator)):
                    return b'table' if isinstance(v,Table) else b'function'
                return self.oracle.typ(v)
            if fn.code=='error':
                self.emit('error('+', '.join(self.render(v) for v in args)+')');self.frame.failed=True;raise PathEnd()
            if fn.code=='assert' and args and known_truth(args[0]) is True:return self.results(args,wanted)
            if fn.code=='select':
                if args[0]==b'#' and not any(isinstance(x,Expansion) for x in args):return len(args)-1
                if args[0]==b'#' and isinstance(args[-1],Expansion) and args[-1].packet:
                    expansion=args[-1]
                    return self.operation('+',self.get(expansion.packet,b'n'),len(args)-1-expansion.start)
                if isinstance(args[0],(int,float)) and not any(isinstance(x,Expansion) for x in args):return self.results(args[int(args[0]):],wanted)
            if fn.code=='pcall' and args and isinstance(args[0],Native):
                target=args[0]
                pure=target.code in ('tonumber','tostring','type','select') or target.code.startswith(('math.','string.','bit32.'))
                if pure and target.code not in ('math.random','math.randomseed') and all(isinstance(v,(bytes,int,float,bool,type(None))) for v in args[1:]):
                    value=fn.fn(target.fn,*args[1:]);values=list(value) if isinstance(value,tuple) else [value]
                    return self.results(values,wanted)
            if fn.code=='pcall' and args and isinstance(args[0],Closure):
                if args[0].model.loops:
                    return self.external(Symbol('pcall'),[Symbol(self.materialize(args[0]),'function')]+args[1:],wanted)
                saved=self.lines;self.lines=[]
                try:values=self.run_closure(args[0],args[1:]);effects=self.lines
                except Unsupported:self.lines=saved;raise
                self.lines=saved
                if not effects:return self.results([True]+values,wanted)
                # Retain protection around unknown/effectful calls.
                code='function()\n'+'\n'.join('    '+line for line in effects)
                if values:code+='\n    return '+', '.join(self.render(v) for v in values)
                code+='\nend'
                return self.external(Symbol('pcall'),[Symbol(code,'function')],wanted)
            if fn.code in ('table.unpack','unpack'):return self.call(('intrinsic','unpack_values'),args,wanted)
            if fn.code=='getmetatable' and isinstance(args[0],Table) and not args[0].runtime:return args[0].meta
            if fn.code=='setmetatable' and isinstance(args[0],Table):
                _touch(args[0]);args[0].meta=args[1]
                if args[0].runtime:
                    if isinstance(args[1],Table):self.expose_table(args[1])
                    self.emit('setmetatable('+self.render(args[0])+', '+self.render(args[1])+')')
                return args[0]
            if fn.code=='next' and (isinstance(args[0],Symbol) or isinstance(args[0],Table) and args[0].runtime):
                if getattr(self,'current_pc',None) in self.frame.model.loops:
                    return self.call(Iterator('next, '+self.render(args[0]),2),[],wanted)
            if fn.code=='next' and isinstance(args[0],Table) and not args[0].runtime:
                keys=list(args[0].data);pos=keys.index(args[1])+1 if len(args)>1 and args[1] in keys else 0
                return self.results([keys[pos],args[0].data[keys[pos]]] if pos<len(keys) else [],wanted)
            if fn.code=='rawget' and isinstance(args[0],Table) and not args[0].runtime:return args[0].data.get(args[1])
            if fn.code=='rawset' and isinstance(args[0],Table):
                if args[0].runtime:self.emit('rawset('+', '.join(self.render(v) for v in args)+')')
                else:args[0].data[args[1]]=args[2]
                return args[0]
            if fn.code=='string.gmatch' and any(isinstance(arg,Symbol) for arg in args):
                name=self.fresh('iterator');self.emit('local '+name+' = string.gmatch('+', '.join(self.render(arg) for arg in args)+')')
                return self.results([Iterator(name)],wanted)
            if fn.code in ('pairs','ipairs'):
                expression=fn.code+'('+', '.join(self.render(arg) for arg in args)+')'
                return self.results([Iterator(expression,2),None,None],wanted)
            if (fn.code.startswith(('math.','string.','bit32.')) and fn.code not in ('math.random','math.randomseed')) or fn.code in ('tonumber','tostring','rawget','rawequal'):
                try:
                    if all(isinstance(a,(bytes,int,float,bool,type(None))) for a in args):
                        value=fn.fn(*args);values=list(value) if isinstance(value,tuple) else [value]
                        return self.results(values,wanted)
                except (LuaError,Lua52Error,TypeError,ValueError):pass
            return self.external(Symbol(fn.code),args,wanted)
        if isinstance(fn,Symbol):return self.external(fn,args,wanted)
        if fn is None:
            self.emit('error("attempt to call a nil value")');self.frame.failed=True;raise PathEnd()
        raise Unsupported('Unresolved readable call of type '+type(fn).__name__)

    def external(self,fn,args,wanted):
        for value in args:
            if isinstance(value,Table) and not value.environment:self.expose_table(value)
        code=self.render(fn)+'('+', '.join(self.render(v) for v in args)+')'
        if wanted==0:self.emit(code);return None
        if wanted<0:return Expansion(code)
        hint=fn.code.split('.')[-1] if re.fullmatch(r'[\w.]+',fn.code) else 'value'
        names=[self.fresh(hint) for _ in range(wanted)]
        self.emit('local '+', '.join(names)+' = '+code)
        return self.results([Symbol(n) for n in names],wanted)

    def expose_table(self,value):
        if value.environment or value.runtime:return
        if value.name:
            value.runtime=True;return
        name=self.fresh('values');value.name=name;value.runtime=True
        self.emit('local '+name+' = {}')
        for key,child in list(value.data.items()):
            if isinstance(child,Table):self.expose_table(child)
            if child is not None:self.emit(name+'['+self.render(key)+'] = '+self.render(child))
        if value.meta is not None:
            if isinstance(value.meta,Table):self.expose_table(value.meta)
            self.emit('setmetatable('+name+', '+self.render(value.meta)+')')

    def eval_length(self,value):
        if isinstance(value,Table):
            if value.runtime:return Symbol('#'+value.name,'number')
            i=0
            while value.data.get(i+1) is not None:i+=1
            return i
        if isinstance(value,bytes):return len(value)
        return Symbol('#'+self.render(value),'number')

    def operation(self,op,left,right):
        if isinstance(left,(int,float)) and isinstance(right,(int,float)):
            return left+right if op=='+' else left-right
        if op=='+' and right==0:return left
        if op=='-' and right==0:return left
        return Symbol('('+self.render(left)+' '+op+' '+self.render(right)+')',op=op,args=(left,right))

    def affine(self,value,index):
        if same(value,index):return 0
        if isinstance(value,Symbol) and value.op in ('+','-'):
            left,right=value.args
            if isinstance(right,(int,float)):
                n=self.affine(left,index)
                if n is not None:return n+right if value.op=='+' else n-right
            if value.op=='+' and isinstance(left,(int,float)):
                n=self.affine(right,index)
                if n is not None:return n+left
        return None

    def block(self,block):
        for node in block.body:self.statement(node)

    def statement(self,node):
        if isinstance(node,N.SemiColon):return
        if isinstance(node,N.LocalAssign):
            values=self.expressions(node.values,len(node.targets))
            for t,v in zip(node.targets,values):self.frame.scope[t.id]=v
            return
        if isinstance(node,N.Assign):
            values=self.expressions(node.values,len(node.targets));targets=[]
            for t in node.targets:
                if isinstance(t,N.Name):targets.append(t.id)
                elif isinstance(t,N.Index):
                    key=t.idx.id.encode() if t.notation==N.IndexNotation.DOT and isinstance(t.idx,N.Name) else self.eval(t.idx)
                    targets.append((self.eval(t.value),key))
            for t,v in zip(targets,values):
                if isinstance(t,tuple):self.set(t[0],t[1],v)
                elif t=='pc':self.frame.pc=int(v)
                else:self.frame.scope[t]=v
            return
        if isinstance(node,N.Do):self.block(node.body);return
        if isinstance(node,N.If) or isinstance(node,N.ElseIf):
            test=self.eval(node.test);truth=known_truth(test)
            if truth is True:self.block(node.body);return
            if truth is False:
                if node.orelse:self.statement(node.orelse) if isinstance(node.orelse,N.ElseIf) else self.block(node.orelse)
                return
            self.branch(node,test);return
        if isinstance(node,N.Fornum):
            start,stop=self.eval(node.start),self.eval(node.stop);step=self.eval(node.step) if node.step is not None else 1
            if not all(isinstance(v,(int,float)) for v in (start,stop,step)) or not step:
                if not isinstance(start,(int,float)) or step!=1:raise Unsupported('Unsupported symbolic numeric loop bounds.')
                index=Symbol(self.fresh('index'),'number','index')
                old_loop=getattr(self,'dynamic_loop',None);self.dynamic_loop=(index,start,stop)
                counters={}
                for assign in ast.walk(node.body):
                    if isinstance(assign,N.Assign):
                        for t,v in zip(assign.targets,assign.values):
                            if isinstance(t,N.Name) and isinstance(v,N.AddOp) and isinstance(v.left,N.Name) and v.left.id==t.id and isinstance(v.right,N.Number) and v.right.n==1:
                                initial=self.frame.scope[t.id];counters[t.id]=initial
                                self.frame.scope[t.id]=self.operation('+',index,initial-start)
                self.frame.scope[node.target.id]=index
                previous_lines=len(self.lines)
                self.block(node.body)
                if len(self.lines)!=previous_lines:raise Unsupported('Symbolic loop contains unresolved external effects.')
                for name,initial in counters.items():self.frame.scope[name]=self.operation('+',stop,initial-start+1)
                self.dynamic_loop=old_loop
                return
            if abs((stop-start)/step)>100000:raise Unsupported('Readable loop evaluation limit exceeded.')
            i=start
            while i<=stop if step>0 else i>=stop:
                self.frame.scope[node.target.id]=i;self.block(node.body);i+=step
            return
        if isinstance(node,N.Return):self.frame.returned=self.expressions(node.values);raise PathEnd()
        if isinstance(node,N.Call):self.call(self.eval(node.func),self.expressions(node.args),0);return
        if isinstance(node,N.LocalFunction):self.frame.scope[node.name.id]=LocalClosure(node,dict(self.frame.scope));return
        if isinstance(node,N.Break):raise PathEnd()
        raise Unsupported('Unsupported readable statement '+type(node).__name__)

    def branch(self,node,test):
        base=self.frame;saved_lines=self.lines
        yes=clone(base);no=clone(base);yes.facts[test.code]=True;no.facts[test.code]=False
        self.frame=yes;self.lines=[]
        try:self.block(node.body)
        except PathEnd:pass
        yes_lines=self.lines
        self.frame=no;self.lines=[]
        try:
            if node.orelse:self.statement(node.orelse) if isinstance(node.orelse,N.ElseIf) else self.block(node.orelse)
        except PathEnd:pass
        no_lines=self.lines;self.frame=base;self.lines=saved_lines
        if yes.pc!=no.pc or (yes.returned is None)!=(no.returned is None):
            base.pc=Fork(test,yes,no,yes_lines,no_lines);raise PathEnd()
        self.merge_frames(base,yes,no,test,yes_lines,no_lines)

    def phi(self,test,yes,no,yes_lines,no_lines):
        if same(yes,no):return yes
        if test.op in ('==','~='):
            left,right=test.args
            value=right if left is None else left if right is None else None
            if value is not None:
                if test.op=='==' and yes is None and same(no,value):return value
                if test.op=='~=' and no is None and same(yes,value):return value
        if yes is True and no is False:return test
        if yes is False and no is True:return Symbol('(not '+test.code+')','boolean','not',(test,))
        name=self.fresh('value');self.emit('local '+name)
        saved=self.lines
        self.lines=yes_lines
        if isinstance(yes,Table) and not yes.environment:self.expose_table(yes)
        yes_lines.append(name+' = '+self.render(yes))
        self.lines=no_lines
        if isinstance(no,Table) and not no.environment:self.expose_table(no)
        no_lines.append(name+' = '+self.render(no));self.lines=saved
        return Symbol(name)

    def merge_frames(self,base,yes,no,test,yes_lines,no_lines):
        live_keys=set(base.scope)
        if base.native and ((yes.returned is None)!=(no.returned is None)):
            returned=yes if yes.returned is not None else no
            continuation=no if yes.returned is not None else yes
            lines=yes_lines if yes.returned is not None else no_lines
            lines.append('return'+(' '+', '.join(self.render(v) for v in returned.returned) if returned.returned else ''))
            base.scope=continuation.scope;base.pc=continuation.pc
            self.emit('if '+test.code+' then');self.lines.extend('    '+line for line in yes_lines)
            if no_lines:self.emit('else');self.lines.extend('    '+line for line in no_lines)
            self.emit('end');return
        if yes.failed and not no.failed:
            base.scope={k:no.scope.get(k) for k in live_keys};base.pc=no.pc;base.returned=no.returned
        elif no.failed and not yes.failed:
            base.scope={k:yes.scope.get(k) for k in live_keys};base.pc=yes.pc;base.returned=yes.returned
        else:
            visited=set()
            from flow import live_registers
            if base.model.register_flow is None:base.model.register_flow=live_registers(base.model)
            _,live=base.model.register_flow
            needed=live.get(base.pc,set())|set(base.scope['open'].data)
            def merge(b,y,n):
                if isinstance(b,Closure) and isinstance(y,Closure) and isinstance(n,Closure) and b.origin==y.origin==n.origin:
                    if untouched(y,b) and untouched(n,b):return b
                    key=(id(b),id(y),id(n))
                    if key in visited:return b
                    visited.add(key)
                    b.up=merge(b.up,y.up,n.up);b.environment=merge(b.environment,y.environment,n.environment)
                    return b
                if isinstance(b,Table) and isinstance(y,Table) and isinstance(n,Table):
                    # Neither side accessed this object: it still equals b.
                    if untouched(y,b) and untouched(n,b):return b
                    key=(id(b),id(y),id(n))
                    if key in visited:return b
                    visited.add(key)
                    if b.runtime:return b
                    vkey,ikey,rkey,okey=self.layout
                    if isinstance(b.data.get(rkey),Table) and isinstance(b.data.get(okey),bool) and isinstance(b.data.get(ikey),(int,float)):
                        b.data[vkey]=merge(b.data.get(vkey),y.data.get(vkey),n.data.get(vkey))
                        b.data[okey]=merge(b.data.get(okey),y.data.get(okey),n.data.get(okey))
                        if b.data[okey] is True:b.data[rkey].data[b.data[ikey]]=b.data[vkey]
                        return b
                    keys=set(y.data)|set(n.data)|set(b.data)
                    if b is base.scope['r']:keys &= needed
                    for k in keys:b.data[k]=merge(b.data.get(k),y.data.get(k),n.data.get(k))
                    return b
                if isinstance(y,Table) and isinstance(n,Table) and y.origin==n.origin:
                    return merge(Table(origin=y.origin),y,n)
                if isinstance(y,Table) and isinstance(n,Table) and y.environment and n.environment:return base.scope['env']
                return self.phi(test,y,n,yes_lines,no_lines)
            returned_both=yes.returned is not None and no.returned is not None
            for key in live_keys:
                if returned_both and key not in ('up','env'):continue
                base.scope[key]=merge(base.scope.get(key),yes.scope.get(key),no.scope.get(key))
            if yes.returned is not None and no.returned is not None:
                if base.model.index==1 and self.call_depth==1:
                    yes_lines.append('return'+(' '+', '.join(self.render(v) for v in yes.returned) if yes.returned else ''))
                    no_lines.append('return'+(' '+', '.join(self.render(v) for v in no.returned) if no.returned else ''))
                    base.returned=[]
                elif len(yes.returned)==len(no.returned):
                    base.returned=[merge(None,y,n) for y,n in zip(yes.returned,no.returned)]
                else:
                    name=self.fresh('returns');self.emit('local '+name)
                    yes_lines.append(name+' = pack_values('+', '.join(self.render(v) for v in yes.returned)+')')
                    no_lines.append(name+' = pack_values('+', '.join(self.render(v) for v in no.returned)+')')
                    base.returned=[Expansion('unpack_values('+name+', 1, '+name+'.n)',Packet(name))]
            base.failed=yes.failed and no.failed
        if yes_lines or no_lines:
            self.emit('if '+test.code+' then')
            self.lines.extend('    '+line for line in yes_lines)
            if no_lines:self.emit('else');self.lines.extend('    '+line for line in no_lines)
            self.emit('end')

    def run_closure(self,closure,args):
        if self.call_depth>30:raise Unsupported('Readable call depth exceeded.')
        previous=self.frame;previous_pc=getattr(self,'current_pc',None);self.call_depth+=1
        params=closure.model.params
        expanded=args[-1] if args and isinstance(args[-1],Expansion) else None
        prefix=args[:-1] if expanded else args
        if expanded and expanded.packet:
            registers=Table({i:(prefix[i] if i<len(prefix) else self.get(expanded.packet,expanded.start+i-len(prefix))) for i in range(params)})
            extras=prefix[params:]
            extra_table=Table({i:v for i,v in enumerate(extras,1)})
            origin=expanded.start+max(0,params-len(prefix))
            extra_table.splices.append((len(extras)+1,expanded.packet,origin))
            extra_table.data[b'n']=self.operation('+',self.get(expanded.packet,b'n'),len(extras)-origin+1)
        else:
            registers=Table({i:args[i] if i<len(args) else None for i in range(params)})
            extras=args[params:]
            extra_table=Table({b'n':len(extras),**{i:v for i,v in enumerate(extras,1)}})
        frame=Frame(closure.model,{'r':registers,'open':Table(),'up':closure.up,'env':closure.environment,
                                  'args':extra_table,
                                  'top':params-1})
        frame.native=self.call_depth==1 or bool(self.materializing and self.materializing[-1]==closure.origin)
        self.frame=frame
        try:self.run_path(frame,1,None,set())
        finally:self.frame=previous;self.current_pc=previous_pc;self.call_depth-=1
        return frame.returned or []

    def run_path(self,frame,pc,stop,seen):
        # PCs inherited from an unresolved branch are barriers: following such
        # a cycle would require reconstructing a runtime loop. Locally resolved
        # backedges can instead be evaluated with the normal global step limit.
        barriers=set(seen)
        while pc in frame.model.instructions:
            context=next((loop for loop in reversed(self.loop_stack)
                          if loop['frame'].scope['r'].origin==frame.scope['r'].origin),None)
            if context and pc==context['exit']:
                if context.get('continues'):self.emit(context['finished']+' = true')
                self.emit('break');frame.pc=pc;return
            if context and context.get('continues') and pc==context['key'][1]:
                if context.get('started'):
                    self.emit('break');frame.pc=pc;return
                context['started']=True
            if pc==stop:break
            from flow import numeric_loops
            if frame.model.numeric is None:frame.model.numeric=numeric_loops(frame.model)
            loop=frame.model.numeric.get(pc)
            if loop is not None and self.numeric_loop(frame,loop):
                if frame.returned is not None or frame.failed:return
                pc=loop.exit
                continue
            key=(frame.scope['r'].origin,pc)
            if pc in frame.model.loops and not any(loop['key']==key for loop in self.loop_stack):
                if self.while_loop(frame,pc):pc=frame.pc;continue
            if pc in seen:raise Unsupported(f'Symbolic loop in function {frame.model.index} at instruction {pc}.')
            seen.add(pc);self.frame=frame;frame.pc=pc+1
            self.current_pc=pc
            frame.scope={k:v for k,v in frame.scope.items() if k in ('r','open','up','env','args','top')}
            previous_start=getattr(self,'instruction_lines_start',None)
            self.instruction_lines_start=(self.lines,len(self.lines))
            try:self.block(frame.model.instructions[pc])
            except PathEnd:pass
            finally:self.instruction_lines_start=previous_start
            if frame.returned is not None or frame.failed:return
            if isinstance(frame.pc,Fork):
                fork=frame.pc
                context=next((loop for loop in reversed(self.loop_stack)
                              if loop['frame'].scope['r'].origin==frame.scope['r'].origin),None)
                exits={context['exit']} if context else set()
                if context and context.get('continues'):exits.add(context['key'][1])
                if context and ((fork.yes.pc in exits) != (fork.no.pc in exits)):
                    exit_yes=fork.yes.pc in exits
                    escaped=fork.yes_lines if exit_yes else fork.no_lines
                    escaped_frame=fork.yes if exit_yes else fork.no
                    continued=fork.no if exit_yes else fork.yes
                    continuation=fork.no_lines if exit_yes else fork.yes_lines
                    condition=fork.test.code if exit_yes else '(not '+fork.test.code+')'
                    self.emit('if '+condition+' then')
                    self.lines.extend('    '+line for line in escaped)
                    if context.get('continues') and escaped_frame.pc==context['exit']:
                        self.emit('    '+context['finished']+' = true')
                    self.emit('    break');self.emit('end')
                    self.lines.extend(continuation)
                    frame.scope=continued.scope;frame.pc=continued.pc;self.frame=frame
                    pc=frame.pc;continue
                pending=getattr(self,'pending_iterator',None)
                if pending and pending[0] is frame and pending[1]==pc:
                    _,header,iterator,matches,bindings=pending;self.pending_iterator=None
                    loop=frame.model.loops[header]
                    yes_inside=fork.yes.pc in loop;no_inside=fork.no.pc in loop
                    if yes_inside==no_inside:raise Unsupported('Cannot determine generic loop exit.')
                    body=fork.yes if yes_inside else fork.no
                    exit_frame=fork.no if yes_inside else fork.yes
                    body_lines=fork.yes_lines if yes_inside else fork.no_lines
                    exit_lines=fork.no_lines if yes_inside else fork.yes_lines
                    if exit_lines:
                        raise Unsupported('Iterator exit has unsupported effects.')
                    saved=self.lines;self.lines=list(body_lines)
                    context=self.loop_context(body,header,exit_frame.pc,saved)
                    self.loop_stack.append(context)
                    try:self.run_path(body,body.pc,header,set())
                    finally:
                        self.loop_stack.pop()
                        self.register_bindings=bindings
                    if body.returned is not None:
                        self.emit('return'+(' '+', '.join(self.render(v) for v in body.returned) if body.returned else ''))
                    lines=self.lines;self.lines=saved
                    self.emit('for '+', '.join(match.code for match in matches)+' in '+iterator.name+' do')
                    self.lines.extend('    '+line for line in lines);self.emit('end')
                    frame.scope=exit_frame.scope;frame.pc=exit_frame.pc;self.frame=frame
                    pc=frame.pc;continue
                yes_target=fork.yes.pc;no_target=fork.no.pc
                if not isinstance(yes_target,int) or not isinstance(no_target,int):raise Unsupported('Nested unresolved branch in a single instruction.')
                exit_node=max(frame.model.instructions)+1
                if frame.native:
                    from flow import terminal_path
                    yes_terminal=fork.yes.returned is not None or fork.yes.failed or terminal_path(frame.model,yes_target)
                    no_terminal=fork.no.returned is not None or fork.no.failed or terminal_path(frame.model,no_target)
                    if yes_terminal != no_terminal:
                        ending=fork.yes if yes_terminal else fork.no
                        continuing=fork.no if yes_terminal else fork.yes
                        saved=self.lines
                        self.lines=list(fork.yes_lines if yes_terminal else fork.no_lines)
                        if ending.returned is None and not ending.failed:self.run_path(ending,ending.pc,exit_node,set(seen))
                        if ending.returned is not None:
                            self.emit('return'+(' '+', '.join(self.render(v) for v in ending.returned) if ending.returned else ''))
                        ended_lines=self.lines;self.lines=saved
                        test=fork.test.code if yes_terminal else '(not '+fork.test.code+')'
                        self.emit('if '+test+' then');self.lines.extend('    '+line for line in ended_lines);self.emit('end')
                        self.lines.extend(fork.no_lines if yes_terminal else fork.yes_lines)
                        frame.scope=continuing.scope;frame.pc=continuing.pc;self.frame=frame
                        pc=frame.pc;continue
                yt=yes_target if fork.yes.returned is None else exit_node
                nt=no_target if fork.no.returned is None else exit_node
                common=frame.model.postdom.get(yt,{exit_node}) & frame.model.postdom.get(nt,{exit_node})
                join=max(common,key=lambda x:len(frame.model.postdom.get(x,()))) if common else exit_node
                if context and join not in context['region']:join=context['stop']
                if stop in frame.model.loops and join not in frame.model.loops[stop]:join=stop
                saved=self.lines
                self.lines=list(fork.yes_lines)
                if fork.yes.returned is None and not fork.yes.failed:self.run_path(fork.yes,yes_target,join,set(seen))
                yes_lines=self.lines
                self.lines=list(fork.no_lines)
                if fork.no.returned is None and not fork.no.failed:self.run_path(fork.no,no_target,join,set(seen))
                no_lines=self.lines;self.lines=saved;self.frame=frame
                frame.pc=join
                self.merge_frames(frame,fork.yes,fork.no,fork.test,yes_lines,no_lines)
                if frame.returned is not None or frame.failed:return
                pc=join
            else:
                if isinstance(frame.pc,int) and frame.pc<=pc:
                    seen.difference_update(node for node in tuple(seen)
                                           if frame.pc<=node<=pc and node not in barriers)
                pc=frame.pc
        frame.pc=pc

    def numeric_loop(self,frame,loop):
        from flow import live_registers
        regs=frame.scope['r']
        start,limit,step=(self.get(regs,key) for key in (loop.counter,loop.limit,loop.step))
        if all(isinstance(value,(int,float)) for value in (start,limit,step)):
            outcome=self.unroll(frame,loop)
            if outcome=='linear':return False
            if outcome=='done':return True
        if frame.model.register_flow is None:frame.model.register_flow=live_registers(frame.model)
        flow,live=frame.model.register_flow
        written=set().union(*(flow[pc][1] for pc in range(loop.header,loop.tail+1) if pc in flow))
        bindings=dict(self.register_bindings)
        for key in sorted(written & live[loop.exit]):
            value=self.get(regs,key)
            if isinstance(value,Table):self.expose_table(value)
            variable=Symbol(self.fresh('loop_value'))
            self.emit('local '+variable.code+' = '+self.render(value))
            self.register_bindings[(regs.origin,key)]=variable;regs.data[key]=variable
        for value in list(regs.data.values()):
            if isinstance(value,Table) and not value.environment and value.meta is None and value.name is None:
                name=self.fresh('values');initial=self.render(value)
                value.name=name;value.runtime=True;self.emit('local '+name+' = '+initial)
        index=Symbol(self.fresh('index'),'number')
        saved=self.lines;self.lines=[]
        self.set(regs,loop.counter,index)
        context=self.loop_context(frame,loop.header,loop.exit,saved,loop.tail)
        self.loop_stack.append(context)
        try:self.run_path(frame,loop.header,loop.tail,set())
        finally:self.loop_stack.pop()
        counter=self.register_bindings.get((regs.origin,loop.counter))
        if counter is not None:self.emit(counter.code+' = '+counter.code+' + '+self.render(step))
        self.register_bindings=bindings
        body=self.lines;self.lines=saved
        if frame.returned is not None:
            body.append('return'+(' '+', '.join(self.render(v) for v in frame.returned) if frame.returned else ''))
            frame.returned=None
        frame.failed=False
        self.emit('for '+index.code+' = '+', '.join(self.render(value) for value in (start,limit,step))+' do')
        self.lines.extend('    '+line for line in body);self.emit('end')
        frame.pc=loop.exit;self.frame=frame
        return True

    def unroll(self,frame,loop):
        """Constant-bound loops are unrolled only when they fold without effects.

        Returns 'linear' when the normal path should unroll it, 'done' when it
        has been unrolled here, or 'failed' after restoring the state, so a
        structured `for` loop is generated instead.
        """
        key=(frame.scope['r'].origin,loop.preheader)
        if key in self.unrolling:return 'linear'
        successors=frame.model.successors
        if all(successors.get(pc,set())<={pc+1} for pc in range(loop.header,loop.tail)):
            return 'linear'  # Straight-line body: unrolling cannot meet a runtime branch.
        saved=(self.lines,self.frame,getattr(self,'current_pc',None),dict(self.register_bindings),
               list(self.loop_stack),getattr(self,'pending_iterator',None),getattr(self,'dynamic_loop',None))
        started=[(context,'started' in context,context.get('started')) for context in self.loop_stack]
        world,kept=snapshot(frame)
        # Keep the scratch list alive: cached callback names are keyed by its id.
        lines=[];self.discarded.append(lines);self.lines=lines;self.unrolling.add(key)
        try:
            self.run_path(frame,loop.preheader,loop.exit,set())
            done=(not lines and not frame.failed
                  and (frame.returned is not None or frame.pc==loop.exit))
        except (Unsupported,PathEnd):done=False
        finally:
            self.unrolling.discard(key)
            (self.lines,self.frame,self.current_pc,self.register_bindings,
             self.loop_stack,self.pending_iterator,self.dynamic_loop)=saved
            for context,present,value in started:
                if present:context['started']=value
                else:context.pop('started',None)
        if done:return 'done'
        restore(world)
        return 'failed'

    def while_loop(self,frame,header):
        from flow import live_registers,called_registers
        if any(isinstance(self.get(frame.scope['r'],key),Iterator)
               for key in called_registers(frame.model.instructions[header])):return False
        region=frame.model.loops[header]
        tails=[pc for pc in region if frame.model.successors.get(pc)=={header}]
        if not tails:return False
        tail=max(tails)
        exits=set().union(*(frame.model.successors[pc]-region for pc in region))
        exits.discard(max(frame.model.instructions)+1)
        if len(exits)>1:return False
        exit_node=next(iter(exits),tail+1)
        if frame.model.register_flow is None:frame.model.register_flow=live_registers(frame.model)
        flow,live=frame.model.register_flow
        written=set().union(*(flow[pc][1] for pc in region))
        carried=written & (live[header]|live.get(exit_node,set()))
        regs=frame.scope['r'];bindings=dict(self.register_bindings)
        for index in sorted(carried):
            initial=self.get(regs,index)
            if isinstance(initial,Table):self.expose_table(initial)
            name=Symbol(self.fresh('loop_value'))
            self.emit('local '+name.code+' = '+self.render(initial))
            regs.data[index]=name;self.register_bindings[(regs.origin,index)]=name
        context=self.loop_context(frame,header,exit_node,self.lines,tail)
        context['continues']=len(tails)>1
        if context['continues']:context['finished']=self.fresh('finished')
        self.loop_stack.append(context)
        saved=self.lines;self.lines=[]
        try:self.run_path(frame,header,tail,set())
        finally:self.loop_stack.pop();self.register_bindings=bindings
        body=self.lines;self.lines=saved
        if frame.returned is not None:
            body.append('return'+(' '+', '.join(self.render(v) for v in frame.returned) if frame.returned else ''))
            frame.returned=None
        frame.failed=False
        self.emit('while true do')
        if context['continues']:
            self.emit('    local '+context['finished']+' = false');self.emit('    repeat')
            self.lines.extend('        '+line for line in body);self.emit('    until true')
            self.emit('    if '+context['finished']+' then break end')
        else:self.lines.extend('    '+line for line in body)
        self.emit('end')
        frame.pc=exit_node;self.frame=frame
        return True

    def loop_context(self,frame,header,exit_node,prefix,stop=None):
        mutable=set()
        def collect(value):
            if not isinstance(value,Table) or value.environment or value.origin in mutable:return
            mutable.add(value.origin)
            for child in value.data.values():collect(child)
        for value in frame.scope['r'].data.values():collect(value)
        for cell in frame.scope['up'].data.values():
            if isinstance(cell,Table):collect(cell.data.get(self.layout[0]))
        return {'key':(frame.scope['r'].origin,header),'frame':frame,'exit':exit_node,'mutable':mutable,
                'prefix':prefix,'stop':header if stop is None else stop,'region':frame.model.loops[header]}

    def materialize(self,closure):
        identity=closure.origin
        if identity in self.active_closures:return self.active_closures[identity]
        key=(id(self.lines),identity)
        if key in self.closure_names:return self.closure_names[key]
        name=self.fresh('callback');self.closure_names[key]=name
        self.active_closures[identity]=name
        closure=clone(closure)
        saved_lines=self.lines;self.lines=[]
        args=[Symbol(self.fresh('argument')) for _ in range(closure.model.params)]
        variadic=any(isinstance(node,N.Name) and node.id=='args'
                     for block in closure.model.instructions.values() for node in ast.walk(block))
        parameters=[v.code for v in args]
        if variadic:
            parameters.append('...')
            packet=Packet(self.fresh('arguments'))
            self.emit('local '+packet.name+' = pack_values(...)')
            args.append(Expansion('unpack_values('+packet.name+', 1, '+packet.name+'.n)',packet))
        self.materializing.append(closure.origin)
        try:result=self.run_closure(closure,args)
        finally:
            self.materializing.pop();self.active_closures.pop(identity,None)
        body=self.lines
        if result:body.append('return '+', '.join(self.render(v) for v in result))
        self.lines=saved_lines
        self.emit('local function '+name+'('+', '.join(parameters)+')\n'+'\n'.join('    '+line for line in body)+'\nend')
        return name

    def compile(self):
        root=Closure(self.models[1],Table(),self.environment)
        result=self.run_closure(root,[])
        if result:self.emit('return '+', '.join(self.render(v) for v in result))
        output='\n\n'.join(self.definitions+['\n'.join(self.lines)])+'\n'
        helpers=[]
        if 'unpack_values(' in output:helpers.append('local unpack_values = table.unpack or unpack')
        if 'pack_values(' in output:helpers.append('local function pack_values(...) return {n = select("#", ...), ...} end')
        output='\n'.join(helpers)+'\n\n'+output if helpers else output
        return output


def reconstruct(analyzer,low_source):
    models=make_models(analyzer.prototypes)
    layout=(analyzer.cell_value,analyzer.cell_index,analyzer.cell_registers,analyzer.cell_open)
    oracle=Oracle(low_source,models,layout,runtime=analyzer.runtime_name)
    compiler=Compiler(models,oracle,layout)
    result=compiler.compile()
    from readable_cleanup import cleanup
    result=cleanup(result)
    if 'native_functions[' in result:
        from lifter import native_definitions
        result='\n'.join(native_definitions(analyzer,result))+'\n\n'+result
    return result,{'folded_pure_calls':oracle.folded,'decoded_strings':len(oracle.strings),'output_kind':'structured_lua'}
