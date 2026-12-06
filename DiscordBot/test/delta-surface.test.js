'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {dumpEnvironment} = require('../src/dumper');
async function trace(source, executor='Delta') {
  return JSON.parse((await dumpEnvironment(source,{executor,trace:true,timeoutMs:15000})).source);
}
test('Delta profile records input, stores internal data only in memory and does not decompile',async()=>{
 const result=await trace(`
writeinternal('setting','alpha')
print('internal',readinternal('setting'),readinternal('missing')==nil, isfile('setting'))
print('hwid',gethwid())
keypress(65); keyrelease(65); keyclick('65'); mouse1click(2,3); mouse2press(); mousemoverel(1,2); mousemoveabs(3,4); mousescroll(-120); setfpscap(60)
print(decompile(nil))
local ok=pcall(mousemoveabs,'bad',1); print('invalid',ok)
local large=pcall(writeinternal,'large',string.rep('x',1024*1024+1)); print('bounded',large,readinternal('large')==nil)
`);
 assert.equal(result.diagnostics.status,'completed');
 const ev=result.trace.events;
 assert.ok(ev.some(e=>e.type==='invoke'&&e.args==='"internal", "alpha", true, false'));
 assert.ok(ev.some(e=>e.type==='invoke'&&e.args==='"hwid", "ARENA-ENV-SIMULATED-HWID"'));
 assert.ok(ev.some(e=>e.type==='invoke'&&e.args==='"invalid", false'));
 assert.ok(ev.some(e=>e.type==='invoke'&&e.args==='"bounded", false, true'));
 assert.ok(ev.some(e=>e.type==='invoke'&&e.args.includes('decompile unavailable')));
 for (const name of ['writeinternal','readinternal','gethwid','keypress','keyrelease','keyclick','mouse1click','mouse2press','mousemoverel','mousemoveabs','mousescroll','setfpscap','decompile'])
   assert.ok(ev.some(e=>e.type==='executor_call'&&e.name===name&&e.note.includes('simulated')),name);
});
test('Delta internal storage resets each run and does not appear for other identities',async()=>{
 const a=await trace(`writeinternal('token','one'); print(readinternal('token'))`);
 const b=await trace(`print(readinternal('token')==nil)`);
 const c=await trace(`print(readinternal==nil, keypress==nil)`, 'Solara');
 assert.ok(a.trace.events.some(e=>e.type==='invoke'&&e.args==='"one"'));
 assert.ok(b.trace.events.some(e=>e.type==='invoke'&&e.args==='true'));
 assert.ok(c.trace.events.some(e=>e.type==='invoke'&&e.args==='true, true'));
});
