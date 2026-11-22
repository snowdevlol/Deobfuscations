'use strict';
const path = require('node:path');
const {Worker} = require('node:worker_threads');
// Process only decoded Lua as inert data in a time/heap-limited worker. This
// is not a sandbox. An unavailable/unsupported cleaner leaves PSU unchanged.
function cleanPsuSource(source, toolsRoot, timeoutMs) {
  return new Promise(resolve=>{
    let worker,timer,done=false;
    function finish(result) {if(done)return;done=true;clearTimeout(timer);if(worker) void worker.terminate();resolve(result);}
    try {
      worker=new Worker(path.join(toolsRoot,'ArenaCleaner','src','worker.js'),{
        workerData:{source,options:{dialect:'lua51'},summaryOnly:true},execArgv:[],
        resourceLimits:{maxOldGenerationSizeMb:256,maxYoungGenerationSizeMb:32,stackSizeMb:4}
      });
      timer=setTimeout(()=>finish({ok:false,code:'TIME_LIMIT'}),Math.max(1,Math.min(timeoutMs,15000)));
      worker.once('message',finish);
      worker.once('error',()=>finish({ok:false,code:'PROCESSING_FAILED'}));
      worker.once('exit',()=>finish({ok:false,code:'PROCESSING_FAILED'}));
    } catch {finish({ok:false,code:'PROCESSING_FAILED'});}
  });
}
module.exports={cleanPsuSource};
