'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {runGoofyEnv}=require('../src/goofy-env');
const {parseCommand}=require('../src/commands');
const {assertToolAllowed}=require('../src/safe-mode');
const root=path.resolve(__dirname,'../..');
const sampleReport={kind:'psu-environment-observation',partial:true,trace:{kind:'arena-env-trace',trace:{events:[]},stats:{},diagnostics:{status:'runtime_error',error:'test guard'},observationComplete:false}};
async function makeFiles(t) {const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gof14-test-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const input=path.join(dir,'input.luau'),output=path.join(dir,'output.json');await fs.writeFile(input,'print("test")');return {input,output};}
test('Goofy logger uses sandbox and returns only an honest observation, not recovered code',async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/bin/true';
 try {
 const r=await runGoofyEnv(input,output,{runProcess:async(cmd,args,opts)=>{assert.ok(args.includes('--unshare-all'));assert.ok(args.includes('--clearenv'));assert.ok(args.includes('--disable-userns'));assert.ok(args.includes('/app/runner.js'));assert.equal(opts.input.toString(),'print("test")');return {stdout:JSON.stringify(sampleReport)}}},{toolsRoot:root});
 const d=JSON.parse(await fs.readFile(output));assert.equal(d.kind,'goofy-environment-observation');assert.equal(d.partial,true);assert.equal(d.trace.diagnostics.status,'runtime_error');assert.equal(d.trace.observationComplete,false);assert.match(d.disclaimer,/not deobfuscated source/);assert.equal(r.observationStatus,'runtime_error');
 }finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('missing isolation fails closed, same path is refused, safe mode blocks the logger',async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP='/missing/bwrap';
 try {await assert.rejects(runGoofyEnv(input,output,{runProcess:async()=>assert.fail('must not run')},{toolsRoot:root}),{code:'PSU_LOGGER_UNAVAILABLE'});await assert.rejects(fs.stat(output),{code:'ENOENT'});await assert.rejects(runGoofyEnv(input,input),{code:'GOOFY_ENV_FAILED'});assert.throws(()=>assertToolAllowed('goofyenv',{SAFE_MODE:'1'}),{code:'SAFE_MODE'});assert.equal(parseCommand('.gof14 example').tool.key,'goofyenv');}finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
test('real sandbox records a simulated call and reports runtime errors', {skip:!process.env.PSU_LOGGER_TEST_BWRAP,timeout:45000},async t=>{
 const {input,output}=await makeFiles(t);const old=process.env.PSU_LOGGER_BWRAP;process.env.PSU_LOGGER_BWRAP=process.env.PSU_LOGGER_TEST_BWRAP;
 try{await fs.writeFile(input,'game:GetService("Players")\nerror("stopped")');const r=await runGoofyEnv(input,output,{timeoutMs:20000},{toolsRoot:root});const d=JSON.parse(await fs.readFile(output));assert.equal(r.observationStatus,'runtime_error');assert.equal(d.trace.observationComplete,false);assert.ok(d.trace.trace.events.some(e=>e.type==='call'&&e.path==='game:GetService'));}finally{if(old===undefined)delete process.env.PSU_LOGGER_BWRAP;else process.env.PSU_LOGGER_BWRAP=old;}
});
