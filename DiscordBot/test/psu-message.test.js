'use strict';
const {test} = require('node:test');
const {BANNER}=require('../src/output-branding');
const branded=text=>`${BANNER}\n\n${text}`;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const tools = require('../src/tools');
download.downloadFromUrl = async () => ({buffer:Buffer.from('synthetic'), name:'sample.luau'});
let cleanupFallback = false, lua52Fallback = false, runtime = null;
tools.runTool = async (key, input, output) => {
  assert.equal(key,'psu');
  fs.writeFileSync(output,'return 1\n');
  const raw = output + '.raw.lua';
  fs.writeFileSync(raw,'-- PSU devirtualized Lua 5.1; unverified reconstruction.\nreturn 1\n');
  if (lua52Fallback) {fs.writeFileSync(output,'goto done\n::done::\nreturn 1\n');return {syntax:'lua52',lua52Fallback:true,arenaCleaner:{status:'unavailable'},psuRuntime:runtime};}
  if (cleanupFallback) return {syntax:'lua51',cleanupFallback:true,arenaCleaner:{status:'unavailable'},psuRawCandidate:{outputPath:raw},psuRuntime:runtime};
  return {syntax:'lua51',arenaCleaner:{status:'applied',changes:2,renamed:2,unresolved:3,confidence:'PARTIAL',emptyTableEliminated:true,nilLoopBounds:1},psuRawCandidate:{outputPath:raw},psuRuntime:runtime};
};
const {handleMessage} = require('../src/index');
test('Discord .psu sends exactly one source file with a result component', async () => {
  const sends = []; let resultDeleted=false;
  const channel = {send:async payload=>{
    sends.push({...payload, contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});
    return {attachments:{size:1},delete:async()=>{resultDeleted=true;}};
  }};
  await handleMessage({content:'.psu https://example.org/sample.luau', attachments:{values:()=>[]}, author:{id:'psu-message-test',bot:false}, guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sends.length,1);
  assert.equal(sends[0].files.length,1);
  assert.match(sends[0].files[0].name,/\.lua$/);
  assert.equal(sends[0].contents[0],branded('return 1\n'));
  assert.equal(sends[0].content,undefined);
  assert.ok(sends[0].components.length > 0);
  assert.ok(sends[0].components[0].components.some(c => c.type === 13 && c.file.url === `attachment://${sends[0].files[0].name}`));
  assert.equal(resultDeleted,false);
  const card=JSON.stringify(sends[0].components); assert.match(card,/Deobfuscation complete/);assert.match(card,/Unverified candidate/);assert.doesNotMatch(card,/Arena Cleaner|PARTIAL|runtime observations/i);
});
test('Discord .psu retries an unreported upload with one source attachment', async () => {
  const sends=[], deleted=[];
  const channel={send:async payload=>{
    if (sends.length === 0) { assert.equal(payload.content,undefined); assert.ok(payload.components.length > 0); }
    assert.equal(payload.files.length,1); assert.deepEqual(payload.allowedMentions,{parse:[]});
    sends.push(fs.readFileSync(payload.files[0].attachment,'utf8'));
    return sends.length===1 ? {attachments:{size:0},delete:async()=>deleted.push('empty')} : {attachments:{size:1}};
  }};
  await handleMessage({content:'.psu https://example.org/sample.luau',attachments:{values:()=>[]},author:{id:'psu-retry-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>deleted.push('status')})});
  assert.deepEqual(sends,[branded('return 1\n'),branded('return 1\n')]);
  assert.deepEqual(deleted,['empty','status']);
});
test('Discord .psu reports a fixed code if both attachment uploads fail', async () => {
  const sends=[];
  const channel={send:async payload=>{
    sends.push(payload);
    if(payload.files) throw new Error('SECRET_SOURCE_CONTENT');
    return {};
  }};
  await handleMessage({content:'.psu https://example.org/sample.luau',attachments:{values:()=>[]},author:{id:'psu-upload-failure-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.ok(sends.length >= 3);
  const diagnostic=sends.at(-1);
  assert.match(JSON.stringify(diagnostic.components),/ATTACHMENT_UPLOAD_FAILED/); assert.ok(diagnostic.flags & (1 << 15)); assert.equal(diagnostic.content,undefined);
  assert.doesNotMatch(JSON.stringify(diagnostic),/SECRET_SOURCE_CONTENT/);
});

test('Discord .psu labels raw fallback and still sends just one source file', async () => {
  const sends=[]; cleanupFallback=true;
  try {
    const channel={send:async payload=>{
      sends.push({...payload,contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});
      return {attachments:{size:1},delete:async()=>assert.fail('successful result must not be deleted')};
    }};
    await handleMessage({content:'.psu https://example.org/sample.luau',attachments:{values:()=>[]},author:{id:'psu-fallback-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
    assert.equal(sends.length,1); assert.equal(sends[0].files.length,1);
    assert.equal(sends[0].contents[0],branded('return 1\n'));
    assert.match(JSON.stringify(sends[0].components),/Deobfuscation complete/);assert.doesNotMatch(JSON.stringify(sends[0].components),/cleanup|runtime observations/i);
  } finally { cleanupFallback=false; }
});

test('Discord warns when the unchanged PSU source is Lua 5.2 and not Luau',async()=>{
 const sends=[];lua52Fallback=true;
 try {
  const channel={send:async payload=>{sends.push({...payload,contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});return {attachments:{size:1},delete:async()=>assert.fail('must not delete result')};}};
  await handleMessage({content:'.psu https://example.org/sample.luau',attachments:{values:()=>[]},author:{id:'psu-lua52-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sends.length,1);assert.equal(sends[0].files.length,1);assert.match(sends[0].files[0].name,/\.lua$/);
  assert.equal(sends[0].contents[0],branded('goto done\n::done::\nreturn 1\n'));
  assert.match(JSON.stringify(sends[0].components),/Lua 5.2 \(not Luau\)/);
 } finally {lua52Fallback=false;}
});

test('Discord keeps partial runtime diagnostics out of the result card',async()=>{
 const sends=[];cleanupFallback=true;runtime={status:'partial',complete:false,changed:true,observations:7,annotated:10,renamed:0};
 try {
  const channel={send:async payload=>{sends.push(payload);return {attachments:{size:1}};}};
  await handleMessage({content:'.psu https://example.org/sample.luau',attachments:{values:()=>[]},author:{id:'psu-runtime-message-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sends.length,1);assert.equal(sends[0].files.length,1);
  const text=JSON.stringify(sends[0].components);
  assert.match(text,/Deobfuscation complete/);assert.match(text,/Unverified candidate/);assert.doesNotMatch(text,/distinct API calls|register patterns|runtime|sandbox|ended early/i);
  assert.doesNotMatch(text,/unchanged, syntax-checked unluac reconstruction/);
 } finally {cleanupFallback=false;runtime=null;}
});
test('Discord reports missing attachments even when both uploads return empty results',async()=>{
 const sends=[];const deleted=[];
 const channel={send:async payload=>{sends.push(payload);return payload.files?{attachments:{size:0},delete:async()=>deleted.push('empty')}:{attachments:{size:0}};}};
 await handleMessage({content:'.psu https://example.org/sample.luau',attachments:{values:()=>[]},author:{id:'psu-empty-both',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>deleted.push('status')})});
 assert.match(JSON.stringify(sends.at(-1).components),/ATTACHMENT_UPLOAD_FAILED/); assert.ok(sends.at(-1).flags & (1 << 15));assert.equal(deleted.filter(x=>x==='empty').length,2);
});
