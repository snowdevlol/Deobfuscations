import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';

test('reconstructs adjacent register field lookup while retaining call, args and writeback',()=>{
 const source='local v12,v13,v14\nv12=math\nv12=v12.random\nv14=#values\nv12=v12(v13,v14)\nv12=values[v12]\nreturn v12';
 const r=clean(source);assert.equal(r.ok,true);
 assert.equal(r.code,'local v12,v13,v14\nv12=math.random\nv14=#values\nv12=v12(v13,v14)\nv12=values[v12]\nreturn v12');
 assert.equal(r.report.removedStatements.length,1);assert.ok(r.report.transformations.some(t=>t.kind==='fold-adjacent-register-field'));
 assert.equal(r.report.confidence,'UNVERIFIED');
});
test('does not move a lookup across a statement, comment, closure capture, or unknown source',()=>{
 const examples=[
  'local v12\nv12=math\nother()\nv12=v12.random\nreturn v12',
  'local v12\nv12=math -- retain this comment\nv12=v12.random\nreturn v12',
  'local v12\nlocal function f() return v12 end\nv12=math\nv12=v12.random\nreturn f',
  'local v12,unresolved_1\nv12=unresolved_1\nv12=v12.random\nreturn v12',
  'v12=math\nv12=v12.random\nreturn v12',
 ];
 for(const source of examples) {const r=clean(source);assert.equal(r.ok,true);assert.equal(r.code,source);assert.equal(r.report.removedStatements.length,0);}
});
test('strict refuses the register rewrite',()=>{
 assert.equal(clean('local v12\nv12=math\nv12=v12.random',{strict:true}).code,'UNVERIFIED_TRANSFORMATION');
});
test('preserves unrelated shadowed bindings and avoids merging assignments in different blocks',()=>{
 const source='local v12\nv12=math\ndo local v12\nv12=other\nprint(v12) end\nv12=v12.random\nreturn v12';
 const r=clean(source);assert.equal(r.ok,true);assert.equal(r.code,source);
});
test('reconstructs an adjacent callable alias without fabricating missing arguments',()=>{
 const source='local v12,v13,v14,v15\nv12=hookmetamethod\nv12=v12(v13,v14,v15)\nreturn v12';
 const r=clean(source);assert.equal(r.ok,true);assert.equal(r.code,'local v12,v13,v14,v15\nv12=hookmetamethod(v13,v14,v15)\nreturn v12');
 assert.ok(r.report.transformations.some(x=>x.kind==='fold-adjacent-register-call'));assert.doesNotMatch(r.code,/__index/);
});
test('keeps callable aliases when the register is captured or read in an argument',()=>{
 for(const source of ['local v12\nlocal function f() return v12 end\nv12=hookmetamethod\nv12=v12(1)\nreturn f','local v12\nv12=hookmetamethod\nv12=v12(v12)\nreturn v12']) {
  const r=clean(source);assert.equal(r.ok,true);assert.equal(r.code,source);
 }
});
