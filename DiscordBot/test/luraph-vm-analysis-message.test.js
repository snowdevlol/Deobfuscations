'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
require('../src/download').downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'sample.lua'});
require('../src/tools').runTool=async(_key,_input,output)=>{fs.writeFileSync(output,'-- VM analysis, not recovered source\nreturn 1\n');return {outputPath:output,size:44,luraphMode:'vm_analysis',luraphVersion:'14.7',inspectionOnly:true,reviewWarning:true};};
const {handleMessage}=require('../src/index');
test('Discord labels a bounded VM analysis and never claims recovered application source',async()=>{
 const sent=[];const channel={send:async payload=>{sent.push(payload);return {attachments:{size:payload.files?.length||0}};}};
 const status={id:'lph-vm-analysis',channel,edit:async()=>status,delete:async()=>{}};
 await handleMessage({content:'.lph https://example.org/sample.lua',author:{id:'lph-vm-test-user',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status});
 assert.equal(sent.length,1);assert.equal(sent[0].files[0].name,'sample.luraph.vm_analysis.luau');
 assert.match(JSON.stringify(sent[0].components),/Bounded VM analysis only.*not recovered source/i);
});
