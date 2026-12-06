'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {runLuraph}=require('../src/luraph');
const {tryArchive147}=require('../src/luraph-archive');
const src='-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n-- LPH'+ 'x'.repeat(1100)+'\nreturn 1';
async function dir(t){const d=await fs.mkdtemp(path.join(os.tmpdir(),'lph-bounded-'));t.after(()=>fs.rm(d,{recursive:true,force:true}));return d;}
test('only a primary timeout triggers a bounded analysis, distinctly labelled',async t=>{
 const d=await dir(t), input=path.join(d,'in');await fs.writeFile(input,src);let calls=[];
 const result=await runLuraph(input,path.join(d,'out'),{timeoutMs:30000,tryArchive147:async(_source,_work,opts)=>{
   calls.push(opts.archiveBoundedLift===true);
   if(!opts.archiveBoundedLift){opts.onArchiveTimeout();return null;}
   assert.ok(opts.archiveTimeoutMs<=20000);return {bytes:Buffer.from('-- VM analysis only\nreturn 1\n'),partial:true,vmAnalysis:true};
 }});
 assert.deepEqual(calls,[false,true]); assert.equal(result.luraphMode,'vm_analysis');
 assert.match(await fs.readFile(result.outputPath,'utf8'),/VM analysis only/);
});
test('normal failure does not trigger a retry and does not claim analysis',async t=>{
 const d=await dir(t),input=path.join(d,'in');await fs.writeFile(input,src);let calls=0;
 const r=await runLuraph(input,path.join(d,'out'),{timeoutMs:30000,tryArchive147:async()=>{calls++;return null;}});
 assert.equal(calls,1);assert.notEqual(r.luraphMode,'vm_analysis');
});
test('bounded result requires valid candidate, passes the fixed flag and carries a warning', {skip:process.platform!=='linux'},async t=>{
 const d=await dir(t);let first=true;
 const fake=async(_command,args)=>{
   if(first){first=false;assert.ok(args.includes('--bounded-lift'));await fs.writeFile(path.join(args[1],'result.luau'),'return 1\n');return {stderr:'LURAPH_ENGINE_READY\nLURAPH_RESULT_KIND=devirt\n'};}
   return {stdout:'OK\n'};
 };
 const r=await tryArchive147(Buffer.from(src),d,{archiveBoundedLift:true,archiveRunProcess:fake});
 assert.equal(r.vmAnalysis,true);assert.equal(r.partial,true);assert.match(r.bytes.toString(),/NOT recovered application source/);
});
test('backend timeouts are reported without exposing engine stderr', {skip:process.platform!=='linux'},async t=>{
 const d=await dir(t);let called=0;
 const r=await tryArchive147(Buffer.from(src),d,{onArchiveTimeout:()=>called++,archiveRunProcess:async()=>{throw Object.assign(new Error('secret'),{code:'ETIMEDOUT'});}});
 assert.equal(r,null);assert.equal(called,1);
});
