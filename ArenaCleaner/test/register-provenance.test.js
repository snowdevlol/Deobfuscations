import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';

test('register origin report tracks v12 definitions and reads without guessing arguments',()=>{
 const source='local v12,v13,v14\nv12=math\nv12=v12.random\nv14=#values\nv12=v12(v13,v14)\nv12=values[v12]\nreturn v12';
 const r=clean(source);assert.equal(r.ok,true);
 const register=r.report.registerOrigins.registers.find(s=>s.name==='v12');assert.ok(register);
 assert.deepEqual(register.definitions.map(d=>d.expression),[null,'math','v12.random','v12(v13,v14)','values[v12]']);
 assert.equal(register.definitions[0].kind,'uninitialized-local');assert.ok(register.definitions[3].dependencies.some(d=>d.name==='v13'));
 assert.ok(register.reads.length>=4);assert.match(r.report.registerOrigins.scope,/not reaching definitions/);
});
test('multi-assignment is reported as unknown rather than fabricated',()=>{
 const r=clean('local v1,v2\nv1,v2=call()\nreturn v1,v2');assert.equal(r.ok,true);
 for(const name of ['v1','v2']){const symbol=r.report.registerOrigins.registers.find(s=>s.name===name);assert.equal(symbol.definitions[1].kind,'multiple-assignment-unknown');assert.equal(symbol.definitions[1].expression,null);}
});
test('origin reports distinguish shadows and mark captured registers',()=>{
 const r=clean('local v1=1\nlocal function f() return v1 end\ndo local v1=2 print(v1) end\nreturn f');assert.equal(r.ok,true);
 const v=r.report.registerOrigins.registers.filter(s=>s.name==='v1');assert.equal(v.length,2);assert.notEqual(v[0].symbol,v[1].symbol);assert.equal(v[0].captured,true);assert.equal(v[1].captured,false);
});
test('origin records and expression dependencies are bounded',()=>{
 const source=Array.from({length:310},(_,i)=>`local v${i}`).join('\n')+'\nreturn v0';
 const r=clean(source);assert.equal(r.ok,true);assert.equal(r.report.registerOrigins.registers.length,300);assert.equal(r.report.registerOrigins.truncated,true);
 const expr='local v1\nv1='+Array.from({length:40},(_,i)=>`global${i}`).join('+')+'\nreturn v1';
 const q=clean(expr);assert.equal(q.ok,true);
 const definition=q.report.registerOrigins.registers[0].definitions[1];assert.equal(definition.dependencies.length,25);assert.equal(definition.dependenciesTruncated,true);
});
