'use strict';
// Static MoonVeil analysis; input and generated source are not executed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {runProcess}=require('./process-runner');
const fail=code=>Object.assign(new Error(code),{code});
async function runVmp(mode,inputPath,outputPath,options={}) {
  const root=path.resolve(process.env.TOOLS_ROOT||path.join(__dirname,'../..'));
  const engine=path.join(root,'LuauVMP');
  if(mode!=='mnv')throw fail('VMP_FAILED');
  const staticReady=process.platform==='linux'&&fs.existsSync('/usr/bin/prlimit')&&fs.existsSync('/usr/bin/python3.11')&&fs.existsSync(path.join(engine,'luauvmp','cli.py'));
  // MoonVeil is a deobfuscator, not a trace printer: the vendored CLI recovers
  // source, while the static worker can only lift the instructions whose
  // meaning it could prove. So when the operator has enabled the CLI it runs
  // first, and the static worker is the fallback — it never executes input.
  const runtime=require('./moonveil-engine');
  const runtimeAvailability=runtime.availability(options.env||process.env);
  let runtimeFailure=null;
  if(runtimeAvailability.available){
    try{
      const result=await runtime.runMoonVeilRuntime(inputPath,outputPath,options);
      return {...result,engine:'moonveil-runtime'};
    }catch(error){
      // A refused limit or a disabled engine is the caller's answer, not a
      // reason to quietly try something else that runs the input differently.
      if(['INPUT_LIMIT','OUTPUT_LIMIT','ETIMEDOUT','MNV_RUNTIME_DISABLED'].includes(error.code))throw error;
      runtimeFailure=error.code||'MNV_RUNTIME_FAILED';
      if(!staticReady)throw error;
    }
  }
  if(!staticReady){
    const error=fail('VMP_UNAVAILABLE');
    error.detail=runtimeAvailability.reason||runtimeFailure||'not-installed';
    throw error;
  }
  if(path.resolve(inputPath)===path.resolve(outputPath)||fs.existsSync(outputPath))throw fail('VMP_FAILED');
  const data=await fs.promises.readFile(inputPath);
  if(!data.length||data.length>Math.min(options.maxInputBytes||4*1024*1024,4*1024*1024)||data.includes(0))throw fail('INPUT_LIMIT');
  const dir=await fs.promises.mkdtemp(path.join(options.tmpDir||os.tmpdir(),'moonveil-'));
  let created=false;
  try {
    await fs.promises.chmod(dir,0o700);
    const src=path.join(dir,'input.lua');await fs.promises.writeFile(src,data,{mode:0o600});
    const target=path.join(dir,'result');
    const timeoutMs=Math.max(1000,Math.min(options.timeoutMs||180000,180000));
    await (options.runProcess||runProcess)('/usr/bin/prlimit',['--as=3221225472','--fsize=33554432',`--cpu=${Math.ceil(timeoutMs/1000)+1}`,'--nofile=128','--','/usr/bin/python3.11','-m','luauvmp','deobf',src,'-o',target],{
      cwd:dir,cleanupProcessGroup:true,timeoutMs,maxOutputBytes:1024*1024,
      env:{PATH:'/usr/bin:/bin',HOME:dir,TMPDIR:dir,LANG:'C.UTF-8',PYTHONPATH:engine,PYTHONDONTWRITEBYTECODE:'1',PYTHONUNBUFFERED:'1',PYTHONNOUSERSITE:'1'}
    });
    const result=target+'.deobf.lua';
    const stat=await fs.promises.lstat(result).catch(()=>null);const max=Math.min(options.maxOutputBytes||8*1024*1024,8*1024*1024);
    if(!stat?.isFile()||!stat.size)throw fail('VMP_FAILED');if(stat.size>max)throw fail('OUTPUT_LIMIT');
    const bytes=await fs.promises.readFile(result);if(bytes.length>max)throw fail('OUTPUT_LIMIT');
    const file=await fs.promises.open(outputPath,'wx',0o600);created=true;try{await file.writeFile(bytes);}finally{await file.close();}
    const unhandledComments=(bytes.toString('utf8').match(/-- unhandled (?:OP\d+|DECSTR|DECIMPORT) at \d+/g)||[]).length;
    let unmappedInstructions=null, unresolvedDecryptions=null;
    try {
      const reportPath=target+'.diagnostics.json';
      const reportStat=await fs.promises.lstat(reportPath);
      if(reportStat.isFile() && reportStat.size <= 4096) {
        const report=JSON.parse(await fs.promises.readFile(reportPath,'utf8'));
        if(Number.isSafeInteger(report.unmapped) && report.unmapped>=0 && Number.isSafeInteger(report.instructions) && report.instructions>=report.unmapped && Number.isSafeInteger(report.unresolved_decryptions) && report.unresolved_decryptions>=0 && report.unmapped+report.unresolved_decryptions<=report.instructions) {
          unmappedInstructions=report.unmapped;
          unresolvedDecryptions=report.unresolved_decryptions;
        }
      }
    } catch { /* Missing diagnostics must not make the output look verified. */ }
    return {outputPath,size:bytes.length,provider:'local',reviewWarning:true,unhandledComments,unmappedInstructions,unresolvedDecryptions,
      ...(runtimeFailure?{fallbackFrom:'runtime',runtimeFailure}:{})};
  } catch(e) {
    if(created)await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    // Keep the reason the deobfuscator was skipped: the operator needs it to
    // tell "the CLI is broken" apart from "the static worker gave up".
    const annotate=error=>{if(runtimeFailure)error.runtimeFailure=runtimeFailure;return error;};
    if(['INPUT_LIMIT','OUTPUT_LIMIT','ETIMEDOUT','VMP_UNAVAILABLE'].includes(e.code))throw annotate(e);
    if(['ENOENT','EACCES'].includes(e.code))throw annotate(fail('VMP_UNAVAILABLE'));
    console.warn('[mnv] worker failure');throw annotate(fail('VMP_FAILED'));
  } finally {await fs.promises.rm(dir,{recursive:true,force:true}).catch(()=>{});}
}
module.exports={runVmp};
