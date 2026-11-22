import {Worker} from 'node:worker_threads';
export async function decompile(source,options={}) {
  if(typeof source!=='string') return {ok:false,code:'INVALID_INPUT',report:null,diagnostics:{}};
  if(Buffer.byteLength(source)>1024*1024) return {ok:false,code:'INPUT_LIMIT',report:null,diagnostics:{}};
  return new Promise(resolve=>{
    let done=false,worker,timer;
    const finish=result=>{if(done)return;done=true;clearTimeout(timer);if(worker) void worker.terminate();resolve(result);};
    try {
      worker=new Worker(new URL('./worker.js',import.meta.url),{workerData:{source,options},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:512,maxYoungGenerationSizeMb:32,stackSizeMb:4}});
      timer=setTimeout(()=>finish({ok:false,code:'TIME_LIMIT',report:null,diagnostics:{}}),20000);
      worker.once('message',finish);
      worker.once('error',()=>finish({ok:false,code:'PROCESSING_FAILED',report:null,diagnostics:{}}));
      worker.once('exit',()=>finish({ok:false,code:'PROCESSING_FAILED',report:null,diagnostics:{}}));
    } catch {finish({ok:false,code:'PROCESSING_FAILED',report:null,diagnostics:{}});}
  });
}
