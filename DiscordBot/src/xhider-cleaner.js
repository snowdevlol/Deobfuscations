'use strict';
const path=require('node:path');
const {Worker}=require('node:worker_threads');

// Conservative existing AST cleaner in a bounded worker. Failure, oversized
// source, parser incompatibility or timeout leaves the emitter result intact.
function cleanXHiderCandidate(source, timeoutMs=5000) {
  if (typeof source!=='string' || Buffer.byteLength(source)>1024*1024) return Promise.resolve({source,changes:0,valid:false});
  return new Promise(resolve=>{
    let worker,timer,done=false;
    function finish(result) {
      if(done) return;done=true;clearTimeout(timer);
      if(worker) void worker.terminate();
      resolve(result && typeof result.source==='string' && Number.isSafeInteger(result.changes) && result.changes>=0
        ? result : {source,changes:0,valid:false});
    }
    try {
      worker=new Worker(path.join(__dirname,'xhider-cleaner-worker.js'),{
        workerData:{source},resourceLimits:{maxOldGenerationSizeMb:192,maxYoungGenerationSizeMb:32,stackSizeMb:4}});
      timer=setTimeout(()=>finish(null),Math.max(1,Math.min(timeoutMs,5000)));
      worker.once('message',finish);worker.once('error',()=>finish(null));worker.once('exit',()=>finish(null));
    } catch {finish(null);}
  });
}
module.exports={cleanXHiderCandidate};
