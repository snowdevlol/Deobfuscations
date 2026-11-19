'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
const {t}=require('../src/i18n');
let selected;
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'sample.lua'});
tools.runTool=async (key,input,output)=>{selected=key;fs.writeFileSync(output,'return 1');return {size:8,provider:'local'};};
const {handleMessage}=require('../src/index');
test('Discord .gof dispatches to Goofy and labels the reconstructed result',async()=>{
  const sends=[],channel={send:async payload=>{sends.push(payload);return {}}};
  await handleMessage({content:'.gof https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-message-test',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(selected,'goofy');assert.equal(sends.length,1);assert.equal(sends[0].files.length,1);
  assert.ok(JSON.stringify(sends[0]).includes(t('status_goofy_note','en')));
  assert.deepEqual(sends[0].allowedMentions,{parse:[]});
});
