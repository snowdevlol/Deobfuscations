'use strict';
// Static processing only; prlimit is not a network/filesystem sandbox.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const {cleanXHiderCandidate} = require('./xhider-cleaner');
const {decompileEmbedded} = require('./xhider-unluac');
const fail = code => Object.assign(new Error(code), {code});

async function runXHider(inputPath, outputPath, options={}) {
  const root=path.resolve(process.env.TOOLS_ROOT || path.join(__dirname,'../..'));
  const executable=options.paths?.xhiderExecutable || process.env.XHIDER_EXECUTABLE || path.join(root,'XHider','bin','XHiderDeobfuscator');
  if(path.resolve(inputPath)===path.resolve(outputPath) || fs.existsSync(outputPath)) throw fail('XHIDER_FAILED');
  const data=await fs.promises.readFile(inputPath);
  const maxInput=Math.min(options.maxInputBytes || 4*1024*1024,4*1024*1024);
  const maxOutput=Math.min(options.maxOutputBytes || 8*1024*1024,8*1024*1024);
  if(!data.length || data.length>maxInput || data.includes(0)) throw fail('INPUT_LIMIT');
  let work, created=false;
  try {
    work=await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(),'xhider-'));
    await fs.promises.chmod(work,0o700);
    const src=path.join(work,'input.lua'), candidate=path.join(work,'candidate.lua');
    await fs.promises.writeFile(src,data,{mode:0o600});
    let output=data, mode='unchanged', missing=null, unknown=null, reason='worker_unavailable', cleanerChanges=0;
    if(process.platform==='linux' && fs.existsSync('/usr/bin/prlimit') && fs.existsSync(executable)) {
      const timeoutMs=Math.max(1000,Math.min(options.timeoutMs || 150000,180000));
      try {
        const result=await (options.runProcess || runProcess)('/usr/bin/prlimit',[
          '--as=6442450944','--fsize=33554432',`--cpu=${Math.ceil(timeoutMs/1000)+1}`,'--nofile=128','--',
          path.resolve(executable),src,candidate
        ],{cwd:work,timeoutMs,maxOutputBytes:1024*1024,cleanupProcessGroup:true,
          env:{PATH:'/usr/bin:/bin',HOME:work,TMPDIR:work,LANG:'C.UTF-8',DOTNET_EnableWriteXorExecute:'0',DOTNET_GCHeapHardLimit:'0x20000000'}});
        const stat=await fs.promises.lstat(candidate);
        if(!stat.isFile() || !stat.size || stat.size>maxOutput) throw fail('XHIDER_FAILED');
        const bytes=await fs.promises.readFile(candidate);
        if(bytes.length>maxOutput) throw fail('OUTPUT_LIMIT');
        new TextDecoder('utf-8',{fatal:true}).decode(bytes);
        const m=/^XHIDER_MISSING_OR_UNKNOWN=(\d+)$/m.exec(result.stdout || '');
        const n=/^XHIDER_EMIT_UNKNOWN=(\d+)$/m.exec(result.stdout || '');
        missing=m && Number.isSafeInteger(Number(m[1])) ? Number(m[1]) : null;
        unknown=n && Number.isSafeInteger(Number(n[1])) ? Number(n[1]) : null;
        output=bytes;mode=/^XHIDER_PARTIAL_IMAGE=1$/m.test(result.stdout || '') ? 'partial_image' : 'candidate';reason=null;
        if(mode==='candidate') {
          const cleaned=await cleanXHiderCandidate(bytes.toString('utf8'));
          // The worker owns this exact diagnostic footer. The bot already
          // reports its unresolved count separately; omit the noisy opcode
          // rows from delivered source without touching arbitrary comments.
          const cleanSource=missing===null || !cleaned.valid ? cleaned.source : cleaned.source.replace(
            /(?:^|\n)(?:-- unresolved pc=\d+ opcode=[0-9A-F]{2} operand=[0-9A-F]{6}\r?\n)+(?:-- \d+ additional unresolved instructions omitted due to output limit\r?\n)?$/,'\n');
          const cleanedBytes=Buffer.from(cleanSource,'utf8');
          if(cleanedBytes.length && cleanedBytes.length<=maxOutput) {output=cleanedBytes;cleanerChanges=cleaned.changes;}
        } else {
          const embedded=await decompileEmbedded(bytes.toString('utf8'),work,{java:options.paths?.java,jar:options.paths?.unluacJar}).catch(()=>null);
          if(embedded) {
            const embeddedBytes=Buffer.from(embedded.source,'utf8');
            if(embeddedBytes.length && embeddedBytes.length<=maxOutput) {
              output=embeddedBytes;mode='embedded_candidate';cleanerChanges=embedded.changes;
            }
          }
        }
      } catch(error) {
        // Never deliver a file written by a failed or killed process. The
        // original input is returned as an explicitly labelled fallback.
        const diagnostic = /^XHIDER_REASON=(NO_XHD_CONTAINER|KEY_PROFILE_UNSUPPORTED|METADATA_UNSUPPORTED|RUNTIME_UNSUPPORTED|HANDLERS_UNSUPPORTED|IMAGE_UNSUPPORTED|RECONSTRUCTION_FAILED)$/m.exec(String(error.stderr || ''));
        reason=error.code==='ETIMEDOUT' ? 'timeout' : diagnostic ? diagnostic[1].toLowerCase() : 'worker_failed';
      }
    }
    if(output.length>maxOutput) throw fail('OUTPUT_LIMIT');
    const handle=await fs.promises.open(outputPath,'wx',0o600);created=true;
    try {await handle.writeFile(output);} finally {await handle.close();}
    return {outputPath,size:output.length,provider:'local',inspectionOnly:true,reviewWarning:true,
      xhiderMode:mode,xhiderReason:reason,xhiderMissing:missing,xhiderUnknown:unknown,xhiderCleanerChanges:cleanerChanges};
  } catch(error) {
    if(created) await fs.promises.rm(outputPath,{force:true}).catch(()=>{});
    if(['INPUT_LIMIT','OUTPUT_LIMIT','XHIDER_FAILED'].includes(error.code)) throw error;
    throw fail('XHIDER_FAILED');
  } finally { if(work) await fs.promises.rm(work,{recursive:true,force:true}).catch(()=>{}); }
}
module.exports={runXHider};
