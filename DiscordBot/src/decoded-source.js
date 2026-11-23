'use strict';
const {Worker} = require('node:worker_threads');
const path = require('node:path');
// Optional bounded worker; any failure leaves the already validated candidate.
function cleanDecodedSourceAsync(source,syntax,timeoutMs) {
  return new Promise(resolve=>{
    if (!['lua51','lua52'].includes(syntax) || Buffer.byteLength(source)>1024*1024 || timeoutMs<300) return resolve(null);
    let worker,timer,done=false;
    const finish=value=>{if(done)return;done=true;clearTimeout(timer);if(worker)void worker.terminate();resolve(value);};
    try {
      worker=new Worker(path.join(__dirname,'decoded-source-worker.js'),{workerData:{source,syntax},resourceLimits:{maxOldGenerationSizeMb:128,stackSizeMb:4}});
      timer=setTimeout(()=>finish(null),Math.min(timeoutMs-100,5000));
      worker.once('message',finish);worker.once('error',()=>finish(null));worker.once('exit',()=>finish(null));
    } catch {finish(null);}
  });
}
module.exports={cleanDecodedSourceAsync};
