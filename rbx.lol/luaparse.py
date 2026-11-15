"""Minimal Lua parser with selected Luau syntax, producing a tuple-based AST.

This is intentionally a small wrapper/interpreter grammar, not a complete
Luau front end; each added Luau construct must have parser and runtime tests.
"""
import re

class LuaSyntaxError(Exception): pass

KEYWORDS = {'and','break','continue','do','else','elseif','end','false','for','function','if','in','local','nil','not','or','repeat','return','then','true','until','while'}

TOKEN_RE = re.compile(r'''
 (?P<ws>[ \t\r\n]+)
|(?P<comment>--(?:\[(?P<ceq>=*)\[.*?\](?P=ceq)\]|[^\n]*))
|(?P<name>[A-Za-z_][A-Za-z_0-9]*)
|(?P<num>0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)
|(?P<lstr>\[(?P<seq>=*)\[.*?\](?P=seq)\])
|(?P<str>"(?:[^"\\\n]|\\.|\\\n)*"|'(?:[^'\\\n]|\\.|\\\n)*')
|(?P<op>\.\.\.|\.\.=|\.\.|//=|\+=|-=|\*=|/=|%=|\^=|==|~=|<=|>=|//|[-+*/%^\#<>=(){}\[\];:,.])
''', re.X | re.S)

_ESC = {'n':'\n','t':'\t','r':'\r','a':'\a','b':'\b','f':'\f','v':'\v','\\':'\\','"':'"',"'":"'",'\n':'\n'}
def unescape(s):
    out=[]; i=0; n=len(s)
    while i<n:
        c=s[i]
        if c!='\\': out.append(c); i+=1; continue
        i+=1; c=s[i]
        if c.isdigit():
            j=i
            while j<n and j<i+3 and s[j].isdigit(): j+=1
            out.append(chr(int(s[i:j])&255)); i=j
        elif c=='x': out.append(chr(int(s[i+1:i+3],16))); i+=3
        elif c=='z':
            i+=1
            while i<n and s[i] in ' \t\r\n': i+=1
        else: out.append(_ESC.get(c,c)); i+=1
    return ''.join(out)

def tokenize(src):
    toks=[]; pos=0; n=len(src); line=1
    if src.startswith('#'):
        pos=src.find('\n')
    while pos<n:
        m=TOKEN_RE.match(src,pos)
        if not m: raise LuaSyntaxError('bad char %r at %d'%(src[pos],pos))
        k=m.lastgroup
        t=m.group(0)
        if k=='ceq' or k=='seq': k = 'comment' if m.group('comment') else 'lstr'
        if k=='name':
            toks.append(('kw' if t in KEYWORDS else 'name', t))
        elif k=='num':
            if t[:2] in('0x','0X'): v=int(t,16)
            else:
                v=float(t)
                if v==int(v) and abs(v)<2**53 and 'e' not in t.lower() and '.' not in t: v=int(v)
                elif v==int(v) and abs(v)<2**53: v=int(v)
            toks.append(('num',v))
        elif k=='str': toks.append(('str',unescape(t[1:-1])))
        elif k=='lstr':
            sq=len(m.group('seq'))+2
            body=t[sq:-sq]
            if body.startswith('\n'): body=body[1:]
            toks.append(('str',body))
        elif k=='op': toks.append(('op',t))
        pos=m.end()
    toks.append(('eof',None))
    return toks

BINPRI = {'or':(1,1),'and':(2,2),'<':(3,3),'>':(3,3),'<=':(3,3),'>=':(3,3),'~=':(3,3),'==':(3,3),
          '..':(5,4),'+':(6,6),'-':(6,6),'*':(7,7),'/':(7,7),'%':(7,7),'//':(7,7),'^':(10,9)}
UNPRI = 8

class Parser:
    def __init__(s, src):
        s.t=tokenize(src); s.i=0
    def peek(s): return s.t[s.i]
    def nxt(s):
        x=s.t[s.i]; s.i+=1; return x
    def check(s,k,v=None):
        t=s.t[s.i]; return t[0]==k and (v is None or t[1]==v)
    def accept(s,k,v=None):
        if s.check(k,v): s.i+=1; return True
        return False
    def expect(s,k,v=None):
        if not s.check(k,v): raise LuaSyntaxError('expected %s %s got %r at token %d'%(k,v,s.peek(),s.i))
        return s.nxt()
    def block(s):
        stmts=[]
        while True:
            t=s.peek()
            if t[0]=='eof' or (t[0]=='kw' and t[1] in('end','else','elseif','until')): break
            if t==('kw','return'):
                s.nxt(); exprs=[]
                if not(s.peek()[0]=='eof' or (s.peek()[0]=='kw' and s.peek()[1] in('end','else','elseif','until')) or s.check('op',';')):
                    exprs=s.exprlist()
                s.accept('op',';')
                stmts.append(('return',exprs)); break
            st=s.statement()
            if st is not None: stmts.append(st)
        return stmts
    def statement(s):
        t=s.peek()
        if t[0]=='op' and t[1]==';': s.nxt(); return None
        if t[0]=='kw':
            v=t[1]
            if v=='if':
                s.nxt(); clauses=[]; cond=s.expr(); s.expect('kw','then'); body=s.block(); clauses.append((cond,body)); els=None
                while True:
                    if s.accept('kw','elseif'):
                        c=s.expr(); s.expect('kw','then'); b=s.block(); clauses.append((c,b))
                    elif s.accept('kw','else'):
                        els=s.block(); s.expect('kw','end'); break
                    else: s.expect('kw','end'); break
                return ('if',clauses,els)
            if v=='while':
                s.nxt()
                if s.accept('kw','local'):
                    name=s.expect('name')[1]
                    s.expect('op','=')
                    value=s.expr()
                    s.expect('kw','do')
                    body=s.block()
                    s.expect('kw','end')
                    # Luau 0.746's `while local name = value do` binds the
                    # value for the body only and reevaluates it each iteration.
                    # Lower it into the existing Lua AST without hoisting the
                    # local outside its loop-body scope.
                    guard=('if',[(('unop','not',('name',name)),[('break',)])],None)
                    return ('while',('true',),[('local',[name],[value]),guard]+body)
                c=s.expr(); s.expect('kw','do'); b=s.block(); s.expect('kw','end'); return ('while',c,b)
            if v=='do':
                s.nxt(); b=s.block(); s.expect('kw','end'); return ('do',b)
            if v=='for':
                s.nxt(); n1=s.expect('name')[1]
                if s.accept('op','='):
                    a=s.expr(); s.expect('op',','); b=s.expr(); c=None
                    if s.accept('op',','): c=s.expr()
                    s.expect('kw','do'); body=s.block(); s.expect('kw','end')
                    return ('fornum',n1,a,b,c,body)
                names=[n1]
                while s.accept('op',','): names.append(s.expect('name')[1])
                s.expect('kw','in'); exprs=s.exprlist(); s.expect('kw','do'); body=s.block(); s.expect('kw','end')
                return ('forin',names,exprs,body)
            if v=='repeat':
                s.nxt(); b=s.block(); s.expect('kw','until'); c=s.expr(); return ('repeat',b,c)
            if v=='function':
                s.nxt(); n=s.expect('name')[1]; target=('name',n); isself=False
                while True:
                    if s.accept('op','.'): target=('index',target,('str',s.expect('name')[1]))
                    elif s.accept('op',':'): target=('index',target,('str',s.expect('name')[1])); isself=True; break
                    else: break
                f=s.funcbody(isself)
                return ('assign',[target],[f])
            if v=='local':
                s.nxt()
                if s.accept('kw','function'):
                    n=s.expect('name')[1]; f=s.funcbody(False); return ('localfunc',n,f)
                names=[s.expect('name')[1]]
                while s.accept('op',','): names.append(s.expect('name')[1])
                exprs=[]
                if s.accept('op','='): exprs=s.exprlist()
                return ('local',names,exprs)
            if v=='break': s.nxt(); return ('break',)
            if v=='continue': s.nxt(); return ('continue',)
        e=s.suffixed()
        if s.peek()[0]=='op' and s.peek()[1] in ('+=','-=','*=','/=','//=','%=','^=','..='):
            op=s.nxt()[1][:-1]
            if e[0] not in ('name','index'): raise LuaSyntaxError('invalid compound-assignment target')
            return ('compoundassign',e,op,s.expr())
        if s.check('op','=') or s.check('op',','):
            targets=[e]
            while s.accept('op',','): targets.append(s.suffixed())
            s.expect('op','='); exprs=s.exprlist()
            return ('assign',targets,exprs)
        if e[0] not in('call','mcall'): raise LuaSyntaxError('syntax error near token %d %r'%(s.i,s.peek()))
        return ('callstmt',e)
    def funcbody(s,isself):
        s.expect('op','('); params=['self'] if isself else []; va=False
        if not s.check('op',')'):
            while True:
                if s.accept('op','...'): va=True; break
                params.append(s.expect('name')[1])
                if not s.accept('op',','): break
        s.expect('op',')'); b=s.block(); s.expect('kw','end')
        return ('function',params,va,b)
    def exprlist(s):
        l=[s.expr()]
        while s.accept('op',','): l.append(s.expr())
        return l
    def primary(s):
        t=s.nxt()
        if t[0]=='name': return ('name',t[1])
        if t==('op','('):
            e=s.expr(); s.expect('op',')'); return ('paren',e)
        raise LuaSyntaxError('unexpected %r at token %d'%(t,s.i))
    def suffixed(s):
        e=s.primary()
        while True:
            t=s.peek()
            if t==('op','.'): s.nxt(); e=('index',e,('str',s.expect('name')[1]))
            elif t==('op','['):
                s.nxt(); k=s.expr(); s.expect('op',']'); e=('index',e,k)
            elif t==('op',':'):
                s.nxt(); n=s.expect('name')[1]; args=s.callargs(); e=('mcall',e,n,args)
            elif t[0]=='op' and t[1]=='(' or t[0]=='str' or t==('op','{'):
                e=('call',e,s.callargs())
            else: return e
    def callargs(s):
        t=s.peek()
        if t==('op','('):
            s.nxt()
            if s.accept('op',')'): return []
            a=s.exprlist(); s.expect('op',')'); return a
        if t[0]=='str': s.nxt(); return [('str',t[1])]
        if t==('op','{'): return [s.table()]
        raise LuaSyntaxError('bad call args at %d'%s.i)
    def table(s):
        s.expect('op','{'); items=[]
        while not s.check('op','}'):
            if s.check('op','['):
                s.nxt(); k=s.expr(); s.expect('op',']'); s.expect('op','='); items.append(('kv',k,s.expr()))
            elif s.peek()[0]=='name' and s.t[s.i+1]==('op','='):
                n=s.nxt()[1]; s.nxt(); items.append(('kv',('str',n),s.expr()))
            else: items.append(('pos',s.expr()))
            if not (s.accept('op',',') or s.accept('op',';')): break
        s.expect('op','}')
        return ('table',items)
    def simple(s):
        t=s.peek()
        if t[0]=='num': s.nxt(); return ('num',t[1])
        if t[0]=='str': s.nxt(); return ('str',t[1])
        if t==('kw','nil'): s.nxt(); return ('nil',)
        if t==('kw','true'): s.nxt(); return ('true',)
        if t==('kw','false'): s.nxt(); return ('false',)
        if t==('op','...'): s.nxt(); return ('vararg',)
        if t==('op','{'): return s.table()
        if t==('kw','function'): s.nxt(); return s.funcbody(False)
        return s.suffixed()
    def expr(s,limit=0):
        t=s.peek()
        if t==('kw','not') or t==('op','-') or t==('op','#'):
            s.nxt(); o=s.expr(UNPRI); l=('unop',t[1],o)
        else: l=s.simple()
        while True:
            t=s.peek()
            op=t[1] if t[0] in('op','kw') else None
            if op not in BINPRI or (t[0]=='kw' and op not in('and','or')): break
            lp,rp=BINPRI[op]
            if lp<=limit: break
            s.nxt(); r=s.expr(rp); l=('binop',op,l,r)
        return l

def parse(src):
    p=Parser(src); b=p.block()
    if p.peek()[0]!='eof': raise LuaSyntaxError('trailing tokens at %d: %r'%(p.i,p.peek()))
    return b
