'use strict';
process.env.DISABLE_ENV_LOGGER='1';
const test=require('node:test'),assert=require('node:assert/strict');
const download=require('../src/download');
let calls=0;download.downloadFromUrl=async()=>{calls++;throw Error('must not download');};
const {handleMessage}=require('../src/index');
test('emergency switch blocks .dump and .snv before downloading',async()=>{
 for(const command of ['.dump','.snv']) {
  const sent=[];
  await handleMessage({content:`${command} https://example.org/input.lua`,author:{id:'123456789012345678',bot:false},guildId:'1562196937506295928',attachments:{values:()=>[]},reply:async p=>{sent.push(p);return {};}});
  assert.match(JSON.stringify(sent),/disabled by the server operator/);
 }
 assert.equal(calls,0);
});
