'use strict';
// Trusted synthetic ASTs only. Test return arity and traces, not just syntax.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {E,render}=require('../clyde/luaemit');
const {compactTemporaries:compact}=require('../clyde/compact-temporaries');
const mirror=require('../../Tests/Clyde/deob/clyde/compact-temporaries').compactTemporaries;
const L=(n,e)=>({k:'local',names:[n],values:[e]}),R=(...e)=>({k:'return',values:e}),N=E.name,C=(f,...a)=>E.call(N(f),a,true);
const cases=[
 {name:'single-return',ast:[L('t1',C('many')),R(N('t1'))],match:/return \(many\(\)\)/},
 {name:'multi-local',ast:[L('t1',C('many')),{k:'local',names:['a','b'],values:[N('t1')]},R(N('a'),N('b'))],match:/local a, b = \(many\(\)\)/},
 {name:'single-vararg',ast:[L('t1',E.vararg()),R(N('t1'))],match:/return \(\.\.\.\)/},
 {name:'method-lookup-order',ast:[L('t1',C('receiver')),L('t2',E.method(N('t1'),'run',[C('argument')],true)),R(N('t2'))],match:/receiver\(\)/},
 {name:'global-callee',ast:[L('t1',N('target')),L('t2',E.call(N('t1'),[C('mutate')],true)),R(N('t2'))],match:/target\(mutate\(\)\)/},
 {name:'unused-call',ast:[L('t1',C('many')),R(E.bool(false))],match:/^many\(\)\nreturn false$/},
 {name:'conditional',ast:[L('t1',C('many')),{k:'if',clauses:[{cond:E.bin('and',N('t1'),C('argument')),body:[R(E.bool(true))]}],orelse:[R(E.bool(false))]}],match:/if many\(\) and argument\(\)/},
 {name:'index-error',ast:[L('t1',C('bad')),R(E.index(N('t1'),E.str('key')))],match:/bad\(\)/},
];
for(const c of cases){c.original=render(c.ast);c.result=render(compact(c.ast));assert.equal(c.result,render(mirror(c.ast)),c.name);assert.match(c.result,c.match,c.name);}
// A use behind another evaluation, a conditional RHS, a loop condition,
// writes, shadowed declarations, and explicit captures must not be folded.
const blocked=[
 [L('t1',C('many')),R(E.call(N('observe'),[N('t1')],true))],
 [L('t1',C('many')),R(E.bin('and',E.bool(false),N('t1')))],
 [L('t1',C('many')),{k:'while',cond:N('t1'),body:[{k:'break'}]}],
 [L('t1',C('many')),{k:'assign',targets:[N('t1')],values:[E.bool(false)]},R(N('t1'))],
 [L('t1',C('many')),{k:'do',body:[{k:'local',names:['t1'],values:[]}]},R(N('t1'))],
];
for(const ast of blocked) assert.equal(render(compact(ast)),render(ast));
const captured=[L('t1',C('many')),R(N('t1'))];assert.equal(render(compact(captured,new Set(['t1']))),render(captured));
if(!process.env.LUAU_EXECUTABLE){console.log('Compact temporaries: structural checks (Luau skipped)');process.exit(0);}
let script=`local trace={}\nlocal function many() table.insert(trace,'many'); return false,nil,3 end\nlocal function argument() table.insert(trace,'argument'); return 9 end\nlocal function receiver() table.insert(trace,'receiver');return setmetatable({}, {__index=function(_,k) table.insert(trace,'index:'..k); return function(self,x) table.insert(trace,'method:'..x); return false,nil,5 end end}) end\nlocal function bad() table.insert(trace,'bad');return nil end\nlocal function oldTarget(...) table.insert(trace,'old:'..select('#',...));return false,nil,4 end\nlocal target=oldTarget\nlocal function mutate() table.insert(trace,'mutate'); target=function() table.insert(trace,'new');return true end;return 3 end\nlocal function measure(f) target=oldTarget;table.clear(trace);local r=table.pack(pcall(f,'X',nil,'Z'));local x=table.concat(trace,',');local values={tostring(r.n),tostring(r[1])};if r[1] then for i=2,r.n do table.insert(values,tostring(r[i])) end end;return x,table.concat(values,'|') end\n`;
for(const c of cases) script+=`do local function a(...)\n${c.original}\nend\nlocal function b(...)\n${c.result}\nend\nlocal x,y=measure(a);local p,q=measure(b);assert(x==p and y==q,${JSON.stringify(c.name)}..' '..x..'/'..p..' '..y..'/'..q) ${c.name==='global-callee' ? "assert(x=='mutate,old:1' and y=='2|true|false')" : ''} end\n`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-compact-'));try{const f=path.join(dir,'test.luau');fs.writeFileSync(f,script);const r=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Compact temporaries: side effects, order, errors and return arity match');
