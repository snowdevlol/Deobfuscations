'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'input.lua'});
const tools=require('../src/tools');
let lastOptions;
tools.runTool=async (_key,_input,out,options)=>{
  lastOptions=options;
  fs.writeFileSync(out,'return 7\n');
  const candidate=out+'.candidate.lua';
  fs.writeFileSync(candidate,'-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.\nreturn 8\n');
  return {size:9,goofyReadableCandidate:{outputPath:candidate,size:10}};
};
const {handleMessage}=require('../src/index');
async function send(content,id){
  const sent=[],channel={send:async payload=>{sent.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content,attachments:{values:()=>[]},author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  return sent;
}
test('.gof returns one clearly labelled candidate Lua file when available',async()=>{
  const sent=await send('.gof https://example.org/input.lua','goofy-readable-msg');
  assert.equal(lastOptions.skipGoofyDecompiler,false);
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].name,/\.goofy\.readable-candidate\.lua$/);
  assert.match(sent[0].contents,/NOT THE ORIGINAL PROGRAM/);
  assert.match(sent[0].contents,/return 8/);
  assert.match(JSON.stringify(sent[0].components),/not the original/i);
});
test('.gof --raw returns the unmodified reconstruction even if a candidate exists',async()=>{
  const sent=await send('.gof --raw https://example.org/input.lua','goofy-raw-msg');
  assert.equal(lastOptions.skipGoofyDecompiler,true);
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].name,/\.goofy\.deobfuscated\.lua$/);
  assert.match(sent[0].contents,/return 7/);
  assert.doesNotMatch(sent[0].contents,/return 8/);
});
