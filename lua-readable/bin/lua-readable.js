#!/usr/bin/env node
import {open, lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {decompile} from '../src/index.js';

const MAX_INPUT=1024*1024;
const passOptions={structure:'structure',dispatcher:'dispatcher',normalize:'normalize',
  unresolved:'unresolved',exprs:'exprs',values:'values',calls:'calls',names:'namesPass'};
const error=(code,diagnostics={})=>({ok:false,code,diagnostics});
function argumentsFor(argv) {
  if(!Array.isArray(argv)) return null;
  let input=null,output=null,report=false;
  const options={};
  for(let i=0;i<argv.length;i++) {
    const arg=argv[i];
    if(typeof arg!=='string') return null;
    if(arg==='-o') {if(output||!argv[i+1]||argv[i+1].startsWith('-')) return null; output=argv[++i];}
    else if(arg==='--report') report=true;
    else if(arg==='--target'||arg==='--names') {
      if(!argv[i+1]||argv[i+1].startsWith('-')) return null;
      options[arg.slice(2)]=argv[++i];
    } else if(arg.startsWith('--no-')) {
      const pass=passOptions[arg.slice(5)];
      if(!pass) return null;
      options[pass]=false;
    } else if(arg.startsWith('-')||input) return null;
    else input=arg;
  }
  if(!input||!output||path.resolve(input)===path.resolve(output)||
     (options.target&&!['lua51','lua52','luau'].includes(options.target))||
     (options.names&&!['off','safe','aggressive'].includes(options.names))) return null;
  return {input,output,report,options};
}
async function readInput(filename) {
  const handle=await open(filename,constants.O_RDONLY|(constants.O_NONBLOCK||0));
  try {
    const stat=await handle.stat();
    if(!stat.isFile()) return error('INPUT_FAILED');
    if(!stat.size || stat.size>MAX_INPUT) return error('INPUT_LIMIT');
    const buffer=Buffer.allocUnsafe(MAX_INPUT+1);
    let offset=0;
    while(offset<buffer.length) {
      const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,null);
      if(!bytesRead) break;
      offset+=bytesRead;
    }
    if(offset>MAX_INPUT) return error('INPUT_LIMIT');
    if(!offset) return error('INPUT_LIMIT');
    let source;
    try {source=new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,offset));}
    catch {return error('INVALID_UTF8');}
    return {ok:true,source,stat};
  } finally {await handle.close();}
}
async function writeOutput(filename,data,inputStat) {
  // A symlink or a hardlink to the input must never clobber the input.
  try {if((await lstat(filename)).isSymbolicLink()) return false;}
  catch(err) {if(err.code!=='ENOENT') return false;}
  const flags=constants.O_WRONLY|constants.O_CREAT|(constants.O_NOFOLLOW||0)|(constants.O_NONBLOCK||0);
  const handle=await open(filename,flags,0o600);
  try {
    const stat=await handle.stat();
    if(!stat.isFile()||(stat.dev===inputStat.dev&&stat.ino===inputStat.ino)) return false;
    await handle.truncate(0);
    await handle.writeFile(data,{encoding:'utf8'});
    return true;
  } finally {await handle.close();}
}
export async function runCli(argv,stderr=process.stderr) {
  const args=argumentsFor(argv);
  if(!args) {stderr.write('INVALID_OPTIONS\n');return 2;}
  let input;
  try {input=await readInput(args.input);}
  catch {stderr.write('INPUT_FAILED\n');return 1;}
  if(!input.ok) {stderr.write(`${input.code}\n`);return 1;}
  const result=await decompile(input.source,args.options);
  if(!result.ok) {
    const line=Number.isSafeInteger(result.diagnostics?.line)?result.diagnostics.line:0;
    const column=Number.isSafeInteger(result.diagnostics?.column)?result.diagnostics.column:0;
    stderr.write(result.code==='PARSE_FAILED'?`PARSE_FAILED ${line} ${column}\n`:`${result.code}\n`);
    return 1;
  }
  try {
    if(!(await writeOutput(args.output,result.code,input.stat))) {stderr.write('OUTPUT_FAILED\n');return 1;}
  } catch {stderr.write('OUTPUT_FAILED\n');return 1;}
  if(args.report) stderr.write(JSON.stringify({ok:true,report:result.report,diagnostics:result.diagnostics})+'\n');
  return 0;
}
if(process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url) {
  runCli(process.argv.slice(2)).then(code=>{process.exitCode=code;}).catch(()=>{process.stderr.write('PROCESSING_FAILED\n');process.exitCode=1;});
}
