'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createAntiRaid}=require('../src/anti-raid');
function fixture(options={}) {
 let time=0;const sent=[],timed=[];
 const channel={name:'staff-log',isTextBased:()=>true,send:async p=>sent.push(p)};
 const guild={id:'12345',ownerId:'10000',channels:{cache:new Map([['a',channel]])}};
 const anti=createAntiRaid({guildId:'12345',ownerId:'10001',now:()=>time,...options});
 function msg(id='123456',permissions=[]){return {guildId:'12345',guild,author:{id,bot:false},member:{guild,permissions:{has:p=>permissions.includes(p)},moderatable:true,timeout:async n=>timed.push(n)}};}
 return {anti,guild,msg,sent,timed,setTime:n=>time=n};
}
test('alerts only after burst, disables mentions, rate limits and ignores staff',async()=>{
 const f=fixture(); const msg=f.msg();
 for(let i=0;i<11;i++) await f.anti.onMessage(msg); assert.equal(f.sent.length,0);
 await f.anti.onMessage(msg); assert.equal(f.sent.length,1); assert.equal(f.timed.length,0);
 assert.deepEqual(f.sent[0].allowedMentions,{parse:[]}); assert.match(JSON.stringify(f.sent[0]),/repeated message burst/);
 for(let i=0;i<20;i++) await f.anti.onMessage(msg); assert.equal(f.sent.length,1);
 for(let i=0;i<20;i++) await f.anti.onMessage(f.msg('234567',['Administrator'])); assert.equal(f.sent.length,1);
});
test('opt-in timeout only targets moderatable non-staff members',async()=>{
 const f=fixture({autoTimeout:true});for(let i=0;i<12;i++) await f.anti.onMessage(f.msg());
 assert.deepEqual(f.timed,[300000]);assert.match(JSON.stringify(f.sent[0]),/timeout applied/);
 const protectedMember=f.msg('234567');protectedMember.member.permissions=null;
 for(let i=0;i<15;i++) await f.anti.onMessage(protectedMember);assert.equal(f.timed.length,1);
 const missing=f.msg('345678');missing.member.moderatable=false;
 for(let i=0;i<15;i++) await f.anti.onMessage(missing);assert.equal(f.timed.length,1);
});
test('join bursts count distinct users, not bots or other guilds',async()=>{
 const f=fixture();
 for(let i=0;i<7;i++) await f.anti.onJoin({id:String(200000+i),guild:f.guild,user:{bot:false}});
 await f.anti.onJoin({id:'200000',guild:f.guild,user:{bot:false}}); assert.equal(f.sent.length,0);
 await f.anti.onJoin({id:'200007',guild:f.guild,user:{bot:false}});assert.equal(f.sent.length,1);
 assert.match(JSON.stringify(f.sent[0]),/8 distinct accounts/);
});
test('does not alert outside configured guild or to an ambiguous staff-log',async()=>{
 const f=fixture();f.guild.channels.cache.set('b',{name:'staff-log',isTextBased:()=>true,send:async()=>{throw Error('should not send')}});
 const m=f.msg();m.guildId='other';for(let i=0;i<15;i++)await f.anti.onMessage(m);
 m.guildId='12345';for(let i=0;i<15;i++)await f.anti.onMessage(m);assert.equal(f.sent.length,0);
});
test('distributed bursts generate a bounded warning without punishment',async()=>{
 const f=fixture({autoTimeout:true});
 for(let i=0;i<20;i++) await f.anti.onMessage(f.msg(String(400000+i)));
 assert.equal(f.sent.length,1);assert.match(JSON.stringify(f.sent[0]),/20 distinct/);assert.equal(f.timed.length,0);
});
test('messages outside the rolling time window are not treated as one burst',async()=>{
 const f=fixture(); const msg=f.msg();for(let i=0;i<11;i++)await f.anti.onMessage(msg);
 f.setTime(10001);await f.anti.onMessage(msg);assert.equal(f.sent.length,0);
});
