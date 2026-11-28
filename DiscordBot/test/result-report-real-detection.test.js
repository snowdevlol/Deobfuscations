'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const marker=path.join(os.tmpdir(),`report-never-run-${process.pid}`);fs.rmSync(marker,{force:true});
// Hostile uploads are stored for review; keep that copy in the temp directory
// instead of the repository's runtime data folder.
process.env.QUARANTINE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'quarantine-'));
const download=require('../src/download');download.downloadFromUrl=async()=>({buffer:Buffer.from(`-- generated using MoonVeil\nos.execute("touch ${marker}")`),name:'input.lua'});
const tools=require('../src/tools');tools.runTool=async(tool,input,output)=>{fs.writeFileSync(output,'return 1\n');return {size:9};};
const {handleMessage}=require('../src/index');
test('actual bounded static detector populates result without executing submitted input',async()=>{
 const sent=[];const channel={send:async payload=>{sent.push(payload);return {attachments:{size:payload.files?.length||0}};}};
 const status={channel,editable:true,edit:async()=>status,delete:async()=>{}};
 await handleMessage({content:'.rbx https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'real-report',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status});
 // The submission is reported to the operators as well, because it calls
 // os.execute, so more than one message is expected: the analysis and the alert.
 const all=JSON.stringify(sent.map(p=>p.components));
 assert.match(all,/Possible MoonVeil/);assert.match(all,/low confidence/);
 assert.match(all,/Hostile file detected/);
 const alert=sent.map(p=>JSON.stringify(p.allowedMentions)).find(text=>text.includes('users'));
 assert.ok(alert, 'the alert must carry explicit mentions');
 assert.match(alert,/"parse":\[\]/);
 // Whatever was reported, the submitted input itself was never executed.
 assert.equal(fs.existsSync(marker),false);
});
