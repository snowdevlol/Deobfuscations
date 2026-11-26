'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const download=require('../src/download');
const fixture=fs.readFileSync(path.resolve(__dirname,'../../XHider/tests/fixtures/fibo.lua'));
const direct=Buffer.from(fs.readFileSync(path.resolve(__dirname,'../../XHider/tests/fixtures/direct_basic_1.lua'),'utf8').replace('table and table.unpack or unpack','(table and table.unpack or unpack)')); // Force the partial path without executing the fixture.
const quoted=fs.readFileSync(path.resolve(__dirname,'../../XHider/tests/fixtures/other_variant.lua'));
const nested=fs.readFileSync(path.resolve(__dirname,'../../XHider/tests/fixtures/direct_basic_b1.lua'));
download.downloadFromUrl=async url=>url.includes('direct.lua')?({buffer:direct,name:'direct.lua'}):url.includes('quoted.lua')?({buffer:quoted,name:'quoted.lua'}):url.includes('nested.lua')?({buffer:nested,name:'nested.lua'}):({buffer:fixture,name:'fibo.lua'});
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
test('xh delivers a labelled static partial image through the real worker', {skip:!process.env.XHIDER_TEST_EXECUTABLE}, async()=>{
 const prior=process.env.XHIDER_EXECUTABLE;process.env.XHIDER_EXECUTABLE=process.env.XHIDER_TEST_EXECUTABLE;
 try {
  const sent=[],edits=[];
  const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
  const status={id:'xh-partial-status',channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:'.xh https://example.org/direct.lua',author:{id:'xh-partial-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
  await handleMessage(message);
  assert.equal(sent.length,1,JSON.stringify(edits));
  assert.equal(sent[0].files[0].name,'direct.xhider.partial_image.txt');
  assert.match(sent[0].files[0].bytes.toString(),/NOT recovered source/);
  assert.match(JSON.stringify(sent[0].payload.components),/Partial static VM image analysis only, not recovered source/);
 } finally {if(prior===undefined) delete process.env.XHIDER_EXECUTABLE;else process.env.XHIDER_EXECUTABLE=prior;}
});
test('xh delivers the readable quoted-container candidate with unresolved instructions', {skip:!process.env.XHIDER_TEST_EXECUTABLE}, async()=>{
 const prior=process.env.XHIDER_EXECUTABLE;process.env.XHIDER_EXECUTABLE=process.env.XHIDER_TEST_EXECUTABLE;
 try {
  const sent=[];
  const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
  const status={id:'xh-quoted-status',channel,editable:true,edit:async()=>status,delete:async()=>{}};
  const message={content:'.xh https://example.org/quoted.lua',author:{id:'xh-quoted-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
  await handleMessage(message);
  assert.equal(sent.length,1);assert.equal(sent[0].files[0].name,'quoted.xhider.candidate.lua');
  assert.match(sent[0].files[0].bytes.toString(),/print\("hi"\)/);
  assert.doesNotMatch(sent[0].files[0].bytes.toString(),/-- unresolved pc=/);
  assert.doesNotMatch(sent[0].files[0].bytes.toString(),/base64=|Static evidence follows/);
  assert.match(JSON.stringify(sent[0].payload.components),/not verified/);
 } finally {if(prior===undefined) delete process.env.XHIDER_EXECUTABLE;else process.env.XHIDER_EXECUTABLE=prior;}
});
test('xh delivers a nested-dispatch Lua candidate with an unknown warning', {skip:!process.env.XHIDER_TEST_EXECUTABLE}, async()=>{
 const prior=process.env.XHIDER_EXECUTABLE;process.env.XHIDER_EXECUTABLE=process.env.XHIDER_TEST_EXECUTABLE;
 try {
  const sent=[];
  const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
  const status={id:'xh-nested-status',channel,editable:true,edit:async()=>status,delete:async()=>{}};
  const message={content:'.xh https://example.org/nested.lua',author:{id:'xh-nested-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
  await handleMessage(message);
  assert.equal(sent.length,1);assert.equal(sent[0].files[0].name,'nested.xhider.candidate.lua');
  const result=sent[0].files[0].bytes.toString();
  assert.match(result,/while \(v2\) <= \(10000\)/);assert.doesNotMatch(result,/unresolved pc=/);
  assert.doesNotMatch(result,/base64=|NOT recovered source/);
  assert.match(JSON.stringify(sent[0].payload.components),/not verified/);
 } finally {if(prior===undefined) delete process.env.XHIDER_EXECUTABLE;else process.env.XHIDER_EXECUTABLE=prior;}
});
