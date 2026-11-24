'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const download=require('../src/download');
download.downloadFromUrl=async()=>({buffer:Buffer.from('print("trusted hello")\n'),name:'input.lua'});
const {handleMessage}=require('../src/index');
test('trusted synthetic .lph request travels through the actual isolated worker', {skip:!process.env.LPH_LUAU_BIN_DIR},async()=>{
  const sent=[],channel={send:async p=>{sent.push((p.files||[]).map(f=>({name:f.name,data:fs.readFileSync(f.attachment,'utf8')})));return {};}};
  const status={id:'lph-real',channel,editable:true,edit:async()=>status,delete:async()=>{}};
  await handleMessage({content:'.lph https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'lph-real-owner',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status});
  assert.equal(sent.length,1);assert.equal(sent[0].length,1);assert.equal(sent[0][0].name,'input.deobfuscated.luau');assert.match(sent[0][0].data,/trusted hello/);
});
