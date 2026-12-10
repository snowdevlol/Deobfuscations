'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {dumpEnvironment}=require('../src/dumper');

test('HttpGetAsync is a simulated remote load, not recovered source', {timeout:30000}, async()=>{
 const result=await dumpEnvironment('local x = game:HttpGetAsync("https://example.org/loader.lua"); loadstring(x)()', {runtime:'luau',timeoutMs:10000});
 assert.match(result.source,/game:HttpGetAsync\("https:\/\/example\.org\/loader\.lua"\)/);
 assert.match(result.source,/remote source not fetched/);
 assert.equal(result.stats.diagnostics.dynamicSourceCaptures,0);
 assert.equal(result.stats.diagnostics.remoteLoadAttempts,1);
 assert.equal(result.stats.diagnostics.truncatedDynamicSources,0);
});

test('real dynamically compiled source is counted separately from synthetic HTTP results', {timeout:30000}, async()=>{
 const result=await dumpEnvironment('loadstring("print(42)")(); loadstring(game:HttpGet("https://example.org/x"))()', {runtime:'luau',timeoutMs:10000});
 assert.match(result.source,/source passed to loadstring; captured/);
 assert.match(result.source,/1 dynamic source capture\(s\); 1 remote load attempt\(s\) not fetched/);
 assert.equal(result.stats.diagnostics.dynamicSourceCaptures,1);
 assert.equal(result.stats.diagnostics.remoteLoadAttempts,1);
});

test('oversized dynamic source is explicitly marked truncated', {timeout:30000}, async()=>{
 const result=await dumpEnvironment('loadstring("--" .. string.rep("x", 33000))()', {runtime:'luau',timeoutMs:10000});
 assert.equal(result.stats.diagnostics.dynamicSourceCaptures,1);
 assert.equal(result.stats.diagnostics.truncatedDynamicSources,1);
 assert.match(result.source,/source passed to loadstring; truncated/);
});

test('automatic client retries prefer actual source over a simulated remote placeholder', {timeout:40000}, async()=>{
 const src=`local who = identifyexecutor()
 local target = string.char(83,111,108,97,114,97)
 if who == target then loadstring('print("real layer")')()
 else loadstring(game:HttpGet("https://example.org/remote"))() end`;
 const result=await dumpEnvironment(src,{runtime:'luau',executor:'auto',timeoutMs:30000});
 assert.match(result.source,/real layer/);
 assert.match(result.source,/surface answers as "Solara"/);
 const a=result.stats.diagnostics.executorAttempts;
 assert.equal(a[0].name,'Delta'); assert.equal(a[0].remote,1); assert.equal(a[0].dynamic,0);
 assert.equal(a[1].name,'Solara'); assert.equal(a[1].dynamic,1);
 assert.equal(result.stats.diagnostics.executor.name,'Solara');
});

test('all remote-only retries preserve the first useful trace and its matching client identity', {timeout:40000}, async()=>{
 const src=`local who = identifyexecutor()
 if who ~= string.char(88,89) then loadstring(game:HttpGet("https://example.org/remote"))() end`;
 const result=await dumpEnvironment(src,{runtime:'luau',executor:'auto',timeoutMs:30000});
 assert.match(result.source,/surface answers as "Delta"/);
 assert.equal(result.stats.diagnostics.executor.name,'Delta');
 assert.ok(result.stats.diagnostics.executorAttempts.length>1);
 assert.equal(result.stats.diagnostics.dynamicSourceCaptures,0);
 assert.equal(result.stats.diagnostics.remoteLoadAttempts,1);
});

test('structured events distinguish dynamic source and remote placeholders', {timeout:30000}, async()=>{
 const result=await dumpEnvironment('loadstring("print(7)")(); loadstring(game:HttpGetAsync("https://example.org/script"))()', {runtime:'luau',trace:true,timeoutMs:10000});
 const trace=JSON.parse(result.source);
 const dynamic=trace.trace.events.find(e=>e.type==='dynamic_capture');
 const remote=trace.trace.events.find(e=>e.type==='remote_load');
 assert.equal(dynamic.name,'loadstring');assert.equal(dynamic.shape,'string:8');
 assert.match(dynamic.note,/complete capture/);
 assert.equal(remote.shape,'remote-placeholder');assert.match(remote.note,/not fetched/);
 assert.equal(trace.coverage.dynamic_capture,1);assert.equal(trace.coverage.remote_load,1);
});
