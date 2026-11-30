'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'access-test-'));
process.env.ACCESS_STATE_PATH=path.join(dir,'state.json');
const {parseDuration,parseAccessCommand,createAccessStore}=require('../src/access-control');
require('../src/download').downloadFromUrl=async()=>({buffer:Buffer.from('print("ok")'),name:'input.lua'});
const {handleMessage}=require('../src/index');
const store=createAccessStore();
const user='123456789012345678', admin='234567890123456789';
test.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
test('durations and commands are strictly parsed',()=>{
 assert.equal(parseDuration('day'),86400000); assert.equal(parseDuration('2 weeks'),1209600000);
 assert.equal(parseDuration('0h'),null); assert.equal(parseDuration('9999d'),null);
 assert.deepEqual(parseAccessCommand(`.premium <@!${user}> 2 hours`),{action:'premium',target:user,duration:7200000});
 assert.ok(parseAccessCommand('.ban everyone 1d').error);
 assert.ok(parseAccessCommand(`.ban <@${user}>`).error);
 assert.ok(parseAccessCommand('.premium @everyone day').error);
});
test('persistent grants expire independently and bans take precedence',()=>{
 const now=1700000000000;
 store.apply({action:'premium',target:'everyone',duration:1000},now);
 store.apply({action:'premium',target:user,duration:5000},now);
 store.apply({action:'ban',target:user,duration:2000},now);
 assert.deepEqual(createAccessStore().status(user,now+100),{bannedUntil:now+2000,premiumUntil:now+5000});
 assert.deepEqual(store.status(user,now+3000),{bannedUntil:0,premiumUntil:now+5000});
 store.apply({action:'premium',target:user,remove:true},now+100);
 assert.equal(store.status(user,now+100).premiumUntil,now+1000);
 store.apply({action:'unban',target:user},now+100); assert.equal(store.status(user,now+100).bannedUntil,0);
});
async function message(id,content,isAdmin=false){
 const sent=[];
 const msg={content,author:{id,bot:false},guildId:'1562196937506295928',member:{permissions:{has:x=>isAdmin && x==='Administrator'}},attachments:{values:()=>[]},reply:async payload=>{sent.push(payload);return {};}};
 await handleMessage(msg);return JSON.stringify(sent);
}
test('admin commands authorize, persist, enforce and unban without pinging',async()=>{
 let result=await message(user,`.premium everyone day`); assert.match(result,/Only the bot owner/);
 result=await message(admin,`.premium <@${user}> 1h`,true); assert.match(result,/Premium granted/); assert.match(result,/"parse":\[\]/);
 result=await message(admin,`.ban <@${user}> 1h`,true); assert.match(result,/Bot ban granted/);
 // The ban reply is the same case card the abuse guard uses: title, user row,
 // facts, quoted reason/note and an expiry row, with no live mention.
 assert.match(result,/## User Banned/);
 assert.match(result,/\*\*User:\*\*/);
 assert.match(result,/Case/);
 assert.match(result,/Moderator/);
 assert.match(result,/Expires/);
 assert.match(result,/\*\*Reason\*\*/);
 assert.match(result,/\*\*Note\*\*/);
 assert.match(result,/"parse":\[\]/);
 result=await message(user,'.help'); assert.match(result,/temporarily banned/);
 result=await message(admin,`.unban <@${user}>`,true); assert.match(result,/ban removed/);
 result=await message(user,'.help'); assert.doesNotMatch(result,/temporarily banned/);
 result=await message(admin,'.ban <@1568317536465068124> day',true); assert.match(result,/owner cannot be banned/);
});
test('premium bypasses the real processing cooldown and revocation restores it', {timeout:15000}, async()=>{
 const id='345678901234567890';
 await message(admin,`.premium <@${id}> day`,true);
 async function dump(){
   const sent=[];
   const channel={send:async p=>{sent.push(p);return {attachments:{size:p.files?.length||0}};}};
   const m={content:'.dump https://example.org/input.lua',author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async p=>{sent.push(p);return {channel,delete:async()=>{},edit:async p=>{sent.push(p);return {};}};}};
   await handleMessage(m);return JSON.stringify(sent);
 }
 assert.doesNotMatch(await dump(),/cooldown/i);
 assert.doesNotMatch(await dump(),/cooldown/i);
 await message(admin,`.premium <@${id}> off`,true);
 assert.match(await dump(),/wait|cooldown/i);
});
test('monitor controls require admin and persist across store reloads',async()=>{
 assert.match(await message(user,'.unmonitoring'),/Only the bot owner/);
 assert.match(await message(admin,'.unmonitoring',true),/Monitoring disabled/);
 assert.equal(createAccessStore().isMonitorEnabled(),false);
 assert.match(await message(admin,'.monitoring',true),/Monitoring enabled/);
 assert.equal(createAccessStore().isMonitorEnabled(),true);
});
test('write permission failures report actionable diagnostics without claiming success',async()=>{
 const previous=fs.readFileSync(process.env.ACCESS_STATE_PATH,'utf8');
 const mkdir=fs.mkdirSync;
 fs.mkdirSync=()=>{throw Object.assign(new Error('/secret/path'),{code:'EACCES'});};
 try {
  const result=await message(admin,`.premium <@${user}> day`,true);
  assert.match(result,/storage is not writable or readable/i);
  assert.doesNotMatch(result,/Premium granted|\/secret\/path/);
  assert.equal(fs.readFileSync(process.env.ACCESS_STATE_PATH,'utf8'),previous);
 } finally { fs.mkdirSync=mkdir; }
});
test('corrupt access state fails closed rather than accepting commands or erasing bans',async()=>{
 fs.writeFileSync(process.env.ACCESS_STATE_PATH,'{broken');
 const result=await message(user,'.help'); assert.match(result,/Access state is invalid/);
 const change=await message(admin,`.unban <@${user}>`,true); assert.match(change,/Access state is invalid/);
 assert.equal(fs.readFileSync(process.env.ACCESS_STATE_PATH,'utf8'),'{broken');
});
