'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {UPDATE_TOPIC,deploymentRevision,announceDeployment}=require('../src/updates');
test('deployment revision is bounded, controlled and optional',()=>{
 assert.equal(deploymentRevision({}),null);assert.equal(deploymentRevision({BOT_RELEASE_ID:'@everyone'}),null);
 assert.equal(deploymentRevision({RENDER_GIT_COMMIT:'A'.repeat(40)}),'a'.repeat(40));assert.equal(deploymentRevision({BOT_RELEASE_ID:'v1.2-rc1'}),'v1.2-rc1');
});
test('announces once per revision by checking bot-authored history',async()=>{
 const messages=[],channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>new Map(messages.map((m,i)=>[i,m]))},send:async payload=>messages.push({author:{id:'bot'},...payload})};
 const client={user:{id:'bot'},guilds:{fetch:async()=>({channels:{fetch:async()=>new Map([['c',channel]])}})}};
 assert.equal((await announceDeployment(client,'guild',{BOT_RELEASE_ID:'v1'})).status,'posted');assert.equal((await announceDeployment(client,'guild',{BOT_RELEASE_ID:'v1'})).status,'already-posted');
 assert.equal((await announceDeployment(client,'guild',{BOT_RELEASE_ID:'v2'})).status,'posted');assert.equal(messages.length,2);assert.deepEqual(messages[0].allowedMentions,{parse:[]});
});
test('unavailable history fails closed and ambiguous channels are not selected',async()=>{
 let sent=0;const channel={topic:UPDATE_TOPIC,isTextBased:()=>true,messages:{fetch:async()=>{throw Error('private');}},send:async()=>sent++};
 const client={user:{id:'bot'},guilds:{fetch:async()=>({channels:{fetch:async()=>new Map([['c',channel]])}})}};
 await assert.rejects(announceDeployment(client,'guild',{BOT_RELEASE_ID:'v1'}));assert.equal(sent,0);
 client.guilds.fetch=async()=>({channels:{fetch:async()=>new Map([['a',channel],['b',channel]])}});
 assert.equal((await announceDeployment(client,'guild',{BOT_RELEASE_ID:'v1'})).status,'no-unique-channel');assert.equal(sent,0);
});
test('transient announcement errors retry and successful sends stop retrying',async()=>{
 const {startDeploymentAnnouncements}=require('../src/updates');let calls=0, errors=0;
 const stop=startDeploymentAnnouncements({},'guild',{retryDelayMs:5,maxAttempts:3,announce:async()=>{if(++calls===1)throw Error('transient');},onError:()=>errors++});
 await new Promise(resolve=>setTimeout(resolve,35));stop();assert.equal(calls,2);assert.equal(errors,1);
});
test('stopping announcement scheduler cancels scheduled retries',async()=>{
 const {startDeploymentAnnouncements}=require('../src/updates');let calls=0;
 const stop=startDeploymentAnnouncements({},'guild',{retryDelayMs:20,announce:async()=>{calls++;throw Error('transient');}});
 await new Promise(resolve=>setImmediate(resolve));stop();await new Promise(resolve=>setTimeout(resolve,35));assert.equal(calls,1);
});
