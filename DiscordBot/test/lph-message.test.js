'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const download=require('../src/download'),tools=require('../src/tools');
const bytes=Buffer.from('partial, not necessarily valid syntax \xff\n','latin1');
download.downloadFromUrl=async()=>({buffer:Buffer.from('return 1'),name:'input.lua'});
let calls=0;
tools.runTool=async(key,input,output)=>{assert.equal(key,'lph');assert.equal(fs.readFileSync(input,'utf8'),'return 1');calls++;fs.writeFileSync(output,bytes);return {size:bytes.length,outputPath:output};};
const {handleMessage}=require('../src/index');
test('direct .lph delivers the original engine bytes without branding, cleaner or extra report',async()=>{
  const sent=[];const channel={send:async payload=>{sent.push({payload,files:(payload.files||[]).map(f=>({name:f.name,data:fs.readFileSync(f.attachment)}))});return {};}};
  const status={id:'lph-status',channel,editable:true,edit:async()=>status,delete:async()=>{}};
  await handleMessage({content:'.lph https://example.org/test.lua',attachments:{values:()=>[]},author:{id:'lph-message-user',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status});
  assert.equal(calls,1);assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.equal(sent[0].files[0].name,'input.deobfuscated.luau');assert.deepEqual(sent[0].files[0].data,bytes);
  assert.doesNotMatch(JSON.stringify(sent[0].payload.components),/Result report|warning|unverified/i);
});
