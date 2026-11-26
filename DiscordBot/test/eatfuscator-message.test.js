'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const download=require('../src/download');
const fixture=fs.readFileSync(path.resolve(__dirname,'../../Eatfuscator/tests/fixtures/v050_sample_aliasing.lua'));
download.downloadFromUrl=async()=>({buffer:fixture,name:'sample_aliasing.lua'});
const {handleMessage,handleObfuscatorSelection}=require('../src/index');
test('direct .eat delivers the official sample as warned pseudocode, not recovered Lua',async()=>{
  const sent=[], edits=[];
  const channel={send:async payload=>{
    const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));
    sent.push({payload,files});return {attachments:{size:files.length}};
  }};
  const status={id:'eat-status',channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:'.eat https://example.org/sample_aliasing.lua',author:{id:'eat-message-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
  await handleMessage(message);
  assert.equal(sent.length,1,JSON.stringify(edits));
  assert.deepEqual(sent[0].files.map(f=>f.name),['sample_aliasing.eat.pseudo.txt']);
  assert.match(sent[0].files[0].bytes.toString(),/function prototype_0/);
  assert.doesNotMatch(sent[0].files[0].bytes.toString(),/^\s*--/m);
  const text=JSON.stringify(sent[0].payload.components);
  assert.match(text,/non-executable pseudocode/i);assert.match(text,/closures/i);assert.match(text,/published seed/i);
});
test('deobf Eatfuscator button sends the real warned pseudocode from the same bytes',async()=>{
  const sent=[], edits=[];
  const channel={send:async payload=>{
    const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));
    sent.push({payload,files});return {attachments:{size:files.length}};
  }};
  const status={id:'eat-selection-status',channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:'.deobf https://example.org/sample_aliasing.lua',author:{id:'eat-selection-real',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
  await handleMessage(message);
  const button=edits.at(-1).components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).find(c=>c.type===2 && c.custom_id.endsWith(':eat'));
  assert.ok(button);
  await handleObfuscatorSelection({isButton:()=>true,customId:button.custom_id,guildId:message.guildId,user:{id:message.author.id},message:status,deferUpdate:async()=>{},reply:async()=>{}});
  assert.equal(sent.length,1,JSON.stringify(edits));
  assert.deepEqual(sent[0].files.map(f=>f.name),['sample_aliasing.eat.pseudo.txt']);
  assert.match(sent[0].files[0].bytes.toString(),/function prototype_0/);
  assert.doesNotMatch(sent[0].files[0].bytes.toString(),/^\s*--/m);
  assert.match(JSON.stringify(sent[0].payload.components),/non-executable pseudocode/i);
});
