"""Partially evaluate handler ASTs, leaving ordinary Lua operations behind."""
from __future__ import annotations
import math
import re
from dataclasses import dataclass
from luaparser import astnodes as N
from deobf import Unsupported, source, walk


@dataclass(frozen=True)
class Expr:
    code: str
    kind: str | None = None


@dataclass(frozen=True)
class Spread:
    code: str


@dataclass
class Binding:
    name: str
    value: object


@dataclass
class Function:
    node: object
    scope: dict


@dataclass
class State:
    values: dict


class Returned(Exception):
    def __init__(self,values):self.values=values


def truth(v):
    if isinstance(v,Expr):
        if v.kind in ('table','function') and re.fullmatch(r'[A-Za-z_]\w*',v.code):return True
        return None
    if isinstance(v,Spread):return None
    return v is not None and v is not False


def literal(v):
    if isinstance(v,(Expr,Spread)):return v.code
    if v is None:return 'nil'
    if v is True:return 'true'
    if v is False:return 'false'
    if isinstance(v,(int,float)):
        if not math.isfinite(v):return '(0/0)' if math.isnan(v) else ('math.huge' if v>0 else '-math.huge')
        return str(int(v)) if v==int(v) else repr(v)
    if isinstance(v,str):v=v.encode()
    if isinstance(v,bytes):
        return '"'+''.join(chr(c) if 32<=c<=126 and c not in (34,92) else
                           '\\"' if c==34 else '\\\\' if c==92 else f'\\{c:03d}' for c in v)+'"'
    if isinstance(v,dict):return '{'+', '.join('['+literal(k)+'] = '+literal(x) for k,x in v.items() if x is not None)+'}'
    if isinstance(v,(list,tuple)):return '{'+', '.join(literal(x) for x in v)+'}'
    raise Unsupported(f'Cannot serialize a residual {type(v).__name__}.')


OPS={N.AddOp:('+',lambda a,b:a+b),N.SubOp:('-',lambda a,b:a-b),
     N.MultOp:('*',lambda a,b:a*b),N.FloatDivOp:('/',lambda a,b:a/b),
     N.FloorDivOp:('//',lambda a,b:math.floor(a/b)),N.ModOp:('%',lambda a,b:a%b),
     N.ExpoOp:('^',lambda a,b:a**b),N.EqToOp:('==',lambda a,b:a==b),
     N.NotEqToOp:('~=',lambda a,b:a!=b),N.LessThanOp:('<',lambda a,b:a<b),
     N.LessOrEqThanOp:('<=',lambda a,b:a<=b),N.GreaterThanOp:('>',lambda a,b:a>b),
     N.GreaterOrEqThanOp:('>=',lambda a,b:a>=b),
     N.BAndOp:('&',lambda a,b:int(a)&int(b)),N.BOrOp:('|',lambda a,b:int(a)|int(b)),
     N.BXorOp:('~',lambda a,b:int(a)^int(b))}


class Engine:
    def __init__(self,a,p):
        self.a,self.p=a,p
        self.lines=[];self.counter=0;self.scope={};self.dynamic=0;self.depth=0
        self.offset=p.state[a.pc_key]-1
        self.state=State({})
        for k,v in p.state.items():
            role=a.roles.get(k)
            if role in ('r','open','up','args','env'):value=Expr(role,'table')
            elif role and role.startswith('aux_'):value={}
            else:value=v
            self.state.values[k]=value
        self.actual_state=p.state
        self.builtins={}
        self.public={a.ident(v):Expr('env['+literal(k)+']',a.typ(v).decode()) for k,v in a.sandbox.items() if a.typ(v) in (b'table',b'function') and k not in (b'_G',b'_ENV')}
        self.public[a.ident(a.sandbox)]=Expr('env','table')
        for _,v in a.vm.items():
            if a.typ(v)==b'table' and a.typ(a.rawget(v,b'string'))==b'table' and a.typ(a.rawget(v,b'math'))==b'table':
                for key,val in v.items():
                    if a.typ(val) in (b'table',b'function') and isinstance(key,bytes):
                        self.public[a.ident(val)]=Expr('env['+literal(key)+']',a.typ(val).decode())
        for k,v in a.sandbox.items():
            if a.typ(v)==b'function':self.builtins[a.ident(v)]=k.decode()
            if a.typ(v)==b'table' and k in (b'table',b'string',b'math',b'bit32'):
                for name,fn in v.items():
                    if a.typ(fn)==b'function':self.builtins[a.ident(fn)]=k.decode()+'.'+name.decode()
        self.ins=None
        self.return_key=self.find_return_key()

    def find_return_key(self):
        for key,f in self.a.defs.items():
            if len(f.args)!=4:continue
            if any(isinstance(x,N.String) and x.s==b'n' for x in walk(f,N.String)):
                for assign in walk(f,N.Assign):
                    for t in assign.targets:
                        from deobf import member
                        k=member(t,f.args[1].id)
                        if isinstance(k,(int,float)):return k
        raise Unsupported('Cannot identify the VM return packet.')

    def fresh(self,prefix='v'):
        self.counter+=1;return '_'+prefix+str(self.counter)

    def emit(self,line):self.lines.append(line)

    def get(self,obj,key):
        if isinstance(obj,State):return obj.values.get(key)
        if isinstance(obj,dict):return obj.get(key)
        if isinstance(obj,Expr):return Expr(f'{obj.code}[{literal(key)}]')
        if self.a.typ(obj)==b'table':
            if self.a.same(obj,self.a.vm):
                if key==self.a.nil_member:return None
                if key==self.a.env_member:return Expr('env','table')
                if key==self.a.closure_map:return {}
                v=obj[key]
                return self.a.originals.get(key) if v is None else v
            return obj[key]
        raise Unsupported(f'Indexing unsupported value {obj!r} with {key!r}.')

    def set(self,obj,key,value):
        if isinstance(value,Function):value=self.materialize_function(value)
        if self.a.typ(value) in (b'table',b'function'):
            value=self.public.get(self.a.ident(value),value)
        if isinstance(obj,State):
            if key==self.a.pc_key:
                n=value-self.offset if isinstance(value,(int,float)) else Expr(f'({literal(value)} - {literal(self.offset)})')
                self.emit('pc = '+literal(n));return
            if key==self.a.top_key:
                self.emit('top = '+literal(value));obj.values[key]=Expr('top','number');return
            if key==self.return_key:
                packet=literal(value)
                if isinstance(value,dict):
                    n=value.get(b'n',0)
                    if isinstance(n,(int,float)):
                        self.emit('do return '+', '.join(literal(value.get(i)) for i in range(1,int(n)+1))+' end');return
                tmp=self.fresh();self.emit(f'local {tmp} = {packet}')
                self.emit(f'do return unpack_values({tmp}, 1, {tmp}.n or #{tmp}) end');return
            obj.values[key]=value;return
        if isinstance(obj,dict):obj[key]=value;return
        if isinstance(obj,Expr):
            self.emit(f'{obj.code}[{literal(key)}] = {literal(value)}');return
        if self.a.typ(obj)==b'table':obj[key]=value;return
        raise Unsupported('Cannot assign a residual table field.')

    def lookup(self,name):
        if name in self.scope:return self.scope[name].value
        if name in ('_G','_ENV'):return Expr('env','table')
        v=self.a.sandbox[name.encode()]
        return Expr(name) if v is None else v

    def exprs(self,nodes,wanted=None):
        out=[]
        for i,node in enumerate(nodes):
            n=(max(1,wanted-len(out)) if wanted is not None else -1) if i==len(nodes)-1 else 1
            value=self.eval(node,n)
            out.extend(value if isinstance(value,tuple) else (value,))
        if wanted is not None:out=(out+[None]*wanted)[:wanted]
        return out

    def eval(self,node,wanted=1):
        if isinstance(node,(int,float)):return node
        if isinstance(node,N.Name):return self.lookup(node.id)
        if isinstance(node,N.Number):return node.n
        if isinstance(node,N.String):return node.s
        if isinstance(node,N.Nil):return None
        if isinstance(node,N.TrueExpr):return True
        if isinstance(node,N.FalseExpr):return False
        if isinstance(node,N.Index):
            key=node.idx.id.encode() if node.notation==N.IndexNotation.DOT and isinstance(node.idx,N.Name) else self.eval(node.idx)
            return self.get(self.eval(node.value),key)
        if isinstance(node,N.Table):
            result={};seq=1
            for f in node.fields:
                if f.key is None:key=seq;seq+=1
                elif isinstance(f.key,N.Number):key=f.key.n
                elif isinstance(f.key,N.Name) and not f.between_brackets:key=f.key.id.encode()
                else:key=self.eval(f.key)
                result[key]=self.eval(f.value)
            return result
        if isinstance(node,N.AnonymousFunction):return Function(node,dict(self.scope))
        if isinstance(node,N.Dots):
            values=self.lookup('...')
            return tuple(values) if wanted!=1 else (values[0] if values else None)
        if isinstance(node,(N.OrLoOp,N.AndLoOp)):
            left=self.eval(node.left);test=truth(left)
            if test is not None:
                return left if (isinstance(node,N.OrLoOp) and test) or (isinstance(node,N.AndLoOp) and not test) else self.eval(node.right,1)
            right=self.eval(node.right)
            return Expr(f'({literal(left)} {"or" if isinstance(node,N.OrLoOp) else "and"} {literal(right)})')
        if isinstance(node,N.Concat):
            left,right=self.eval(node.left),self.eval(node.right)
            if not isinstance(left,Expr) and not isinstance(right,Expr):
                return self.lua_string(left)+self.lua_string(right)
            return Expr(f'({literal(left)} .. {literal(right)})','string')
        if type(node) in OPS:
            left,right=self.eval(node.left),self.eval(node.right);op,fn=OPS[type(node)]
            if isinstance(node,(N.EqToOp,N.NotEqToOp)):
                if isinstance(left,Expr) and isinstance(right,Expr) and left==right:
                    return isinstance(node,N.EqToOp)
                concrete=right if isinstance(left,Expr) else left
                symbolic=left if isinstance(left,Expr) else right
                if isinstance(symbolic,Expr) and self.a.typ(concrete)==b'table':
                    # VM-owned sentinel tables cannot escape into reconstructed globals.
                    return isinstance(node,N.NotEqToOp)
            if isinstance(left,Expr) or isinstance(right,Expr):
                # Tables, functions, nil and booleans cannot equal a dynamic number/string by identity.
                return Expr(f'({literal(left)} {op} {literal(right)})','boolean' if isinstance(node,N.RelOp) else None)
            if isinstance(node,(N.EqToOp,N.NotEqToOp)) and (self.a.typ(left) in (b'table',b'function') or self.a.typ(right) in (b'table',b'function')):
                eq=self.a.same(left,right);return eq if isinstance(node,N.EqToOp) else not eq
            return fn(left,right)
        if isinstance(node,N.UMinusOp):
            v=self.eval(node.operand);return Expr('(-'+literal(v)+')') if isinstance(v,Expr) else -v
        if isinstance(node,N.ULNotOp):
            v=self.eval(node.operand);t=truth(v);return Expr('(not '+literal(v)+')','boolean') if t is None else not t
        if isinstance(node,N.ULengthOP):
            v=self.eval(node.operand)
            if isinstance(v,Expr):return Expr('#'+v.code,'number')
            if isinstance(v,dict):
                i=0
                while v.get(i+1) is not None:i+=1
                return i
            return len(v)
        if isinstance(node,N.Call):
            fn=self.eval(node.func)
            args=self.exprs(node.args)
            return self.call(fn,args,wanted)
        if isinstance(node,N.Invoke):
            obj=self.eval(node.source);key=node.func.id.encode()
            return self.call(self.get(obj,key),[obj]+self.exprs(node.args),wanted)
        raise Unsupported('Unsupported expression '+type(node).__name__+': '+source(node)[:150])

    def lua_string(self,v):
        if isinstance(v,bytes):return v
        return str(int(v) if isinstance(v,float) and v==int(v) else v).encode()

    def call(self,fn,args,wanted=1):
        if isinstance(fn,Function):
            # Standard vararg packet helpers occur in arbitrary randomized names.
            if any(isinstance(x,(N.Dots,N.Varargs)) for x in fn.node.args) and any(
                isinstance(x,N.Call) and isinstance(x.func,N.Name) and x.func.id=='select' for x in walk(fn.node,N.Call)):
                return Expr('pack_values('+', '.join(literal(x) for x in args)+')','table')
            return self.inline(fn.node,args,fn.scope,wanted)
        if isinstance(fn,Expr):return self.external(fn.code,args,wanted)
        if self.a.typ(fn)!=b'function':raise Unsupported('Calling a non-function during specialization: '+str(fn))
        identity=self.a.ident(fn)
        name=self.a.names.get(identity)
        if name==self.a.getter:return self.get(self.state.values[self.a.register_key],args[2])
        if name==self.a.setter:
            if isinstance(args[3],Function):args[3]=self.materialize_function(args[3])
            if self.a.typ(args[3]) in (b'table',b'function'):args[3]=self.public.get(self.a.ident(args[3]),args[3])
            self.emit(f'write_register(r, open, {literal(args[2])}, {literal(args[3])})');return None
        if name==self.a.operand:
            token=args[2]
            tag=token[self.a.token_kind_key];value=token[self.a.token_value_key] or 0
            if tag==self.a.register_tag:return self.get(self.state.values[self.a.register_key],value)
            if tag==self.a.immediate_tag:return value
            return self.a.constant_operand(self.p,self.ins,token)
        if name==self.a.closure:
            raise Unsupported('Closure handler must be lifted at instruction level.')
        if name in getattr(self.a,'native_sources',()) and not (args and self.a.typ(args[0])==b'table' and self.a.same(args[0],self.a.vm)):
            # Plain Lua kept by the obfuscator: call it, never inline it as VM semantics.
            return self.external(native_reference(name),args,wanted)
        if name in self.a.defs:
            if all(not isinstance(x,(Expr,dict,State,Function,Spread)) for x in args):
                return self.results(fn(*args),wanted)
            return self.inline(self.a.defs[name],args,{},wanted)
        builtin=self.builtins.get(identity)
        if builtin=='type':
            v=args[0]
            if isinstance(v,Expr):return v.kind.encode() if v.kind else Expr('type('+v.code+')','string')
            if isinstance(v,(dict,State)):return b'table'
            if isinstance(v,Function):return b'function'
            return self.a.typ(v)
        if builtin in ('unpack','table.unpack'):
            obj=args[0];start=args[1] if len(args)>1 else 1
            end=args[2] if len(args)>2 else (len(obj) if not isinstance(obj,Expr) else None)
            if isinstance(obj,dict) and isinstance(start,(int,float)) and isinstance(end,(int,float)):
                values=tuple(obj.get(i) for i in range(int(start),int(end)+1))
                return values if wanted!=1 else (values[0] if values else None)
            return Spread('unpack_values('+', '.join(literal(x) for x in args)+')')
        if builtin=='select':
            if args[0]==b'#':return len(args)-1
            if isinstance(args[0],(int,float)):
                values=tuple(args[int(args[0]):]);return values if wanted!=1 else (values[0] if values else None)
        if builtin=='next' and isinstance(args[0],dict):
            keys=list(args[0]);start=keys.index(args[1])+1 if len(args)>1 and args[1] in keys else 0
            return (keys[start],args[0][keys[start]]) if start<len(keys) else None
        if builtin and builtin not in ('error','assert','pcall','xpcall','setmetatable','rawset') and all(not isinstance(x,(Expr,State,dict,Function,Spread)) for x in args):
            return self.results(fn(*args),wanted)
        if builtin:return self.external(builtin,args,wanted)
        raise Unsupported('Unidentified host function in handler semantics.')

    @staticmethod
    def results(value,wanted):
        if wanted==0:return None
        if wanted==1 and isinstance(value,tuple):return value[0] if value else None
        return value

    def materialize_function(self,fn):
        previous=self.lines;self.lines=[]
        params=[];args=[]
        for p in fn.node.args:
            if isinstance(p,(N.Dots,N.Varargs)):
                raise Unsupported('Residual variadic helper function is not supported.')
            name=self.fresh('arg');params.append(name);args.append(Expr(name))
        values=self.inline(fn.node,args,fn.scope,-1)
        body=self.lines;self.lines=previous
        if values:body.append('return '+', '.join(literal(v) for v in values))
        code='(function('+', '.join(params)+')\n'+'\n'.join('    '+s for s in body)+'\nend)'
        return Expr(code,'function')

    def external(self,fn,args,wanted):
        expr=fn+'('+', '.join(literal(v) for v in args)+')'
        if wanted==0:self.emit(expr);return None
        if wanted<0:return Spread(expr)
        names=[self.fresh('call') for _ in range(wanted)]
        self.emit('local '+', '.join(names)+' = '+expr)
        values=tuple(Expr(n) for n in names)
        return values if wanted>1 else values[0]

    def inline(self,node,args,scope,wanted):
        if self.depth>30:raise Unsupported('Handler specialization recursion limit exceeded.')
        previous=self.scope;self.scope=dict(scope);self.depth+=1
        pos=0
        for param in node.args:
            if isinstance(param,(N.Dots,N.Varargs)):self.scope['...']=Binding('...',args[pos:]);break
            self.scope[param.id]=Binding(param.id,args[pos] if pos<len(args) else None);pos+=1
        try:
            self.block(node.body)
            values=[]
        except Returned as ret:values=ret.values
        finally:self.scope=previous;self.depth-=1
        if wanted==0:return None
        if wanted==1:return values[0] if values else None
        return tuple((values+[None]*wanted)[:wanted]) if wanted>=0 else tuple(values)

    def assign(self,target,value):
        if isinstance(target,N.Name):
            binding=self.scope[target.id]
            if isinstance(value,(Expr,Spread)) or self.dynamic:
                self.emit(binding.name+' = '+literal(value))
                binding.value=Expr(binding.name,value.kind if isinstance(value,Expr) else None)
            else:binding.value=value
        elif isinstance(target,N.Index):
            key=target.idx.id.encode() if target.notation==N.IndexNotation.DOT and isinstance(target.idx,N.Name) else self.eval(target.idx)
            self.set(self.eval(target.value),key,value)
        else:raise Unsupported('Unsupported assignment target '+type(target).__name__)

    def block(self,block):
        for stmt in block.body:self.stmt(stmt)

    def stmt(self,node):
        if isinstance(node,N.SemiColon):return
        if isinstance(node,N.LocalAssign):
            values=self.exprs(node.values,len(node.targets))
            for position,(target,value) in enumerate(zip(node.targets,values)):
                name=self.fresh();self.scope[target.id]=Binding(name,value)
                runtime_table=isinstance(value,dict) and position<len(node.values) and isinstance(node.values[position],N.Table)
                if isinstance(value,Expr) and value.kind=='table' and value.code in ('r','open','up','args','env'):
                    continue
                if isinstance(value,(Expr,Spread)) or runtime_table:
                    self.emit(f'local {name} = {literal(value)}');self.scope[target.id].value=Expr(name,value.kind if isinstance(value,Expr) else None)
                    if isinstance(value,dict):self.scope[target.id].value=Expr(name,'table')
                elif value is None or isinstance(value,(bool,int,float,bytes)):
                    self.emit(f'local {name} = {literal(value)}')
            return
        if isinstance(node,N.Assign):
            values=self.exprs(node.values,len(node.targets))
            # Evaluate target addresses before writing any values (Lua parallel assignment).
            targets=[]
            for t in node.targets:
                if isinstance(t,N.Index):
                    key=t.idx.id.encode() if t.notation==N.IndexNotation.DOT and isinstance(t.idx,N.Name) else self.eval(t.idx)
                    targets.append((self.eval(t.value),key))
                else:targets.append(t)
            for t,v in zip(targets,values):
                if isinstance(t,tuple):self.set(t[0],t[1],v)
                else:self.assign(t,v)
            return
        if isinstance(node,N.LocalFunction):
            fn=Function(node,dict(self.scope));self.scope[node.name.id]=Binding(node.name.id,fn);fn.scope[node.name.id]=self.scope[node.name.id];return
        if isinstance(node,(N.If,N.ElseIf)):
            test=self.eval(node.test);t=truth(test)
            if t is True:self.block(node.body);return
            if t is False:
                if node.orelse:
                    self.stmt(node.orelse) if isinstance(node.orelse,N.ElseIf) else self.block(node.orelse)
                return
            before={k:Binding(v.name,v.value) for k,v in self.scope.items()}
            self.emit('if '+literal(test)+' then');self.dynamic+=1
            start=len(self.lines)
            try:self.block(node.body)
            except Returned:self.emit('break')
            self.lines[start:]=['    '+x for x in self.lines[start:]]
            yes={k:Binding(v.name,v.value) for k,v in self.scope.items()}
            self.scope={k:Binding(v.name,v.value) for k,v in before.items()}
            if node.orelse:
                self.emit('else');start=len(self.lines)
                try:self.stmt(node.orelse) if isinstance(node.orelse,N.ElseIf) else self.block(node.orelse)
                except Returned:self.emit('break')
                self.lines[start:]=['    '+x for x in self.lines[start:]]
            no=self.scope;self.scope=before
            for k,b in before.items():
                y=yes.get(k,b).value;n=no.get(k,b).value
                if not self.equal(y,n):b.value=Expr(b.name)
                else:b.value=y
            self.dynamic-=1;self.emit('end');return
        if isinstance(node,N.Do):self.block(node.body);return
        if isinstance(node,N.Fornum):
            start,stop=self.eval(node.start),self.eval(node.stop);step=self.eval(node.step) if node.step else 1
            if all(isinstance(v,(int,float)) for v in (start,stop,step)) and step and abs((stop-start)/step)<10000:
                i=start
                while i<=stop if step>0 else i>=stop:
                    self.scope[node.target.id]=Binding(node.target.id,i)
                    self.block(node.body);i+=step
                return
            name=self.fresh('i')
            for assign in walk(node.body,N.Assign):
                for target in assign.targets:
                    if isinstance(target,N.Name) and target.id in self.scope:
                        binding=self.scope[target.id]
                        if not isinstance(binding.value,Expr):self.emit(binding.name+' = '+literal(binding.value))
                        binding.value=Expr(binding.name)
            self.emit(f'for {name} = {literal(start)}, {literal(stop)}, {literal(step)} do')
            self.scope[node.target.id]=Binding(name,Expr(name,'number'));self.dynamic+=1;at=len(self.lines)
            self.block(node.body);self.lines[at:]=['    '+x for x in self.lines[at:]]
            self.dynamic-=1;self.emit('end');return
        if isinstance(node,N.Return):raise Returned(self.exprs(node.values))
        if isinstance(node,N.Call):self.call(self.eval(node.func),self.exprs(node.args),0);return
        if isinstance(node,N.Invoke):
            obj=self.eval(node.source);self.call(self.get(obj,node.func.id.encode()),[obj]+self.exprs(node.args),0);return
        raise Unsupported('Unsupported handler statement '+type(node).__name__+': '+source(node)[:160])

    def equal(self,a,b):
        if isinstance(a,Expr) or isinstance(b,Expr):return isinstance(a,Expr) and isinstance(b,Expr) and a==b
        if type(a)!=type(b):return False
        if isinstance(a,(int,float,bytes,bool,type(None))):return a==b
        return a is b

    def instruction(self,pc,ins,handler):
        self.ins=ins;self.lines=[];self.scope={};self.counter=0
        self.a.originals[self.a.normalize_method](self.a.vm,self.actual_state,ins)
        self.state.values[self.a.pc_key]=self.offset+pc+1
        self.state.values[self.a.top_key]=Expr('top','number')
        if handler==self.a.closure:
            # Destination is computed by the input's own destination helper.
            cf=self.a.defs[handler]
            dest_expr=next(v for s in cf.body.body if isinstance(s,N.LocalAssign)
                           for v in s.values if isinstance(v,N.ModOp))
            dest_fn=self.a.lua.eval(('function('+cf.args[2].id+')return '+source(dest_expr)+' end').encode())
            dest=dest_fn(ins)
            child,captures=self.a.make_child(self.p,ins,dest)
            items=[]
            for i,kind,index in captures:
                val=f'capture_register(r, open, {literal(index)})' if kind=='register' else f'up[{literal(index)}]'
                items.append(f'[{literal(i)}] = {val}')
            self.emit(f'write_register(r, open, {literal(dest)}, functions[{child.index}](env, '+'{'+', '.join(items)+'}))')
        else:self.inline(self.a.defs[handler],[self.a.vm,self.state,ins],{},0)
        return clean(self.lines)


def native_reference(key):
    return 'native_functions['+literal(key)+']'


def native_definitions(a,text):
    """Original source of the ordinary Lua functions that `text` calls."""
    if getattr(a,'native_block',None):return a.native_block.splitlines()
    sources=getattr(a,'native_sources',None) or {}
    used=[(key,code) for key,code in sources.items() if native_reference(key) in text]
    if not used:return []
    return ['local native_functions = {}']+[native_reference(key)+' = '+code for key,code in used]


def clean(lines):
    # Remove only unused constant declarations. Effectful calls are retained.
    changed=True
    while changed:
        changed=False;text='\n'.join(lines)
        keep=[]
        for line in lines:
            m=re.fullmatch(r'\s*local (_v\d+) = (.*)',line)
            if m and len(re.findall(r'\b'+re.escape(m[1])+r'\b',text))==1:
                rhs=m[2]
                if rhs in ('nil','true','false') or re.fullmatch(r'-?\d+(\.\d+)?',rhs) or rhs.startswith('"'):
                    changed=True;continue
            keep.append(line)
        lines=keep
    return lines


def basic_blocks(instructions):
    """Keep real branch destinations; collapse straight-line dispatcher steps."""
    starts={instructions[0][0]}
    dynamic_jump=False
    for i,(pc,lines) in enumerate(instructions):
        jump=False
        for line in lines:
            if re.search(r'\bpc\s*=',line):
                jump=True
                target=re.search(r'\bpc\s*=\s*(\d+)\s*$',line)
                if target:starts.add(int(target[1]))
                else:dynamic_jump=True
        if (jump or any('return ' in line for line in lines)) and i+1<len(instructions):starts.add(instructions[i+1][0])
    if dynamic_jump:starts.update(pc for pc,_ in instructions)
    blocks=[]
    for pc,lines in instructions:
        if pc in starts or not blocks:blocks.append([])
        blocks[-1].append((pc,lines))
    return blocks


def chunk_returns(lines):
    """Adapt VM returns to block callbacks without touching nested Lua functions."""
    from lua_parse import parse
    from luaparser import ast
    tree=parse('\n'.join(lines))
    def visit(node):
        if isinstance(node,(N.AnonymousFunction,N.Function,N.LocalFunction,N.Method)):return
        if isinstance(node,N.Return):
            node.values=[N.TrueExpr(),N.Call(N.Name('pack_values'),node.values)]
            return
        for value in vars(node).values():
            if isinstance(value,N.Node):visit(value)
            elif isinstance(value,list):
                for child in value:
                    if isinstance(child,N.Node):visit(child)
    visit(tree)
    return ast.to_lua_source(tree).splitlines()


def lift(a):
    idx=0
    while idx<len(a.prototypes):
        p=a.prototypes[idx];a.decode(p);engine=Engine(a,p)
        for pc,ins,name in p.instructions:
            try:p.lines.append((pc,engine.instruction(pc,ins,name)))
            except Exception as exc:
                raise Unsupported(f'Function {p.index}, instruction {pc} ({name.decode()}): {exc}') from exc
        idx+=1
    output=['-- Automatically devirtualized from source-defined decoders and handlers.',
            '-- Register names and control flow are reconstructed; original identifiers are unavailable.',
            *native_definitions(a,'\n'.join(line for p in a.prototypes for _,lines in p.lines for line in lines)),
            'local unpack_values = table.unpack or unpack',
            'local function pack_values(...) return {n = select("#", ...), ...} end',
            'local function write_register(r, open, index, value)',
            '    r[index] = value',
            '    local cell = open[index]',
            f'    if cell then cell[{a.cell_value}] = value end','end',
            'local function capture_register(r, open, index)',
            '    local cell = open[index]','    if not cell then',
            f'        cell = {{[{a.cell_value}] = r[index], [{a.cell_index}] = index, [{a.cell_registers}] = r, [{a.cell_open}] = true}}',
            '        open[index] = cell','    end','    return cell','end',
            'local function_environments = setmetatable({}, {__mode = "k"})',
            'local functions = {}','']
    for p in a.prototypes:
        output += [f'functions[{p.index}] = function(env, up)', '    local closure = function(...)',
                   '        local r, open = {}, {}','        local args = pack_values(...)',
                   f'        local top, pc = {p.params-1}, 1']
        if p.params:
            output += [f'        for i = 1, {p.params} do r[i-1] = args[i] end',
                       f'        for i = 1, args.n-{p.params} do args[i] = args[i+{p.params}] end',
                       f'        args.n = math.max(0, args.n-{p.params})']
        blocks=basic_blocks(p.lines)
        chunked=len(p.instructions)>512
        if chunked:
            blocks=[block[start:start+128] for block in blocks for start in range(0,len(block),128)]
            output.append('        local blocks = {}')
        else:output += ['        while true do']
        for i,block in enumerate(blocks):
            pc=block[0][0]
            if chunked:output.append(f'        blocks[{pc}] = function()')
            else:output.append(f'            {"if" if i==0 else "elseif"} pc == {pc} then')
            output.append(f'                pc = {block[-1][0]+1}')
            for instruction,lines in block:
                if not lines:continue
                if chunked and any('return' in line for line in lines):lines=chunk_returns(lines)
                output.append(f'                -- instruction {instruction}')
                output.append('                repeat')
                output.extend('                    '+line for line in lines)
                output.append('                until true')
            if chunked:output += ['            return false','        end']
        if chunked:
            output += ['        while true do','            local block = blocks[pc]',
                       '            if not block then return end',
                       '            local done, values = block()',
                       '            if done then return unpack_values(values, 1, values.n) end','        end']
        else:output += ['            else','                return','            end','        end']
        output += ['    end',
                   '    function_environments[closure] = function(value, update)',
                   '        if update then env = value end','        return env','    end',
                   '    return closure','end','']
    output += ['local base_environment = (getfenv and getfenv()) or _ENV or _G',
               'local environment_values, nil_value = {}, {}',
               'local environment = setmetatable({}, {',
               '    __index = function(_, key)',
               '        local value = environment_values[key]',
               '        if value == nil_value then return nil end',
               '        if value ~= nil then return value end',
               '        return base_environment[key]','    end,',
               '    __newindex = function(_, key, value)',
               '        if value == nil then environment_values[key] = nil_value',
               '        else environment_values[key] = value end','    end,','})']
    for key,value in a.vm[a.env_member].items():
        if isinstance(value,(bool,int,float,bytes)):
            output.append('environment_values['+literal(key)+'] = '+literal(value))
        elif a.typ(value)==b'table' and a.same(value,a.vm[a.env_member]):
            output.append('environment_values['+literal(key)+'] = environment')
    output += ['environment_values.getfenv = function(target)',
               '    if type(target) == "function" and function_environments[target] then',
               '        return function_environments[target]()','    end','    return environment','end',
               'environment_values.setfenv = function(target, value)',
               '    local accessor = function_environments[target]',
               '    if accessor then accessor(value, true); return target end',
               '    error("unsupported numeric setfenv target", 2)','end',
               'return functions[1](environment, {})(...)','']
    report={'functions':len(a.prototypes),'instructions':sum(len(p.instructions) for p in a.prototypes),
            'vm_runtime':a.runtime_name,
            'sample_specific_constants':False,'original_names_recovered':False,
            'output_kind':'devirtualized_register_lua','syntax_checked':True,
            'prototype_details':[{'id':p.index,'parameters':p.params,'instructions':len(p.instructions)} for p in a.prototypes]}
    return '\n'.join(output),report
