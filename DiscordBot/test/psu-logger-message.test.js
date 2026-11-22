'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download'),tools=require('../src/tools');
download.downloadFromUrl=async()=>({buffer:Buffer.from('trusted synthetic'),name:'source.luau'});
let seenOptions;
tools.runTool=async(key,_input,output,options)=>{
 seenOptions=options;
 assert.equal(key,'psulog');fs.writeFileSync(output,JSON.stringify({kind:'psu-environment-observation',partial:true}));
 return {logger:'psu',size:53,stats:{diagnostics:{status:'completed'}}};
};
const {handleMessage,userError}=require('../src/index');
test('Discord psulog sends one JSON report and a partial simulated trace warning',async()=>{
 const sends=[];const channel={send:async payload=>{
  sends.push({...payload,contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});return {attachments:{size:1}};
 }};
 await handleMessage({content:'.psulog https://example.org/source.luau',attachments:{values:()=>[]},author:{id:'psulog-msg',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(sends.length,1);assert.equal(sends[0].files.length,1);assert.match(sends[0].files[0].name,/\.json$/);
 assert.equal(JSON.parse(sends[0].contents[0]).partial,true);assert.match(JSON.stringify(sends[0].components),/partial trace from a simulated environment/);
});
test('unavailable sandbox error is fixed and does not echo source',()=>{
 for(const lang of ['en','ar','rs'])assert.doesNotMatch(userError(Object.assign(new Error('secret'),{code:'PSU_LOGGER_UNAVAILABLE'}),lang),/secret/);
});

test('Discord psulog exploration reaches the logger and is labeled synthetic',async()=>{
 const sends=[];const channel={send:async payload=>{sends.push(payload);return {attachments:{size:1}};}};
 await handleMessage({content:'.psulog --explore https://example.org/source.luau',attachments:{values:()=>[]},author:{id:'psulog-explore-msg',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(seenOptions.exploreEvents,true);assert.equal(sends.length,1);assert.match(JSON.stringify(sends[0].components),/synthetic events in separate runs/);
});
