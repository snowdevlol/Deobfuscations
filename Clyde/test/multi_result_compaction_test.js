'use strict';
// Synthetic Luau programs only: compare values, nil holes, call traces and errors.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {E,render}=require('../clyde/luaemit');
const {compactTemporaries:compact}=require('../clyde/compact-temporaries');
const mirror=require('../../Tests/Clyde/deob/clyde/compact-temporaries').compactTemporaries;
const n=E.name, decl=names=>({k:'local',names,values:[]});
const call=(name,args=[])=>E.call(n(name),args,true);
const multi=(name='generate')=>({k:'local',names:['t1','t2','t3'],values:[call(name)]});
const assign=(target,value)=>({k:'assign',targets:[n(target)],values:[n(value)]});
const ret=(...names)=>({k:'return',values:names.map(n)});
const copies=[assign('v3','t3'),assign('v2','t2'),assign('v1','t1')];
const programs=[
 {name:'multiple-results',ast:[decl(['v1','v2','v3']),multi(),...copies,ret('v1','v2','v3')]},
 {name:'fewer-results',ast:[decl(['v1','v2','v3']),multi('fewer'),...copies,ret('v1','v2','v3')]},
 {name:'zero-results',ast:[decl(['v1','v2','v3']),multi('none'),...copies,ret('v1','v2','v3')]},
 {name:'errors',ast:[decl(['v1','v2','v3']),multi('failure'),...copies,ret('v1','v2','v3')]},
];
for(const p of programs){p.before=render(p.ast);p.after=render(compact(p.ast));assert.equal(p.after,render(mirror(p.ast)));assert.match(p.after,/v1, v2, v3 = /);assert.doesNotMatch(p.after,/local t1/);}
// Extra uses, duplicate destinations, global or shadowed destinations, and
// any intervening operation must block the simultaneous-assignment rewrite.
const blocked=[
 [decl(['v1','v2','v3']),multi(),...copies,ret('t1')],
 [decl(['v1','v2']),multi(),assign('v1','t3'),assign('v2','t2'),assign('v1','t1')],
 [multi(),...copies],
 [decl(['v1','v2','v3']),multi(),copies[0],{k:'callstat',call:call('observe')},copies[1],copies[2]],
 [decl(['v1','v2','v3']),decl(['v1']),multi(),...copies],
];
for(const ast of blocked) assert.match(render(compact(ast)),/local t1, t2, t3 =/);
const captured=[decl(['v1','v2','v3']),multi(),...copies];assert.match(render(compact(captured,new Set(['t2']))),/local t1, t2, t3 =/);
if(!process.env.LUAU_EXECUTABLE){console.log('Multi-result compaction: structural checks (Luau skipped)');process.exit(0);}
let script=`local trace={}\nlocal function generate() table.insert(trace,'generate');return false,nil,3,'extra' end\nlocal function fewer() table.insert(trace,'fewer');return false end\nlocal function none() table.insert(trace,'none');return end\nlocal function failure() table.insert(trace,'failure');error('fail',0) end\nlocal function measure(f) table.clear(trace);local r=table.pack(pcall(f));local out={tostring(r.n)}; for i=1,r.n do table.insert(out,tostring(r[i])) end; return table.concat(trace,','),table.concat(out,'|') end\n`;
for(const p of programs) script+=`do local function before()\n${p.before}\nend\nlocal function after()\n${p.after}\nend\nlocal a,b=measure(before);local c,d=measure(after);assert(a==c and b==d,${JSON.stringify(p.name)}..':'..a..'/'..c..' '..b..'/'..d) end\n`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-multicopy-'));try{const f=path.join(dir,'test.luau');fs.writeFileSync(f,script);const r=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Multi-result compaction: call traces, errors and nil/false return arity matched');
