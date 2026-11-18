'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
function generate(script) {
  const result = spawnSync(process.env.HERCULES_PYTHON || process.env.PYTHON_BIN || 'python3', ['-c', script], {
    cwd: path.resolve(__dirname, '../../Hercules/deobfuscator'), encoding: 'utf8', timeout: 30000,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('compacted dispatch matches baseline on synthetic loops, joins, closures and open returns', async () => {
  const script = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n, **kw): return Instruction(S=OPNAMES.index(n), **kw)',
    "get=Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])",
    "root=Chunk(Parameters=3, MaxStack=6, Protos=[get], Instructions=[op('NEWTABLE', A=4), op('FORPREP', A=0, f=4), op('CLOSURE', A=5, F=0), op('MOVE', B=3), op('SETTABLE', A=4, B=3, C=5), op('CLOSE', A=3), op('FORLOOP', A=0, f=-5), op('RETURN', A=4, B=2)])",
    "inst=[]\nfor _ in range(16): inst += [op('TEST', A=0, C=1), op('JMP', f=1), op('MOVE', A=3, B=1)]\ninst += [op('CALL', A=2, B=1, C=0), op('RETURN', A=2, B=0)]",
    'joins=Chunk(Parameters=3, MaxStack=4, Instructions=inst)',
    'print("local __herc_vm_tonumber, __herc_vm_abs, __herc_vm_select, __herc_vm_unpack = tonumber, math.abs, select, unpack")',
    'for name,chunk in [("loop", root),("join", joins)]:\n for compact in [False, True]:\n  r=reconstruct(analyse_proto(chunk,"main"), connect_closures=True, compact_dispatch=compact)\n  assert r.source, r.reason\n  print("local " + name + ("_compact" if compact else "_base") + " = " + r.source)',
  ].join('\n')) + `
local a,b=loop_base(1,3,1),loop_compact(1,3,1)
for i=1,3 do assert(a[i]() == i and b[i]() == a[i]()) end
local calls=0
local function producer() calls+=1; return false,nil,9,nil end
local function snap(...) local t={n=select('#',...),...}; return t.n,t[1],t[2],t[3],t[4] end
for _,v in {true,false} do
 local n,x,y,z,w=snap(join_base(v,1,producer))
 local n2,x2,y2,z2,w2=snap(join_compact(v,1,producer))
 assert(n==n2 and x==x2 and y==y2 and z==z2 and w==w2)
end
assert(calls==4)
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-synthetic', true)(); }
  finally { state.destroy(); }
});

test('unknown 2142 candidate compiles as Luau, without execution', { skip: !process.env.HERCULES_2142_SAMPLE }, async () => {
  const code = generate([
    'import os',
    'from pathlib import Path',
    'from deobfhercules import deobfuscate',
    'from deobfhercules.readable_preview import readable_preview',
    "r=deobfuscate(Path(os.environ['HERCULES_2142_SAMPLE']).read_text())",
    'code,reason=readable_preview(r.chunk)',
    'assert code, reason',
    'print(code)',
  ].join('\n'));
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { assert.equal(typeof state.loadstring(code, '=unknown-syntax-only', true), 'function'); }
  finally { state.destroy(); }
});

test('lookup lifting preserves metamethod order and captured-register visibility on synthetic input', async () => {
  const source = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n, **kw): return Instruction(S=OPNAMES.index(n), **kw)',
    "plain=Chunk(MaxStack=1, Constants=['fixture', 'one', 'two'], Instructions=[op('GETGLOBAL', A=0, F=0, g=True), op('GETTABLE', A=0, B=0, C=257, a=True), op('GETTABLE', A=0, B=0, C=258, a=True), op('RETURN', A=0, B=2)])",
    "get=Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])",
    "captured=Chunk(Parameters=2, MaxStack=4, Protos=[get], Constants=['fixture', 'one'], Instructions=[op('CLOSURE', A=2, F=0),op('MOVE', B=0),op('MOVE', A=3, B=2),op('MOVE', A=2, B=1),op('CALL', A=2, B=2, C=1),op('GETGLOBAL', A=0, F=0, g=True),op('GETTABLE', A=0, B=0, C=257, a=True),op('RETURN', A=0, B=2)])",
    'for name,chunk in [("plain",plain),("captured",captured)]:\n for compact in [False, True]:\n  r=reconstruct(analyse_proto(chunk,"main"),connect_closures=True,compact_dispatch=compact)\n  assert r.source, r.reason\n  print("local " + name + ("_new" if compact else "_old") + " = " + r.source)',
  ].join('\n')) + `
local log = {}
fixture = setmetatable({}, {__index = function(_, key)
  table.insert(log, key)
  return setmetatable({}, {__index=function(_, key2) table.insert(log,key2); return 19 end})
end})
assert(plain_old() == 19 and table.concat(log, ',') == 'one,two')
table.clear(log)
assert(plain_new() == 19 and table.concat(log, ',') == 'one,two')
local getter
fixture = setmetatable({}, {__index=function(_, key) assert(getter() == fixture); return 41 end})
local function setgetter(f) getter=f end
assert(captured_old('old',setgetter)==41)
assert(captured_new('old',setgetter)==41)
fixture = setmetatable({}, {__index=function() error('sentinel') end})
local ok1,err1=pcall(plain_old); local ok2,err2=pcall(plain_new)
assert(not ok1 and not ok2 and string.find(err1, 'sentinel') and string.find(err2, 'sentinel'))
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(source, '=trusted-lookups', true)(); }
  finally { state.destroy(); }
});

test('literal lifting preserves calls, captured cells, multiple returns and exceptions on synthetic inputs', async () => {
  const script = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n, **kw): return Instruction(S=OPNAMES.index(n), **kw)',
    "plain=Chunk(Parameters=1, MaxStack=3, Constants=[460,320], Instructions=[op('LOADK',A=1,F=0,g=True),op('LOADK',A=2,F=1,g=True),op('CALL',A=0,B=3,C=2),op('RETURN',A=0,B=2)])",
    "get=Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL',A=0,B=0),op('RETURN',A=0,B=2)])",
    "captured=Chunk(Parameters=2, MaxStack=4, Protos=[get], Constants=[7], Instructions=[op('CLOSURE',A=2,F=0),op('MOVE',B=1),op('MOVE',A=3,B=2),op('MOVE',A=2,B=0),op('CALL',A=2,B=2,C=1),op('LOADK',A=1,F=0,g=True),op('CALL',A=0,B=2,C=2),op('RETURN',A=0,B=2)])",
    "multi=Chunk(Parameters=1, MaxStack=3, Constants=[11], Instructions=[op('LOADK',A=1,F=0,g=True),op('CALL',A=0,B=2,C=4),op('RETURN',A=0,B=4)])",
    'for name,chunk in [("plain",plain),("captured",captured),("multi",multi)]:\n for compact in [False, True]:\n  r=reconstruct(analyse_proto(chunk,"main"),connect_closures=True,compact_dispatch=compact)\n  assert r.source, r.reason\n  print("local " + name + ("_new" if compact else "_old") + " = " + r.source)',
  ].join('\n')) + `
local order={}
local function sum(x,y) table.insert(order,x); table.insert(order,y); return x+y end
assert(plain_old(sum)==780 and plain_new(sum)==780)
assert(table.concat(order, ',')=='460,320,460,320')
local getter
local function setup_or_test(value)
  if type(value)=='function' then getter=value; return end
  assert(value==7 and getter()==7); return value*2
end
assert(captured_old(setup_or_test,'initial')==14)
assert(captured_new(setup_or_test,'initial')==14)
local function many(n) return n,nil,false end
local function snapshot(...) local t={n=select('#',...),...}; return t.n,t[1],t[2],t[3] end
local n,a,b,c=snapshot(multi_old(many)); local n2,a2,b2,c2=snapshot(multi_new(many))
assert(n==3 and n2==n and a==a2 and b==b2 and c==c2)
local function fail() error('deliberate') end
local ok1,err1=pcall(plain_old,fail); local ok2,err2=pcall(plain_new,fail)
assert(not ok1 and not ok2 and string.find(err1,'deliberate') and string.find(err2,'deliberate'))
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-literal-lifting', true)(); }
  finally { state.destroy(); }
});

test('Arena candidate names avoid global shadowing and preserve shared captured cells', async () => {
  const code = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.readable_preview import readable_preview',
    'def op(n, **kw): return Instruction(S=OPNAMES.index(n), **kw)',
    "get=Chunk(Upvals=1,MaxStack=1,Instructions=[op('GETUPVAL',A=0,B=0),op('RETURN',A=0,B=2)])",
    "put=Chunk(Upvals=1,Parameters=1,MaxStack=1,Instructions=[op('SETUPVAL',A=0,B=0),op('RETURN',B=1)])",
    "root=Chunk(Parameters=1,MaxStack=4,Protos=[get,put],Constants=['Arena1','candidate_entry'],Instructions=[op('CLOSURE',A=1,F=0),op('MOVE',B=0),op('CLOSURE',A=2,F=1),op('MOVE',B=0),op('GETGLOBAL',A=3,F=0,g=True),op('RETURN',A=1,B=4)])",
    "child=Chunk(MaxStack=1,Constants=['candidate_entry'],Instructions=[op('GETGLOBAL',A=0,F=0,g=True),op('RETURN',A=0,B=2)])",
    'root.Protos.append(child)',
    'code,reason=readable_preview(root)',
    'assert code, reason',
    'print(code)',
  ].join('\n'));
  assert.match(code, /local function __herc_candidate_entry\(/);
  assert.match(code, /Arena_1/);
  assert.match(code, /Arena_4 = Arena1/);
  assert.doesNotMatch(code, /__herc_r\d+/);
  const script = 'Arena1=31; candidate_entry=22\n' + code + `
local outer=__herc_candidate_entry()
local get,put,global=outer(10)
assert(global==31 and get()==10)
put(false); assert(get()==false)
put(44); assert(get()==44)
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-arena-cells', true)(); }
  finally { state.destroy(); }
});

test('named and method calls preserve lookup order and open-result counts in Luau', async () => {
  const code = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n,**kw): return Instruction(S=OPNAMES.index(n),**kw)',
    "c=Chunk(Parameters=2,MaxStack=4,Constants=['Fetch',8],Instructions=[op('SELF',A=1,B=1,C=256,a=True),op('LOADK',A=3,F=1,g=True),op('CALL',A=1,B=3,C=0),op('CALL',A=0,B=0,C=2),op('RETURN',A=0,B=2)])",
    "r=reconstruct(analyse_proto(c,'main'),compact_dispatch=True,register_prefix='Arena')",
    'assert r.source, r.reason',
    'print(r.source)',
  ].join('\n'));
  assert.match(code, /Arena2:Fetch\(8\)/);
  const script = `
local __herc_vm_select, __herc_vm_unpack = select, table.unpack
local events={}
local obj=setmetatable({}, {__index=function(self,key)
  table.insert(events,key)
  return function(receiver,n) assert(receiver==self and n==8); table.insert(events,'call'); return 4,nil,6 end
end})
local f=${code}
local function consume(...) assert(select('#',...)==3); local a,b,c=...; assert(a==4 and b==nil and c==6); return 99 end
assert(f(consume,obj)==99)
assert(table.concat(events,',')=='Fetch,call')
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-method-calls', true)(); }
  finally { state.destroy(); }
});

test('cleanup retains live captures, closed cells and open-result counts in Luau', async () => {
  const code = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n,**kw): return Instruction(S=OPNAMES.index(n),**kw)',
    "getter=Chunk(Upvals=1,MaxStack=1,Instructions=[op('GETUPVAL',A=0,B=0),op('RETURN',A=0,B=2)])",
    "def chunk(close):\n ins=[op('CLOSURE',A=4,F=0),op('MOVE',B=2)]\n if close: ins.append(op('CLOSE',A=2))\n ins += [op('CALL',A=1,B=1,C=0),op('CALL',A=0,B=0,C=2),op('MOVE',A=1,B=4),op('RETURN',A=0,B=3)]\n return Chunk(Parameters=3,MaxStack=6,Protos=[getter],Instructions=ins)",
    "tab=Chunk(MaxStack=3,Constants=['first','second'],Instructions=[op('NEWTABLE',A=0),op('LOADK',A=1,F=0,g=True),op('LOADK',A=2,F=1,g=True),op('SETLIST',A=0,B=2,C=1),op('RETURN',A=0,B=2)])",
    "for label,c in [('live',chunk(False)),('closed',chunk(True)),('tab',tab)]:\n r=reconstruct(analyse_proto(c,'main'),connect_closures=True,compact_dispatch=True)\n assert r.source,r.reason\n print('local '+label+' = '+r.source)",
  ].join('\n'));
  assert.match(code, /\{"first", "second"\}/);
  const script = 'local __herc_vm_select,__herc_vm_unpack=select,table.unpack\n' + code + `
local function producer() return 10,nil,30 end
local function consumer(...) assert(select('#',...)==3); return 7 end
local n, get=live(consumer,producer,99); assert(n==7 and get()==nil)
local n2, get2=closed(consumer,producer,99); assert(n2==7 and get2()==99)
local t=tab(); assert(t[1]=='first' and t[2]=='second')
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-cleanup', true)(); }
  finally { state.destroy(); }
});

test('call copy inlining preserves dependent moves and argument values in Luau', async () => {
  const code = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n,**kw): return Instruction(S=OPNAMES.index(n),**kw)',
    "c=Chunk(Parameters=4,MaxStack=4,Instructions=[op('MOVE',A=2,B=3),op('MOVE',A=1,B=2),op('CALL',A=0,B=3,C=2),op('RETURN',A=0,B=2)])",
    "r=reconstruct(analyse_proto(c,'main'),compact_dispatch=True,register_prefix='Arena')",
    'assert r.source, r.reason',
    'print(r.source)',
  ].join('\n'));
  assert.match(code, /Arena3 = Arena4/);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(`local f=${code}\nlocal function join(a,b) return a..':'..b end\nassert(f(join,0,'old','new')=='new:new')`, '=trusted-dependent-moves', true)(); }
  finally { state.destroy(); }
});

test('zero-capture closures and simple backedges preserve behavior in Luau', async () => {
  const code = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n,**kw): return Instruction(S=OPNAMES.index(n),**kw)',
    "child=Chunk(Parameters=1,MaxStack=1,Instructions=[op('RETURN',A=0,B=2)])",
    "c=Chunk(MaxStack=1,Protos=[child],Instructions=[op('CLOSURE',A=0,F=0),op('RETURN',A=0,B=2)])",
    "loop=Chunk(Parameters=1,MaxStack=1,Instructions=[op('CALL',A=0,B=1,C=1),op('JMP',f=-2)])",
    "for name,chunk in [('make',c),('loop',loop)]:\n r=reconstruct(analyse_proto(chunk,'main'),connect_closures=True,compact_dispatch=True)\n assert r.source,r.reason\n print('local '+name+' = '+r.source)",
  ].join('\n'));
  assert.doesNotMatch(code, /__herc_capture/);
  const script = code + `
assert(make()(42)==42)
local count=0
local ok,err=pcall(loop,function() count+=1; if count==3 then error('stop') end end)
assert(not ok and string.find(err,'stop',1,true) and count==3)
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-closures-loop', true)(); }
  finally { state.destroy(); }
});

test('named open calls retain metamethods and nil results on Luau', async () => {
  const code = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n,**kw): return Instruction(S=OPNAMES.index(n),**kw)',
    "c=Chunk(Parameters=1,MaxStack=4,Constants=['fixture','Fetch',8],Instructions=[op('GETGLOBAL',A=1,F=0,g=True),op('SELF',A=1,B=1,C=257,a=True),op('LOADK',A=3,F=2,g=True),op('CALL',A=1,B=3,C=0),op('CALL',A=0,B=0,C=2),op('RETURN',A=0,B=2)])",
    "for compact in [False,True]:\n r=reconstruct(analyse_proto(c,'main'),compact_dispatch=compact,register_prefix='Arena')\n assert r.source,r.reason\n print('local '+('new' if compact else 'old')+' = '+r.source)",
  ].join('\n'));
  assert.match(code, /fixture:Fetch\(8\)/);
  const script = `local __herc_vm_select,__herc_vm_unpack=select,table.unpack\n${code}\n` + `
local events={}
fixture=setmetatable({}, {__index=function(self,key)
 table.insert(events,key)
 return function(obj,n) assert(obj==self and n==8); table.insert(events,'call'); return 4,nil,6 end
end})
local function consumer(...) assert(select('#',...)==3); local a,b,c=...; assert(a==4 and b==nil and c==6); return 77 end
assert(old(consumer)==77 and new(consumer)==77)
assert(table.concat(events,',')=='Fetch,call,Fetch,call')
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-named-open', true)(); }
  finally { state.destroy(); }
});

test('single-header conditional loops preserve ordered calls in Luau', async () => {
  const code = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n,**kw): return Instruction(S=OPNAMES.index(n),**kw)',
    "c=Chunk(Parameters=2,MaxStack=3,Instructions=[op('MOVE',A=2,B=0),op('CALL',A=2,B=1,C=2),op('TEST',A=2,C=1),op('JMP',f=1),op('RETURN',B=1),op('MOVE',A=2,B=1),op('CALL',A=2,B=1,C=1),op('JMP',f=-8)])",
    "for compact in [False,True]:\n r=reconstruct(analyse_proto(c,'main'),compact_dispatch=compact)\n assert r.source,r.reason\n print('local '+('new' if compact else 'old')+' = '+r.source)",
  ].join('\n'));
  assert.match(code, /while true do/);
  const script = code + `
local log={}; local n=0
local function cond() n+=1; table.insert(log,'cond'); return n<=3 end
local function body() table.insert(log,'body') end
old(cond,body); local expected=table.concat(log,',')
log={}; n=0; new(cond,body)
assert(expected=='cond,body,cond,body,cond,body,cond' and table.concat(log,',')==expected)
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-structured-loop', true)(); }
  finally { state.destroy(); }
});
