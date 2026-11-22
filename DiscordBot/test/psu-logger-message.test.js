'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {handleMessage}=require('../src/index');
test('the retired separate PSU logger command does not dispatch',async()=>{
 let sent=false;
 const channel={send:async()=>{sent=true;}};
 await handleMessage({content:'.psulog https://example.org/source.luau',attachments:{values:()=>[]},author:{id:'retired-psulog',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>{sent=true;}});
 assert.equal(sent,false);
});
