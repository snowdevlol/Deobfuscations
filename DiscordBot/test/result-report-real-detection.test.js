'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const marker=path.join(os.tmpdir(),`report-never-run-${process.pid}`);fs.rmSync(marker,{force:true});
// Hostile uploads are stored for review; keep that copy in the temp directory
// instead of the repository's runtime data folder.
process.env.QUARANTINE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'quarantine-'));
const download=require('../src/download');download.downloadFromUrl=async()=>({buffer:Buffer.from(`-- generated using MoonVeil\nos.execute("touch ${marker}")`),name:'input.lua'});
const tools=require('../src/tools');let engineRuns=0;
tools.runTool=async(tool,input,output)=>{engineRuns+=1;fs.writeFileSync(output,'return 1\n');return {size:9};};
const {handleMessage}=require('../src/index');
test('actual bounded static detector populates result without executing submitted input',async()=>{
 const sent=[];const channel={send:async payload=>{sent.push(payload);return {attachments:{size:payload.files?.length||0}};}};
 const status={channel,editable:true,edit:async payload=>{sent.push(payload);return status;},delete:async()=>{}};
 await handleMessage({content:'.rbx https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'real-report',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async payload=>{sent.push(payload);return status;}});
 // A hostile submission is stopped, not analysed: the screenshot the probe was
 // asking for is the output, so producing it would complete the attack.
 // The operators still get the alert, and the submitter is told why.
 const all=JSON.stringify(sent.map(p=>p.components));
 assert.doesNotMatch(all,/Possible MoonVeil/);
 // The refusal names the verdict in the wording the submitter actually receives.
 assert.match(all,/flagged as \*\*hostile\*\*/);
 assert.match(all,/Nothing was analysed and no output was produced/);
 // The stop is what matters: no engine ran, so no probe output exists.
 assert.equal(engineRuns,0,'a hostile file must not reach an engine');
 // Nobody is pinged: the submitter is told, and the operators get their own alert in
 // their own channel (or the owner's DMs) — never a mention in the room the file arrived in.
 for(const payload of sent) assert.deepEqual(payload.allowedMentions,{parse:[]});
 // Whatever was reported, the submitted input itself was never executed.
 assert.equal(fs.existsSync(marker),false);
});
