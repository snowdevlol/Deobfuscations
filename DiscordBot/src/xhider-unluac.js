'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {runProcess}=require('./process-runner');
const {cleanXHiderCandidate}=require('./xhider-cleaner');

// Only standard Lua bytecode inside a decoded string constant is eligible.
// The XHider VM instruction image itself is NOT Lua bytecode. A recovered
// chunk is not necessarily the main program and might never execute.
async function decompileEmbedded(report, work, options={}) {
  if(typeof report!=='string' || Buffer.byteLength(report)>8*1024*1024) return null;
  const chunks=new Map();
  for(const match of report.matchAll(/^-- constant\[\d+\] string base64=([A-Za-z0-9+/]*={0,2})$/gm)) {
    if(match[1].length>700000) continue;
    const bytes=Buffer.from(match[1],'base64');
    if(bytes.length<16 || bytes.length>512*1024 || bytes.toString('base64')!==match[1]) continue;
    if(bytes[0]!==0x1b || bytes.toString('ascii',1,4)!=='Lua' || ![0x51,0x52,0x53,0x54].includes(bytes[4]) || bytes[5]!==0) continue;
    chunks.set(match[1],bytes);
    if(chunks.size>1) return null; // don't guess which chunk matters
  }
  if(chunks.size!==1) return null;
  const jar=options.jar || process.env.UNLUAC_JAR || path.join(__dirname,'../vendor/unluac-2025-10-20.jar');
  const java=options.java || process.env.JAVA_BIN || '/usr/bin/java';
  if(process.platform!=='linux' || !fs.existsSync('/usr/bin/prlimit') || !fs.existsSync(jar) || !fs.existsSync(java)) return null;
  const file=path.join(work,'embedded.luac');
  try {
    await fs.promises.writeFile(file,[...chunks.values()][0],{flag:'wx',mode:0o600});
    const result=await runProcess('/usr/bin/prlimit',[
      '--as=6442450944','--fsize=33554432','--cpu=20','--nofile=128','--',
      java,'-Xms16m','-Xmx256m','-Xss512k','-XX:ActiveProcessorCount=1',
      '-XX:CompressedClassSpaceSize=64m','-XX:ReservedCodeCacheSize=64m','-XX:+UseSerialGC',
      '-jar',path.resolve(jar),file
    ],{cwd:work,timeoutMs:20000,maxOutputBytes:1024*1024,cleanupProcessGroup:true,
      env:{PATH:'/usr/bin:/bin',HOME:work,TMPDIR:work,LANG:'C.UTF-8'}});
    if(!result.stdout || Buffer.byteLength(result.stdout)>1024*1024 || result.stdout.includes('\0')) return null;
    const cleaned=await cleanXHiderCandidate(result.stdout);
    if(!cleaned.valid || !cleaned.source.trim()) return null;
    const instructions=[...report.matchAll(/^-- (\d{5,6}) ([0-9A-F]{2}) ([0-9A-F]{6})$/gm)];
    const count=/^-- Functions: \d+; constants: \d+; instructions: (\d+)$/m.exec(report);
    if(!count || Number(count[1])!==instructions.length || instructions.length>100000) return null;
    const unresolved=instructions.map(m=>`-- unresolved pc=${Number(m[1])} opcode=${m[2]} operand-bytes=${m[3]}`).join('\n');
    // The embedded chunk is not necessarily the whole program. Preserve all
    // enclosing constants (including URLs and exact byte strings) as comments
    // instead of losing them when replacing the static report with source.
    const constants=report.split(/\r?\n/).filter(line=>/^-- constant\[\d+\] /.test(line)).join('\n');
    return {source:'-- This File Deobfuscation With Arena Devs\n-- Unluac: embedded chunk only; the enclosing VM remains unresolved.\n\n'+cleaned.source.trim()+'\n'+(unresolved ? '\n'+unresolved+'\n' : '')+(constants ? '\n-- Enclosing VM constants (unverified; not recovered code):\n'+constants+'\n' : ''),changes:cleaned.changes};
  } catch {return null;}
  finally {await fs.promises.rm(file,{force:true}).catch(()=>{});}
}
module.exports={decompileEmbedded};
