'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const download=require('../src/download');const tools=require('../src/tools');let downloads=0,jobs=[];
download.downloadFromUrl=async()=>({buffer:Buffer.from(++downloads===1?'print("original")':'print("changed")'),name:'input.luau'});
tools.runTool=async(key,input,output,options)=>{jobs.push({key,source:fs.readFileSync(input,'utf8'),executor:options.executor,trace:options.trace,profile:options.profile});fs.writeFileSync(output,'-- trace\n');return {size:9,stats:{lines:1,diagnostics:{status:'completed'}}};};
const {handleMessage,handleObfuscatorSelection}=require('../src/index');
const guildId='1562196937506295928';
function request(id,content){const edits=[],sent=[];const channel={send:async payload=>{sent.push(payload);return {};}};const status={id:'status-'+id,channel,delete:async()=>{},edit:async p=>{edits.push(p);return status;}};return {edits,sent,status,message:{content,attachments:{values:()=>[]},author:{id,bot:false},guildId,channelId:'c',channel,reply:async()=>status}};}
function button(payload,label){return payload.components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).find(c=>c.type===2&&c.label===label);}
function click(id,status,b){const replies=[];return {replies,isButton:()=>true,customId:b.custom_id,guildId,user:{id},message:status,deferUpdate:async()=>{},reply:async p=>replies.push(p)};}
test('.dump asks before running, binds selection to owner and preserves bytes and options',async()=>{
 downloads=0;jobs=[];const r=request('dump-picker-owner','.dump --trace --profile=empty https://example.org/input.lua');await handleMessage(r.message);
 const b=button(r.edits.at(-1),'Delta');assert.ok(b);assert.match(JSON.stringify(r.edits.at(-1)),/Simulation only/);assert.equal(jobs.length,0);
 const stranger=click('other',r.status,b);await handleObfuscatorSelection(stranger);assert.equal(stranger.replies.length,1);
 const bad=click(r.message.author.id,r.status,{custom_id:b.custom_id.replace(':Delta',':Evil')});await handleObfuscatorSelection(bad);assert.equal(bad.replies.length,1);assert.equal(jobs.length,0);
 await handleObfuscatorSelection(click(r.message.author.id,r.status,b));assert.equal(downloads,1);assert.deepEqual(jobs,[{key:'dump',source:'print("original")',executor:'Delta',trace:true,profile:'empty'}]);
 const replay=click(r.message.author.id,r.status,b);await handleObfuscatorSelection(replay);assert.equal(replay.replies.length,1);assert.equal(jobs.length,1);
});
test('pasted source uses the saved content and default identity is explicitly off',async()=>{
 jobs=[];const r=request('dump-picker-code','.dump ```lua\nprint("code")\n```');await handleMessage(r.message);const b=button(r.edits.at(-1),'Arena Env');assert.ok(b);await handleObfuscatorSelection(click(r.message.author.id,r.status,b));assert.equal(jobs.length,1);assert.equal(jobs[0].source,'print("code")');assert.equal(jobs[0].executor,'off');
});
test('explicit executor continues without another picker',async()=>{
 downloads=0;jobs=[];const r=request('dump-picker-explicit','.dump --executor=Solara https://example.org/input.lua');await handleMessage(r.message);assert.equal(jobs.length,1);assert.equal(jobs[0].executor,'Solara');
});

test('when status edit fails, picker is sent as a new bound message',async()=>{
 downloads=0;jobs=[];const r=request('dump-picker-replacement','.dump --explore https://example.org/input.lua');
 let deleted=false;const replacement={id:'replacement-picker',channel:r.message.channel,edit:async()=>replacement,delete:async()=>{}};
 r.status.edit=async()=>{throw Object.assign(new Error('edit rejected'),{code:50035});};
 r.status.delete=async()=>{deleted=true;};
 r.message.channel.send=async payload=>{r.sent.push(payload);return replacement;};
 await handleMessage(r.message);
 assert.equal(r.sent.length,1);const b=button(r.sent[0],'Delta');assert.ok(b);assert.equal(deleted,true);assert.equal(jobs.length,0);
 const wrong=click(r.message.author.id,r.status,b);await handleObfuscatorSelection(wrong);assert.equal(wrong.replies.length,1);assert.equal(jobs.length,0);
 await handleObfuscatorSelection(click(r.message.author.id,replacement,b));assert.equal(jobs.length,1);assert.equal(jobs[0].source,'print("original")');assert.equal(jobs[0].executor,'Delta');
});
test('a non-editable processing message uses a fresh picker',async()=>{
 downloads=0;jobs=[];const r=request('dump-picker-noneditable','.dump https://example.org/input.lua');r.status.editable=false;
 const replacement={id:'replacement-noneditable',channel:r.message.channel,edit:async()=>replacement,delete:async()=>{}};
 r.message.channel.send=async payload=>{r.sent.push(payload);return replacement;};
 await handleMessage(r.message);const b=button(r.sent[0],'Xeno');assert.ok(b);
 await handleObfuscatorSelection(click(r.message.author.id,replacement,b));assert.equal(jobs.length,1);assert.equal(jobs[0].executor,'Xeno');
});
test('failed delivery clears the pending selection and never starts a job',async()=>{
 downloads=0;jobs=[];const r=request('dump-picker-delivery-fail','.dump https://example.org/input.lua');
 r.status.edit=async()=>{throw Object.assign(new Error('rejected'),{code:50035});};
 r.message.channel.send=async()=>{throw Object.assign(new Error('cannot send'),{code:50013});};
 // The delivery error is surfaced through the bot error handler; no engine may run.
 try { await handleMessage(r.message); } catch {} assert.equal(jobs.length,0);
});
