'use strict';
// Narrow, static, fail-closed decoding of one reviewed VM implementation. No
// Lua execution, anti-tamper removal, or general opcode inference takes place.
const {createHash}=require('node:crypto');
const {fork}=require('node:child_process');
const VM_SIGNATURE='2d6c37024caa7364920873abc45139e77eefe2cd9d15c6857d829d530bb558ee';
function bytesFromLuaString(value) {
  const result=[];
  for (const ch of value) {
    let cp=ch.codePointAt(0);
    if (cp>=0xF780 && cp<=0xF7FF) cp-=0xF700;
    if (cp>255) throw Error('not a byte string');
    result.push(cp);
  }
  return result;
}
function luaString(bytes) {
  return '"'+bytes.map(n=>n>=32 && n<=126 && n!==34 && n!==92 ? String.fromCharCode(n) : `\\${String(n).padStart(3,'0')}`).join('')+'"';
}
function analyze(source) {
  if (typeof source!=='string' || Buffer.byteLength(source)>4*1024*1024) return null;
  const parser=require('luaparse');
  const ast=parser.parse(source,{ranges:true,luaVersion:'5.1',encodingMode:'x-user-defined'});
  const declarations=ast.body.filter(node=>node.type==='LocalStatement' && node.variables.length===2 &&
    node.variables[0].name==='JJJlS_' && node.variables[1].name==='kkkImnrnhjIj');
  if (declarations.length!==1) return null;
  parser.parse(source,{wait:true,luaVersion:'5.1',encodingMode:'x-user-defined'});
  const tokens=[];
  for (;;) {
    const tok=parser.lex(); tokens.push(tok);
    if (tokens.length>100000) return null;
    if (tok.type===1) break;
  }
  const matches=[];
  for (let i=0;i+7<tokens.length;i++) {
    if (tokens[i].value==='local' && tokens[i+1].value==='JJJlS_' && tokens[i+2].value===',' &&
        tokens[i+3].value==='kkkImnrnhjIj' && tokens[i+4].value==='=' && tokens[i+5].type===2 &&
        tokens[i+6].value===',' && tokens[i+7].type===2) matches.push(i);
  }
  if (matches.length!==1) return null;
  const i=matches[0], tail=tokens.slice(i);
  if (tokens[i].range[0]!==declarations[0].range[0]) return null;
  const normalized=tail.map((t,j)=>[t.type,j===5||j===7 ? '<DATA>' : t.value]);
  if (createHash('sha256').update(JSON.stringify(normalized)).digest('hex')!==VM_SIGNATURE) return null;
  const cipher=bytesFromLuaString(tokens[i+5].value), key=bytesFromLuaString(tokens[i+7].value);
  if (!key.length || key.length>4096 || cipher.length>1024*1024) return null;
  const data=cipher.map((n,j)=>(n+((key[j%key.length]+((j+1)*7)%251)%256))%256);
  let pos=0;
  function byte() { if(pos>=data.length)throw Error('truncated'); return data[pos++]; }
  function word() { const lo=byte();return lo+byte()*256; }
  const header=[byte(),byte(),byte(),byte()];
  if (header.join(',')!=='0,0,1,2' || word()!==4) return null;
  const instructions=[];
  for(let n=0;n<4;n++) instructions.push([byte(),byte(),word(),word()]);
  if (JSON.stringify(instructions)!==JSON.stringify([[19,0,0,0],[4,1,0,1],[24,0,2,1],[32,0,1,0]])) return null;
  if(word()!==2 || byte()!==4) return null;
  let n=word(); if(n>4096)return null; const name=[];for(let j=0;j<n;j++)name.push(byte());
  if(!Buffer.from(name).equals(Buffer.from('print')) || byte()!==4) return null;
  n=word(); if(n>65535)return null;const value=[];for(let j=0;j<n;j++)value.push(byte());
  if(word()!==0 || pos!==data.length) return null;
  return '-- Arena Env: conditional static VM candidate, not observed execution or a tamper bypass.\n' +
    '-- Guard behavior, runtime environment, and equivalence are not verified. Do not execute untrusted output.\n' +
    `print(${luaString(value)})\n`;
}
if (require.main===module) {
  process.once('message', message=>{
    let result=null;
    try { result=analyze(message?.source); } catch {}
    if (process.connected) process.send({source:result},()=>process.exit(0));
    else process.exit(1);
  });
  process.on('disconnect',()=>process.exit(1));
}
function tryTamperVmCandidate(source,timeoutMs=1500) {
  if (typeof source!=='string' || Buffer.byteLength(source)>4*1024*1024) return Promise.resolve(null);
  return new Promise(resolve=>{
    // A disposable process, not a thread: a fatal parser OOM must not kill the bot.
    const child=fork(__filename,[],{execArgv:['--max-old-space-size=96'],env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},stdio:['ignore','ignore','ignore','ipc']});
    let done=false;
    const finish=value=>{if(done)return;done=true;clearTimeout(timer);if(child.connected)child.disconnect();if(child.exitCode===null && child.signalCode===null)child.kill('SIGKILL');resolve(value);};
    const timer=setTimeout(()=>finish(null),Math.max(1,Math.min(timeoutMs,1500)));
    child.once('message',result=>finish(typeof result?.source==='string'?result.source:null));
    child.once('error',()=>finish(null));child.once('exit',()=>finish(null));
    child.send({source},error=>{if(error)finish(null);});
  });
}
module.exports={tryTamperVmCandidate};
