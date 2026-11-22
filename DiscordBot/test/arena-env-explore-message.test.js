'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
const {t}=require('../src/i18n');
let received;
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'input.lua'});
tools.runTool=async (engine,_input,output,options)=>{
  received={engine,options};fs.writeFileSync(output,'print(1)\n');
  return {stats:{lines:1,explored:1},recoveredFrom:'luau-logger'};
};
const {handleMessage}=require('../src/index');

test('Discord handler forwards explore mode and labels the synthetic result',async()=>{
  const sends=[];const channel={send:async payload=>{sends.push(payload);return {}}};
  const message={content:'.dump --luau --explore https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'env-explore-message',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})};
  await handleMessage(message);
  assert.equal(received.engine,'dump');assert.equal(received.options.runtime,'luau');assert.equal(received.options.exploreEvents,true);
  assert.equal(sends.length,1);assert.ok(JSON.stringify(sends[0]).includes(t('status_dump_explore','en')));assert.equal(sends[0].files.length,1);
  assert.deepEqual(sends[0].allowedMentions,{parse:[]});
});
