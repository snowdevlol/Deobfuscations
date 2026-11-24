'use strict';
// Upstream executes input Luau. Run only after filesystem/syscall isolation is
// installed; keep the upstream result byte-for-byte and do not execute it.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {runProcess}=require('./process-runner');
const fail=code=>Object.assign(new Error(code),{code});
// Log only fixed diagnostic labels, never stderr from the untrusted worker.
function unavailable(reason) {
  console.error(`[lph] unavailable: ${reason}`);
  return fail('LPH_UNAVAILABLE');
}
function isolationReason(stderr) {
  const match=String(stderr||'').match(/LPH_SANDBOX_UNAVAILABLE stage=(arguments|pid-namespace|no-new-privileges|resource-limits|landlock|seccomp|working-directory) errno=(\d{1,5})\b/);
  if(match)return `sandbox stage=${match[1]} errno=${match[2]}`;
  if(/unshare:.*(Operation not permitted|Permission denied)/i.test(stderr||''))return 'user/PID namespace denied';
  return 'namespace or sandbox failed before initialization';
}
async function runLph(inputPath,outputPath,options={}) {
  const root=path.resolve(process.env.TOOLS_ROOT||path.join(__dirname,'../..'));
  const engine=path.join(root,'Luraph','V15');
  if(process.platform!=='linux')throw unavailable('Linux required');
  if(!fs.existsSync('/usr/bin/python3.11'))throw unavailable('Python 3.11 missing');
  if(!fs.existsSync('/usr/bin/unshare'))throw unavailable('unshare missing');
  if(!fs.existsSync(path.join(engine,'deob.js')))throw unavailable('upstream engine missing');
  if(path.resolve(inputPath)===path.resolve(outputPath)||fs.existsSync(outputPath))throw fail('LPH_FAILED');
  const input=await fs.promises.readFile(inputPath);
  if(!input.length||input.length>Math.min(options.maxInputBytes||4*1024*1024,4*1024*1024)||input.includes(0))throw fail('INPUT_LIMIT');
  const work=await fs.promises.mkdtemp(path.join(options.tmpDir||os.tmpdir(),'lph-'));
  let written=false;
  try {
    await fs.promises.chmod(work,0o700);
    await fs.promises.mkdir(path.join(work,'tmp'));
    await fs.promises.mkdir(path.join(work,'engine'));
    for(const name of ['deob.js','protocol.json','package.json','core','src','runtime'])
      await fs.promises.cp(path.join(engine,name),path.join(work,'engine',name),{recursive:true,errorOnExist:true,force:false});
    await fs.promises.mkdir(path.join(work,'engine','bin'));
    for(const name of ['luau','luau-ast']) {
      const binary=path.join(options.luauBinDir||process.env.LPH_LUAU_BIN_DIR||path.join(engine,'bin'),name);
      const dest=path.join(work,'engine','bin',name);
      if(!fs.existsSync(binary))throw unavailable(`${name} binary missing`);
      await fs.promises.copyFile(binary,dest);
      await fs.promises.chmod(dest,0o755);
    }
    await fs.promises.writeFile(path.join(work,'input.lua'),input,{mode:0o600,flag:'wx'});
    let result;
    try {
      result=await (options.runProcess||runProcess)('/usr/bin/unshare',['--map-current-user','--pid','--fork','--kill-child',
        '/usr/bin/python3.11',path.join(__dirname,'lph-sandbox.py'),work,process.execPath],{
        cwd:work,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.max(1,Math.min(options.timeoutMs||150000,180000)),maxOutputBytes:1024*1024});
    } catch(error) {
      if(['ETIMEDOUT','OUTPUT_LIMIT'].includes(error.code))throw error;
      if(error.code!=='ENGINE_EXIT')throw unavailable('unable to launch namespace');
      result=error;
    }
    if(!String(result.stderr||'').includes('LPH_SANDBOX_READY\n'))throw unavailable(isolationReason(result.stderr));
    const output=path.join(work,'result.luau');
    const stat=await fs.promises.lstat(output).catch(()=>null);
    const max=Math.min(options.maxOutputBytes||8*1024*1024,16*1024*1024);
    if(!stat?.isFile()||!stat.size)throw fail('LPH_FAILED');
    if(stat.size>max)throw fail('OUTPUT_LIMIT');
    const data=await fs.promises.readFile(output);
    if(data.length>max)throw fail('OUTPUT_LIMIT');
    const handle=await fs.promises.open(outputPath,'wx',0o600);written=true;
    try {await handle.writeFile(data);} finally {await handle.close();}
    return {outputPath,size:data.length,provider:'local'};
  } catch(error) {
    if(written)await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if(['ETIMEDOUT','OUTPUT_LIMIT','INPUT_LIMIT','LPH_FAILED','LPH_UNAVAILABLE'].includes(error.code))throw error;
    throw fail('LPH_FAILED');
  } finally {await fs.promises.rm(work,{recursive:true,force:true}).catch(()=>{});}
}
module.exports={runLph};
