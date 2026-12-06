'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const script = `const {dumpEnvironment}=require('./DiscordBot/src/dumper');
(async()=>{try{let r=await dumpEnvironment('print("probe")',{runtime:process.env.TEST_RUNTIME || 'luau',timeoutMs:8000}); console.log(JSON.stringify({ok:true,source:r.source}));}catch(e){console.log(JSON.stringify({ok:false,code:e.code}));}})()`;
function run(env) {
 const r = spawnSync(process.execPath,['-e',script], {cwd:path.resolve(__dirname,'../..'),encoding:'utf8',timeout:15000,env:{...process.env,...env}});
 assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout.trim());
}
test('required OS isolation fails closed if bubblewrap cannot start',()=>{
 const result=run({ARENA_ENV_OS_SANDBOX:'required',SANDBOX_BWRAP:'/bin/false'});
 assert.deepEqual(result,{ok:false,code:'DUMPER_SANDBOX_UNAVAILABLE'});
});
test('required OS isolation refuses the legacy backend',()=>{
 const result=run({ARENA_ENV_OS_SANDBOX:'required',SANDBOX_BWRAP:'/bin/false',TEST_RUNTIME:'legacy'});
 assert.deepEqual(result,{ok:false,code:'DUMPER_SANDBOX_UNAVAILABLE'});
});
