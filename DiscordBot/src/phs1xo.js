'use strict';

// Statically extracts a literal payload; input Lua is never executed. The
// worker limits are not an OS sandbox or a complete process-memory limit.
const fs=require('node:fs');
const path=require('node:path');
const {runProcess}=require('./process-runner');
const {MAX_PAYLOAD}=require('./phs1xo-decoder');
const fail=(code,message)=>Object.assign(new Error(message),{code});
async function runPhs1xo(inputPath,outputPath,options={}) {
  const cli=options.cliPath||path.join(__dirname,'phs1xo-decoder.js');
  const tmpDir=options.tmpDir||path.dirname(outputPath);
  const timeoutMs=Math.max(1000,Math.min(options.timeoutMs||15000,15000));
  const maxBytes=Math.min(options.maxOutputBytes||8*1024*1024,8*1024*1024);
  if(process.platform!=='linux'||!fs.existsSync('/usr/bin/prlimit')||!fs.existsSync(cli))
    throw fail('PHS1XO_UNAVAILABLE','Static worker unavailable');
  if(path.resolve(inputPath)===path.resolve(outputPath)||fs.existsSync(outputPath))
    throw fail('PHS1XO_FAILED','Output already exists or conflicts with input');
  let handle,created=false;
  try {
    const result=await (options.runProcess||runProcess)('/usr/bin/prlimit',[
      `--fsize=${maxBytes}`,`--cpu=${Math.ceil(timeoutMs/1000)+1}`,'--',process.execPath,
      '--max-old-space-size=192',cli,path.resolve(inputPath),
    ],{cwd:tmpDir,timeoutMs,maxOutputBytes:Math.min(2*maxBytes+4096,256*1024),
      env:{PATH:process.env.PATH||'/usr/bin:/bin',HOME:tmpDir,TMPDIR:tmpDir,LANG:'C.UTF-8'}});
    let report;try {report=JSON.parse(result.stdout);}catch {throw new Error('Invalid worker response');}
    if (report?.kind==='phs1xo-static-payload' && Number.isSafeInteger(report.size) && report.size>maxBytes)
      throw fail('OUTPUT_LIMIT','Extracted payload exceeds the output limit');
    if(report?.kind!=='phs1xo-static-payload'||!Number.isSafeInteger(report.size)||report.size<=0||
       report.size>MAX_PAYLOAD||typeof report.base64!=='string'||
       !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(report.base64)) throw new Error('Invalid worker response');
    const bytes=Buffer.from(report.base64,'base64');
    if(bytes.length!==report.size||bytes.toString('base64')!==report.base64)throw new Error('Invalid payload');
    handle=await fs.promises.open(outputPath,'wx',0o600);created=true;
    await handle.writeFile(bytes);await handle.close();handle=undefined;
    let binary=bytes.includes(0);
    if (!binary) { try {new TextDecoder('utf-8',{fatal:true}).decode(bytes);} catch {binary=true;} }
    return {outputPath,size:bytes.length,provider:'local',partialAnalysis:true,inspectionOnly:true,partialKind:'phs1xo-payload',binary};
  } catch(error) {
    if(handle)await handle.close().catch(()=>{});
    if(created)await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if(['ETIMEDOUT','OUTPUT_LIMIT'].includes(error.code))throw error;
    if(['ENOENT','EACCES'].includes(error.code))throw fail('PHS1XO_UNAVAILABLE','Static worker unavailable');
    if(error.code==='ENGINE_EXIT' && error.exitCode===1 && String(error.stderr||'').trim()==='Unsupported or invalid PHS1XO wrapper.')
      throw fail('PHS1XO_UNSUPPORTED','Unsupported PHS1XO wrapper');
    throw fail('PHS1XO_FAILED','Static extraction failed');
  }
}
module.exports={runPhs1xo};
