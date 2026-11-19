'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'input.lua'});
const tools=require('../src/tools');
tools.runTool=async (_key,_input,out)=>{
  const source='return 7\n'; fs.writeFileSync(out,source);
  return {size:Buffer.byteLength(source),
    goofyReadableCandidate:{outputPath:'/tmp/must-not-be-attached.lua',size:42},
    stringsCandidate:{outputPath:'/tmp/must-not-be-attached.txt',size:42}};
};
const {handleMessage}=require('../src/index');
test('.gof attaches only the main Lua output even if extra candidates are returned',async()=>{
  const sent=[],channel={send:async payload=>{sent.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content:'.gof https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'goofy-readable-msg',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].name,/\.goofy\.deobfuscated\.lua$/);
  assert.match(sent[0].contents,/return 7/);
  assert.doesNotMatch(sent[0].contents,/inspection_only_not_deobfuscated/);
});
