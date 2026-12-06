'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemberWelcome } = require('../src/member-welcome');
const guildId = '111111111111111111', channelId = '222222222222222222', roleId = '333333333333333333';
function fixture() {
  const sent = [], warnings = [], added = [], requests = [];
  const channel = {guildId, send: async payload => sent.push(payload)};
  const guild = {id:guildId, roles:{fetch:async()=>({editable:true})}, members:{fetchMe:async()=>{}, list:async opts=>{requests.push(opts);return new Map();}}};
  const client = {channels:{fetch:async()=>channel}, guilds:{fetch:async()=>guild}};
  const welcome = createMemberWelcome({client,guildId,channelId,roleId,delay:async()=>{},log:{log(){},warn:message=>warnings.push(message)}});
  function member(id, {hasRole=false, fail=false, user={username:'Somebody'}} = {}) {
    return {id,guild,user,roles:{cache:new Map(hasRole ? [[roleId,true]] : []),add:async role=>{if(fail) throw Object.assign(new Error('private info'),{code:50013}); added.push([id,role]);}}};
  }
  return {sent,warnings,added,requests,channel,guild,client,welcome,member};
}
function text(payload) { return JSON.stringify(payload.components); }
test('join grants role and welcomes only target guild with controlled mentions',async()=>{
  const f=fixture();const m=f.member('444444444444444444');await f.welcome.onJoin(m);
  assert.deepEqual(f.added,[[m.id,roleId]]);assert.match(text(f.sent[0]),/Welcome/);assert.deepEqual(f.sent[0].allowedMentions,{parse:[],users:[m.id]});
  await f.welcome.onJoin({...m,guild:{id:'other'}});assert.equal(f.sent.length,1);
});
test('role or channel failure does not prevent the other operation',async()=>{
  const f=fixture();await f.welcome.onJoin(f.member('444444444444444444',{fail:true}));assert.equal(f.sent.length,1);assert.match(f.warnings[0],/50013/);
  f.client.channels.fetch=async()=>{throw new Error('private');};await f.welcome.onJoin(f.member('555555555555555555'));assert.equal(f.added.length,1);assert.ok(f.warnings.some(s=>s.includes('Welcome message failed')));
});
test('leave avoids pings even with malicious names or partial member',async()=>{
  const f=fixture();await f.welcome.onLeave(f.member('444444444444444444',{user:{username:'@everyone\n**test**'}}));
  assert.deepEqual(f.sent[0].allowedMentions,{parse:[],users:[]});assert.match(text(f.sent[0]),/left the server/);
  await f.welcome.onLeave({id:'555555555555555555',guild:f.guild});assert.match(text(f.sent[1]),/A member/);
});
test('scan paginates, includes bots, skips existing roles, and continues after failure',async()=>{
  const f=fixture();const first=new Map();
  for(let i=0;i<1000;i++){const id=String(100000+i);first.set(id,f.member(id,{hasRole:i!==0 && i!==1,fail:i===1,user:{username:'bot',bot:true}}));}
  const next=f.member('200000');f.guild.members.list=async opts=>{f.requests.push(opts);return opts.after==='0'?first:new Map([[next.id,next]]);};
  await f.welcome.reconcile();assert.deepEqual(f.requests,[{limit:1000,after:'0'},{limit:1000,after:'100999'}]);assert.equal(f.added.length,2);assert.equal(f.warnings.length,1);
});
test('unmanageable role stops the scan and reports actionable failure',async()=>{
  const f=fixture();f.guild.roles.fetch=async()=>({editable:false});await f.welcome.reconcile();assert.equal(f.requests.length,0);assert.match(f.warnings[0],/role hierarchy/);
});
test('overlapping scans are suppressed',async()=>{
  const f=fixture();let release;f.guild.members.list=()=>new Promise(resolve=>{release=resolve;});const p=f.welcome.reconcile();
  await new Promise(resolve=>setImmediate(resolve));await f.welcome.reconcile();release(new Map());await p;
});
