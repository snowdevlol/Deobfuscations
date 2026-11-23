'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
download.downloadFromUrl=async()=>({buffer:Buffer.from('return 1'),name:'sample.lua'});
let run;
tools.runTool=(...args)=>run(...args);
const {handleMessage}=require('../src/index');
async function send(id) {
  const sent=[],edits=[];
  const channel={send:async payload=>{sent.push({...payload,body:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content:'.lob https://example.org/sample.lua',attachments:{values:()=>[]},author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,
    reply:async()=>({channel,edit:async payload=>{edits.push(payload);return {};},delete:async()=>{}})});
  return {sent,edits};
}
test('.lob diagnostic fallback is a V2 partial text report, never decompiled Lua',async()=>{
  run=async (_key,_in,out)=>{const report=out+'.partial.txt';fs.writeFileSync(report,'LUAOBF STATIC ANALYSIS ONLY — NOT DECOMPILED SOURCE\n{}\n');return {partialAnalysis:true,partialKind:'luaobfuscator-analysis',outputPath:report};};
  const {sent}=await send('lob-message-partial');assert.equal(sent.length,1);
  const result=sent[0];assert.match(result.files[0].name,/\.luaobfuscator\.analysis\.txt$/);
  assert.match(result.body,/NOT DECOMPILED SOURCE/);assert.match(JSON.stringify(result.components),/no Lua program was recovered/i);
  assert.ok((Number(result.flags)&32768)!==0);assert.equal(result.content,undefined);assert.equal(result.embeds,undefined);
});
test('.lob assumed serializer lift is visibly identified as experimental',async()=>{
  run=async (_key,_in,out)=>{fs.writeFileSync(out,'-- Unverified static candidate\nreturn 1\n');return {assumedSerializer:true,syntax:'lua51'};};
  const {sent}=await send('lob-message-assumed');assert.equal(sent.length,1);
  assert.match(JSON.stringify(sent[0].components),/bytecode serialization and bootstrap are assumed, not verified/i);
  assert.ok((Number(sent[0].flags)&32768)!==0);assert.equal(sent[0].content,undefined);assert.equal(sent[0].embeds,undefined);
});
