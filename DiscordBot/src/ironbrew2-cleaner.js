'use strict';
const path=require('node:path');
const {Worker}=require('node:worker_threads');

// Only lexical local/parameter renames. Return null on timeout or any failed
// structural/binding check; callers keep the worker's original output.
function cleanIronBrewSource(data, toolsRoot, options={}) {
  return new Promise(resolve=>{
    if(!Buffer.isBuffer(data) || !data.length || data.length>1024*1024) return resolve(null);
    let worker,timer,done=false;
    const finish=result=>{if(done)return;done=true;clearTimeout(timer);if(worker)void worker.terminate();resolve(result);};
    try {
      worker=new Worker(path.join(toolsRoot,'IronBrew2','Cleaner','worker.js'),{
        workerData:{source:data.toString('latin1'),renamer:path.join(__dirname,'semantic-renamer.js'),cleanerRoot:path.join(toolsRoot,'ArenaCleaner','src')},
        execArgv:[], resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:32,stackSizeMb:8}
      });
      timer=setTimeout(()=>finish(null),Math.max(1,Math.min(options.timeoutMs||10000,10000)));
      worker.once('message',result=>{
        if(!result?.ok||typeof result.code!=='string'||!Number.isSafeInteger(result.changes)||result.changes<1)return finish(null);
        const out=Buffer.from(result.code,'latin1');
        if(out.length>(options.maxOutputBytes||8*1024*1024))return finish(null);
        finish({data:out,changes:result.changes});
      });
      worker.once('error',()=>finish(null));worker.once('exit',()=>finish(null));
    } catch {finish(null);}
  });
}
module.exports={cleanIronBrewSource};
