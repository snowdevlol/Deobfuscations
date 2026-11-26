'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const download=require('../src/download');
const fixture=fs.readFileSync(path.resolve(__dirname,'../../XHider/tests/fixtures/fibo.lua'));
download.downloadFromUrl=async()=>({buffer:fixture,name:'fibo.lua'});
const {handleMessage}=require('../src/index');
test('xh returns the unchanged input with an explicit warning when engine is unavailable',async()=>{
 const prior=process.env.XHIDER_EXECUTABLE;process.env.XHIDER_EXECUTABLE='/definitely/not/installed/xhider';
 try {
  const sent=[],edits=[];
  const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
  const status={id:'xh-status',channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:'.xh https://example.org/fibo.lua',author:{id:'xh-message-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
  await handleMessage(message);
  assert.equal(sent.length,1,JSON.stringify(edits));
  assert.equal(sent[0].files[0].name,'fibo.xhider.unchanged.txt');
  assert.deepEqual(sent[0].files[0].bytes,fixture);
  assert.match(JSON.stringify(sent[0].payload.components),/unchanged input, not deobfuscated source/i);
 } finally {if(prior===undefined) delete process.env.XHIDER_EXECUTABLE;else process.env.XHIDER_EXECUTABLE=prior;}
});
