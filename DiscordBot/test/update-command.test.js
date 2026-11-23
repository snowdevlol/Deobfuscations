'use strict';
const test=require('node:test');const assert=require('node:assert/strict');
const updates=require('../src/updates');
let calls=0, status='posted', fail=false;
updates.announceDeployment=async()=>{calls++;if(fail)throw Object.assign(new Error('private secret'),{code:50013});return {status};};
const {handleMessage}=require('../src/index');
const owner='1568317536465068124';
function message(user){const replies=[];return {replies, msg:{content:'.update',guildId:'1562196937506295928',author:{id:user,bot:false},client:{},reply:async payload=>{replies.push(payload);}}};}
test('owner can retry announcement and receives an actionable status; non-owner cannot',async()=>{
 const other=message('999');await handleMessage(other.msg);assert.equal(calls,0);assert.equal(other.replies.length,0);
 const item=message(owner);await handleMessage(item.msg);assert.equal(calls,1);assert.match(JSON.stringify(item.replies),/posted in the updates channel/);
 status='no-unique-channel';const missing=message(owner);await handleMessage(missing.msg);assert.match(JSON.stringify(missing.replies),/UPDATES_CHANNEL_ID/);
 status='already-posted';const already=message(owner);await handleMessage(already.msg);assert.match(JSON.stringify(already.replies),/already present/);
 fail=true;const failed=message(owner);await handleMessage(failed.msg);assert.match(JSON.stringify(failed.replies),/permissions and Railway logs/);assert.doesNotMatch(JSON.stringify(failed.replies),/private secret/);
});
