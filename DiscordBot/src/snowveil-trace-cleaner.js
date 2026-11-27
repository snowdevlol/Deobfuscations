'use strict';
// Presentation only: never execute the input or lift the SnowVeil VM.
const path=require('node:path');
const {runProcess}=require('./process-runner');
const {formatLuau,validateLuau}=require('./lua-formatter');
const HEADER='-- Arena Env: Luau VM; Roblox values and proxy returns are simulated. Trace is partial.';
async function cleanSnowveilTrace(source,options={}) {
 const max=options.maxOutputBytes||8*1024*1024;
 if(typeof source!=='string'||!source.startsWith(HEADER)||source.includes('\0')||Buffer.byteLength(source)>max)
   throw Object.assign(new Error('Expected a bounded Arena Env Luau trace.'),{code:'INVALID_SOURCE'});
 const started=Date.now(),budget=Math.min(options.timeoutMs||45000,60000);
 const left=()=>{const n=budget-(Date.now()-started);if(n<=0)throw Object.assign(new Error('Cleaner timed out'),{code:'ETIMEDOUT'});return n;};
 const parsed=await runProcess(process.execPath,['--max-old-space-size=256',path.join(__dirname,'snowveil-trace-clean-worker.js')],
   {input:source,timeoutMs:left(),maxOutputBytes:max});
 const stripped=parsed.stdout;
 const formatted=await formatLuau(stripped,{timeoutMs:left(),maxInputBytes:max,maxOutputBytes:max});
 await validateLuau(formatted,{timeoutMs:left(),maxInputBytes:max,maxOutputBytes:max});
 if(Buffer.byteLength(formatted)>max) throw Object.assign(new Error('Cleaner output invalid'),{code:'FORMAT_FAILED'});
 await runProcess(process.execPath,['--max-old-space-size=256',path.join(__dirname,'snowveil-trace-clean-worker.js'),'--verify-empty'],
   {input:formatted,timeoutMs:left(),maxOutputBytes:65536});
 return formatted;
}
module.exports={HEADER,cleanSnowveilTrace};
