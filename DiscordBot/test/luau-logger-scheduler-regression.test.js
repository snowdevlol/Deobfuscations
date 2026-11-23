'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const {dumpEnvironment}=require('../src/dumper');
async function trace(source,extra={}) {const r=await dumpEnvironment(source,{runtime:'luau',trace:true,timeoutMs:12000,...extra});return JSON.parse(r.source);}
test('immediate task.delay passes only callback arguments, including nil slots',async()=>{
 const doc=await trace(`task.delay(2,function(a,b,c) print('args',a,b,c,select('#',a,b,c)) end,'first',nil,false)`);
 assert.ok(doc.trace.events.some(e=>e.type==='invoke' && e.args==='"args", "first", nil, false, 3'));
 assert.equal(doc.diagnostics.taskErrors,0);assert.equal(doc.trace.complete,true);
});
test('task failures, yielded tasks and pending deterministic tasks are reported as incomplete',async()=>{
 for(const [source,options,key] of [
  ['task.spawn(function() error("task failure") end)',{},'taskErrors'],
  ['task.spawn(function() coroutine.yield() end)',{},'taskYielded'],
  ['task.spawn(function() coroutine.yield() end)',{scheduler:'deterministic'},'taskYielded'],
  ['task.delay(5,function() print("unreached") end)',{scheduler:'deterministic'},'pendingTasks'],
 ]) {const doc=await trace(source,options);assert.ok(doc.diagnostics[key],key);assert.equal(doc.trace.complete,false,key);}
});
test('callback cap reports only omitted functions, not later ordinary arguments',async()=>{
 const base=`for i=1,32 do game:GetService('RunService').Heartbeat:Connect(function() end) end\n`;
 const valid=await trace(base+`game:GetService('Players'):FindFirstChild('x')`);assert.equal(valid.diagnostics.callbackLimit,false);assert.equal(valid.trace.complete,true);
 const truncated=await trace(base+`game:GetService('RunService').Heartbeat:Connect(function() end)`);assert.equal(truncated.diagnostics.callbackLimit,true);assert.equal(truncated.trace.complete,false);
});
