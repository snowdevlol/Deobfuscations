'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const marker=path.join(os.tmpdir(),`report-never-run-${process.pid}`);fs.rmSync(marker,{force:true});
const download=require('../src/download');download.downloadFromUrl=async()=>({buffer:Buffer.from(`-- generated using MoonVeil\nos.execute("touch ${marker}")`),name:'input.lua'});
const tools=require('../src/tools');tools.runTool=async(tool,input,output)=>{fs.writeFileSync(output,'return 1\n');return {size:9};};
const {handleMessage}=require('../src/index');
test('actual bounded static detector populates result without executing submitted input',async()=>{
 const sent=[];const channel={send:async payload=>{sent.push(payload);return {attachments:{size:payload.files?.length||0}};}};
 const status={channel,editable:true,edit:async()=>status,delete:async()=>{}};
 await handleMessage({content:'.rbx https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'real-report',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status});
 assert.equal(sent.length,1);assert.match(JSON.stringify(sent[0].components),/Possible MoonVeil/);assert.match(JSON.stringify(sent[0].components),/low confidence/);
 assert.equal(fs.existsSync(marker),false);
});
