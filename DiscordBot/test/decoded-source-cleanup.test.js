'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {cleanDecodedSource}=require('../src/decoded-source-cleanup');
const {LuaFactory}=require('wasmoon');
test('removes only local self copies, immediate gotos and unused labels',()=>{
 const source='local v1=5\nv1=v1\ngoto done\n::done::\nreturn v1\n';
 const out=cleanDecodedSource(source,'lua52');assert.equal(out.changes,3);assert.equal(out.syntax,'lua51');
 assert.doesNotMatch(out.source,/goto|::|v1=v1/);assert.match(out.source,/return v1/);
});
test('preserves globals, indexed assignments, comments, live jumps and duplicate label names',()=>{
 const source=`v1=v1
 local v2=1
 v2 = -- preserve
 v2
 local t={}
 t.x=t.x
 if v2 then goto endlabel end
 v2=2
 ::endlabel::
 do ::shared:: print(1) end
 do ::shared:: print(2) end
 return v2`;
 const out=cleanDecodedSource(source,'lua52');assert.match(out.source,/v1=v1/);assert.match(out.source,/v2 = -- preserve/);
 assert.match(out.source,/t.x=t.x/);assert.match(out.source,/goto endlabel/);assert.equal((out.source.match(/::shared::/g)||[]).length,2);
});
test('does not join adjacent calls or change scope after deleting statements',()=>{
 const cases=['local v1=1\nf()\nv1=v1\n(g)()\n',
 'local v1=1\ngoto there\n::there::\n(f)()\nreturn v1\n'];
 for(const source of cases) {const out=cleanDecodedSource(source,'lua52');if(out.changes) require('luaparse').parse(out.source,{luaVersion:'5.2',scope:true});}
 assert.equal(cleanDecodedSource(cases[0],'lua52').source,cases[0]);
});
test('trusted synthetic programs preserve calls, closures and control flow',async()=>{
 const cases=[`local log={}; local v1=1; local function see() return v1 end
 v1=v1; goto done; ::done:: log[#log+1]=see(); return table.concat(log,',')`,
 `local v1=0; ::again:: v1=v1+1; v1=v1; if v1<3 then goto again end; return v1`];
 const engine=await new LuaFactory().createEngine();try{for(const source of cases){const r=cleanDecodedSource(source,'lua52');assert.ok(r.changes);assert.equal(await engine.doString(r.source),await engine.doString(source));}}finally{engine.global.close();}
});

test('inlines an adjacent literal return only for uncaptured local registers',()=>{
 const source='local L0_1\nL0_1 = "writer smoke"\nreturn L0_1\n';
 const out=cleanDecodedSource(source,'lua51');assert.match(out.source,/return "writer smoke"/);assert.doesNotMatch(out.source,/L0_1 =/);
 const captured='local v1\nlocal function read() return v1 end\nexpose(read)\nv1 = "new"\nreturn v1\n';
 assert.equal(cleanDecodedSource(captured,'lua51').source,captured);
 const global='v1 = "new"\nreturn v1\n';assert.equal(cleanDecodedSource(global,'lua51').source,global);
 const comment='local v1\nv1 = -- here\n "x"\nreturn v1';assert.equal(cleanDecodedSource(comment,'lua51').source,comment);
});

test('prunes only uninitialized generated locals with no identifier uses',()=>{
 const source='local v1, v2, user\nv2=3\nreturn v2,user\n';
 const out=cleanDecodedSource(source,'lua51');assert.match(out.source,/local v2, user/);assert.doesNotMatch(out.source,/v1/);
 const shadow='local v1\ndo local v1=1; print(v1) end\nreturn 2';
 assert.equal(cleanDecodedSource(shadow,'lua51').source,shadow);
 const initializer='local v1=sideEffect()\nreturn 3';assert.equal(cleanDecodedSource(initializer,'lua51').source,initializer);
});
