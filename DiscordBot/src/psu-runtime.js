'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {Worker}=require('node:worker_threads');
const luaparse=require('luaparse');

// Same disposable Luau WASM runtime as .dump, not a filesystem/network OS
// sandbox. Only baseline events are used; no synthetic callbacks are replayed.
async function tracePsuRuntime(source,root,timeoutMs) {
  const {dumpLuau}=require(path.join(root,'Env','luau-dumper.js'));
  const result=await dumpLuau(source,{trace:true,psuTrace:true,timeoutMs});
  const doc=JSON.parse(result.source);
  if(doc?.kind!=='arena-env-trace'||!Array.isArray(doc.trace?.events)||doc.trace.events.length>20001)throw Error('invalid trace');
  return {events:doc.trace.events,status:doc.diagnostics?.status==='runtime_error'?'runtime-error':'completed',complete:doc.trace.complete===true};
}
function annotate(source,dialect,events,root,timeoutMs) {
  return new Promise(resolve=>{
    let worker,done=false,timer;
    const finish=result=>{if(done)return;done=true;clearTimeout(timer);if(worker)void worker.terminate();resolve(result);};
    try {
      worker=new Worker(path.join(root,'ArenaCleaner','src','worker.js'),{workerData:{mode:'psu-runtime',source,dialect,events},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:32,stackSizeMb:4}});
      timer=setTimeout(()=>finish({ok:false}),Math.max(1,Math.min(timeoutMs,8000)));
      worker.once('message',finish);worker.once('error',()=>finish({ok:false}));worker.once('exit',()=>finish({ok:false}));
    } catch {finish({ok:false});}
  });
}
async function enrichPsu(input,output,result,root,remaining,max,options={}) {
  if(process.env.PSU_RUNTIME_TRACE==='0')return {...result,psuRuntime:{status:'disabled'}};
  let deadline;
  try {deadline=remaining();}catch{return {...result,psuRuntime:{status:'unavailable'}};}
  // Optional enrichment must not consume the entire remaining job budget or
  // destroy the already validated output on timeout/unsupported syntax.
  const traceBudget=Math.min(15000,deadline-1500);
  if(traceBudget<250)return {...result,psuRuntime:{status:'unavailable'}};
  try {
    const bytes=await fs.readFile(input);
    if(bytes.length>4*1024*1024||bytes.includes(0))return {...result,psuRuntime:{status:'unavailable'}};
    const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    const trace=await (options.tracePsuRuntime||tracePsuRuntime)(source,root,traceBudget);
    if(!Array.isArray(trace?.events)||trace.events.length>20001)return {...result,psuRuntime:{status:'unavailable'}};
    const validated=await fs.readFile(output,'utf8');
    const candidate=await (options.applyPsuRuntimeEvidence||annotate)(validated,result.syntax,trace.events,root,Math.min(8000,Math.max(1,remaining()-500)));
    const summary=candidate?.summary;
    if(candidate?.ok!==true||typeof candidate.code!=='string'||!summary||
      !['renamed','annotated','observations'].every(k=>Number.isSafeInteger(summary[k])&&summary[k]>=0)||
      Buffer.byteLength(candidate.code)>max) return {...result,psuRuntime:{status:'unavailable'}};
    luaparse.parse(candidate.code,{luaVersion:result.syntax==='lua52'?'5.2':'5.1',scope:true});
    if(candidate.code!==validated) {
      const temporary=output+'.runtime.tmp';
      try {await fs.writeFile(temporary,candidate.code,{encoding:'utf8',mode:0o600,flag:'wx'});await fs.rename(temporary,output);}
      finally {await fs.rm(temporary,{force:true}).catch(()=>{});}
    }
    return {...result,size:Buffer.byteLength(candidate.code),psuRuntime:{status:trace.status==='runtime-error'?'partial':'completed',complete:trace.complete===true,changed:candidate.code!==validated,...summary}};
  } catch(err) {return {...result,psuRuntime:{status:err?.code==='ETIMEDOUT'?'timeout':'unavailable'}};}
}
module.exports={tracePsuRuntime,enrichPsu};
