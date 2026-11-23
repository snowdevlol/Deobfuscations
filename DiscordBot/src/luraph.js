'use strict';

// This worker statically parses the input. It never evaluates input Lua. The
// process limits below reduce resource exhaustion, but are not an OS sandbox.
const fs = require('node:fs');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const NOTICE = 'Static constant-pool dump, not recovered source; completeness is not established.';
const FORMATS = new Set(['v1','v2','v3','v4','v5.1'].map(v=>`Luraph ${v} constant pool`));
const fail = (code,message) => Object.assign(new Error(message),{code});

async function runLuraph(inputPath, outputPath, options = {}) {
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname,'../..'));
  const cli = options.cliPath || path.join(root,'Luraph','ConstantDumper','cli.js');
  const maxBytes = Math.min(options.maxOutputBytes || 8*1024*1024,8*1024*1024);
  const tmpDir = options.tmpDir || path.dirname(outputPath);
  const timeoutMs = Math.max(1000,Math.min(options.timeoutMs || 30000,30000));
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(cli))
    throw fail('LURAPH_UNAVAILABLE','Static Luraph worker or resource limiter unavailable');
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw fail('LURAPH_FAILED','Input and output must differ');
  // Refuse stale artifacts. open('wx') below enforces this atomically as well.
  if (fs.existsSync(outputPath)) throw fail('LURAPH_FAILED','Output already exists');
  const env={PATH:process.env.PATH || '/usr/bin:/bin',HOME:tmpDir,TMPDIR:tmpDir,LANG:'C.UTF-8'};
  let handle;
  let created=false;
  try {
    const result = await (options.runProcess || runProcess)('/usr/bin/prlimit',[
      `--fsize=${maxBytes}`,`--cpu=${Math.ceil(timeoutMs/1000)+1}`,'--',process.execPath,
      '--max-old-space-size=192',cli,path.resolve(inputPath),
    ],{cwd:tmpDir,env,timeoutMs,maxOutputBytes:maxBytes});
    if (typeof result?.stdout !== 'string' || !result.stdout.length || Buffer.byteLength(result.stdout)>maxBytes)
      throw new Error('Invalid worker output');
    let report;
    try { report=JSON.parse(result.stdout); } catch { throw new Error('Invalid worker output'); }
    if (report?.notice!==NOTICE || !FORMATS.has(report.format) || report.profile!=='observed-wrapper-1' || !Array.isArray(report.prototypes))
      throw new Error('Invalid worker report');
    handle=await fs.promises.open(outputPath,'wx',0o600);created=true;
    await handle.writeFile(result.stdout,'utf8');
    await handle.close();handle=undefined;
    return {outputPath,size:Buffer.byteLength(result.stdout),provider:'local',partialAnalysis:true,
      inspectionOnly:true,partialKind:'luraph-constants'};
  } catch(error) {
    if(handle) await handle.close().catch(()=>{});
    if(created) await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if(['ETIMEDOUT','OUTPUT_LIMIT'].includes(error.code)) throw error;
    if (error.code==='ENOENT' || error.code==='EACCES') throw fail('LURAPH_UNAVAILABLE','Static Luraph worker unavailable');
    if (error.code==='ENGINE_EXIT' && error.exitCode===1 && String(error.stderr || '').trim()==='Unsupported or invalid Luraph wrapper/payload.')
      throw fail('LURAPH_DECODE_UNAVAILABLE','Unsupported or invalid Luraph wrapper');
    throw fail('LURAPH_FAILED','Static Luraph analysis failed');
  }
}
module.exports={runLuraph,NOTICE};
