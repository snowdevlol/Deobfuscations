'use strict';
// luau-vmp-deobf integration. MoonVeil analysis is static. Luraph invokes
// upstream's Lune capture; its lexical sandbox is not an OS security boundary.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {runProcess}=require('./process-runner');
const fail=code=>Object.assign(new Error(code),{code});
async function runVmp(mode,inputPath,outputPath,options={}) {
  const root=path.resolve(process.env.TOOLS_ROOT||path.join(__dirname,'../..'));
  const engine=path.join(root,'LuauVMP');
  const deps=process.env.LUAUVMP_DEPS||'/app/luauvmp-deps';
  const lune=process.env.LUNE_EXECUTABLE||'/usr/local/bin/lune';
  if(!['lph','mnv'].includes(mode))throw fail('VMP_FAILED');
  if(process.platform!=='linux'||!fs.existsSync('/usr/bin/prlimit')||!fs.existsSync('/usr/bin/python3.11')||!fs.existsSync(path.join(engine,'luauvmp','cli.py'))||(mode==='lph'&&!fs.existsSync(lune)))throw fail('VMP_UNAVAILABLE');
  if(path.resolve(inputPath)===path.resolve(outputPath)||fs.existsSync(outputPath))throw fail('VMP_FAILED');
  const data=await fs.promises.readFile(inputPath);
  if(!data.length||data.length>Math.min(options.maxInputBytes||4*1024*1024,4*1024*1024)||data.includes(0))throw fail('INPUT_LIMIT');
  const dir=await fs.promises.mkdtemp(path.join(options.tmpDir||os.tmpdir(),'luauvmp-'));
  let created=false;
  try {
    await fs.promises.chmod(dir,0o700);
    const src=path.join(dir,'input.lua');await fs.promises.writeFile(src,data,{mode:0o600});
    const target=path.join(dir,'result');
    const args=mode==='lph' ? ['luraph-full',src,'-o',target,'--runtime',lune,'--no-lua-expert','--timeout','150'] : ['deobf',src,'-o',target];
    const timeoutMs=Math.max(1000,Math.min(options.timeoutMs||180000,180000));
    await (options.runProcess||runProcess)('/usr/bin/prlimit',['--as=3221225472','--fsize=33554432',`--cpu=${Math.ceil(timeoutMs/1000)+1}`,'--nofile=128','--','/usr/bin/python3.11','-m','luauvmp',...args],{
      cwd:dir,cleanupProcessGroup:true,timeoutMs,maxOutputBytes:1024*1024,
      env:{PATH:'/usr/local/bin:/usr/bin:/bin',HOME:dir,TMPDIR:dir,LANG:'C.UTF-8',PYTHONPATH:[engine,deps].join(':'),PYTHONDONTWRITEBYTECODE:'1',PYTHONNOUSERSITE:'1',LUAUVMP_ZSTD_MAX_OUTPUT:'67108864'}
    });
    const result=mode==='lph'?path.join(target,'program.decompiled.luau'):target+'.deobf.lua';
    const stat=await fs.promises.lstat(result).catch(()=>null);const max=Math.min(options.maxOutputBytes||8*1024*1024,8*1024*1024);
    if(!stat?.isFile()||!stat.size)throw fail('VMP_FAILED');if(stat.size>max)throw fail('OUTPUT_LIMIT');
    const bytes=await fs.promises.readFile(result);if(bytes.length>max)throw fail('OUTPUT_LIMIT');
    const file=await fs.promises.open(outputPath,'wx',0o600);created=true;try{await file.writeFile(bytes);}finally{await file.close();}
    // MoonVeil upstream can emit incomplete or speculative code even when it
    // does not mark every unresolved instruction. Never imply equivalence.
    let reviewWarning=mode==='mnv';
    if(mode==='lph') {
      const info=await fs.promises.readFile(path.join(target,'decompiler.json'),'utf8').then(JSON.parse).catch(()=>null);
      reviewWarning=!info || info.fallback_instructions!==0 || info.unresolved_dispatcher_conditionals!==0 || info.compile_checked!==true;
    }
    return {outputPath,size:bytes.length,provider:'local',reviewWarning};
  } catch(e) {
    if(created)await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if(['INPUT_LIMIT','OUTPUT_LIMIT','ETIMEDOUT','VMP_UNAVAILABLE','VMP_FAILED'].includes(e.code))throw e;
    if(['ENOENT','EACCES'].includes(e.code))throw fail('VMP_UNAVAILABLE');
    throw fail('VMP_FAILED');
  } finally {await fs.promises.rm(dir,{recursive:true,force:true}).catch(()=>{});}
}
module.exports={runVmp};
