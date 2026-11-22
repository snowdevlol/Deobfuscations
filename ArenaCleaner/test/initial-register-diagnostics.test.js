import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';

test('tracks missing initial numeric-loop bounds through a local copy without inventing values',()=>{
 const s='local v2,v4,v5,windowRegister,v7\nv4={}\nwindowRegister=v2\nfor L7_1=v5,windowRegister,v7 do print(L7_1) end';
 const r=clean(s);assert.equal(r.ok,true);const issues=r.report.registerDiagnostics.issues;
 assert.deepEqual(issues.map(x=>x.role),['start','limit','step']);assert.deepEqual(issues.map(x=>x.originName),['v5','v2','v7']);
 assert.ok(r.report.warnings.some(x=>x.includes('numeric for-loop bound is nil')));
 assert.match(r.code,/for L7_1=v5,windowRegister,v7/);
});
test('does not claim nil after a call, unmodeled expression, conditional, or input argument',()=>{
 const sources=['local v1,v2\ncall()\nfor i=v1,1 do end', 'local v1\nv1=global\nfor i=v1,1 do end',
 'local v1\nif x then v1=1 end\nfor i=v1,1 do end','function f(v1) for i=v1,1 do end end'];
 for(const s of sources){const r=clean(s);assert.equal(r.ok,true);assert.deepEqual(r.report.registerDiagnostics.issues,[]);}
});
test('recognizes explicit nil and respects initialized values and implicit step',()=>{
 const r=clean('local v1,v2=nil,3\nfor i=v1,v2 do end');assert.equal(r.ok,true);assert.equal(r.report.registerDiagnostics.issues.length,1);assert.equal(r.report.registerDiagnostics.issues[0].role,'start');
});
