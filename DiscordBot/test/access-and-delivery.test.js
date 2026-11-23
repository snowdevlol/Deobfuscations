'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const download=require('../src/download'),tools=require('../src/tools');
download.downloadFromUrl=async()=>({buffer:Buffer.from('return 1'),name:'input.lua'});
let execute=async (key,input,output)=>{fs.writeFileSync(output,'return 1');return {syntax:'lua51'};};
tools.runTool=(...args)=>execute(...args);
const {handleMessage}=require('../src/index');
const G='1562196937506295928',O='1568317536465068124';
function make(user,content='.hec https://example.org/a.lua',guildId=G){
 const sent=[], replies=[];
 const channel={send:async p=>{sent.push(p);return {id:'result',attachments:{size:p.files?.length||0}};}};
 const status={id:'status',channel,editable:true,edit:async p=>{replies.push(p);return status;},delete:async()=>{}};
 return {sent,replies,channel,status,message:{content,author:{id:user,bot:false},guildId,channelId:'channel',attachments:{values:()=>[]},channel,reply:async p=>{replies.push(p);return status;}}};
}
test('all commands including language are ignored in DMs and other guilds',async()=>{
 for(const guild of [null,'other'])for(const cmd of ['.leg ar','.hec https://example.org/a.lua','.set-up','.help']){
  const x=make('blocked-'+String(guild)+cmd,cmd,guild);await handleMessage(x.message);assert.equal(x.sent.length+x.replies.length,0);
 }
});
test('per-person cooldown is two minutes while the configured owner is exempt',async()=>{
 const owner=make(O),user=make('cooldown-user');await handleMessage(owner.message);await handleMessage(owner.message);assert.equal(owner.sent.length,2);
 await handleMessage(user.message);await handleMessage(user.message);assert.equal(user.sent.length,1);assert.match(JSON.stringify(user.replies.at(-1)),/cooldown|wait/i);
});
test('multiple users queue rather than being rejected, while same-user concurrency is blocked',async()=>{
 let release,started;const entered=new Promise(r=>started=r), gate=new Promise(r=>release=r);let calls=0;
 execute=async (key,input,output)=>{calls++;if(calls===1){started();await gate;}fs.writeFileSync(output,'return 1');return {syntax:'lua51'};};
 try {
  const a=make('queue-a'),b=make('queue-b');const first=handleMessage(a.message);await entered;const second=handleMessage(b.message);
  await new Promise(r=>setImmediate(r));assert.match(JSON.stringify(b.replies[0]),/queued/i);
  await handleMessage(a.message);assert.match(JSON.stringify(a.replies.at(-1)),/already have/i);
  release();await Promise.all([first,second]);assert.equal(calls,2);assert.equal(a.sent.length,1);assert.equal(b.sent.length,1);
 } finally {release?.();execute=async (key,input,output)=>{fs.writeFileSync(output,'return 1');return {syntax:'lua51'};};}
});
test('failed status edit sends the real error instead of the generic update error',async()=>{
 execute=async()=>{throw Object.assign(new Error('private'),{code:'NO_OUTPUT'});};
 try{const x=make('edit-error');x.status.edit=async()=>{throw Error('cannot edit');};await handleMessage(x.message);
  assert.equal(x.sent.length,1);assert.match(JSON.stringify(x.sent[0].components),/output|supported/i);assert.doesNotMatch(JSON.stringify(x.sent[0].components),/تعذر تحديث نتيجة المعالجة|private/);
 }finally{execute=async (key,input,output)=>{fs.writeFileSync(output,'return 1');return {syntax:'lua51'};};}
});
test('attachment retry stays V2 and preserves the output and note',async()=>{
 const x=make('file-fallback','.psu https://example.org/a.lua');let attempts=0;
 x.channel.send=async payload=>{attempts++;if(attempts===1)throw Error('components rejected');x.sent.push(payload);return {attachments:{size:payload.files?.length||0}};};
 await handleMessage(x.message);assert.equal(x.sent.length,1);assert.equal(x.sent[0].files.length,1);assert.match(JSON.stringify(x.sent[0].components),/Unverified candidate/i);
});
test('cooldown reports the remaining seconds and permits processing at the two-minute boundary',async()=>{
 const now=Date.now;let clock=now();Date.now=()=>clock;
 try{const x=make('timed-user');await handleMessage(x.message);clock+=119000;await handleMessage(x.message);
  assert.match(JSON.stringify(x.replies.at(-1)),/1 seconds/);assert.equal(x.sent.length,1);
  clock+=1000;await handleMessage(x.message);assert.equal(x.sent.length,2);
 }finally{Date.now=now;}
});
test('cooldown and per-user active guards run before fetching replied messages',async()=>{
 const x=make('reply-cooldown');await handleMessage(x.message);let fetches=0;
 await handleMessage({...x.message,content:'.hec',reference:{channelId:'channel'},fetchReference:async()=>{fetches++;return {};}});
 assert.equal(fetches,0);assert.match(JSON.stringify(x.replies.at(-1)),/cooldown|wait/i);
});
test('validation errors do not fall back to plain content when V2 fails',async()=>{
 const x=make('invalid-reply','.get');let tries=0;
 x.message.reply=async payload=>{tries++;if(tries===1)throw Error('components unavailable');x.replies.push(payload);return {};};
 await assert.rejects(handleMessage(x.message),/components unavailable/);assert.equal(tries,1);assert.equal(x.replies.length,0);
});
