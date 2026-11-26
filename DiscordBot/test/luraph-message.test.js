'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const download=require('../src/download');
const fixtures={
  two:fs.readFileSync(path.resolve(__dirname,'../../Luraph/synthetic-input.lua')),
  single:fs.readFileSync(path.resolve(__dirname,'../../Luraph/synthetic-single-zstd.lua')),
  unknown:fs.readFileSync(path.resolve(__dirname,'../../Luraph/synthetic-single-unknown.lua')),
  none:Buffer.from('print("unchanged")'),
};
download.downloadFromUrl=async url=>{const key=url.match(/\/(\w+)\.lua/)[1];return {buffer:fixtures[key],name:key+'.lua'};};
const {handleMessage}=require('../src/index');
for (const [key,mode,note] of [
  ['two','partial_vm',/VM implementation.*not the original program/i],
  ['single','partial_embedded_vm',/wrapper contains the VM.*not original source/i],
  ['unknown','partial_encoded_blob',/contents are unknown.*not recovered source/i],
  ['none','unchanged',/unchanged input, not deobfuscated source/i],
]) test(`lph message labels ${mode} and preserves input`,async()=>{
 const sent=[],edits=[];
 const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
 const status={id:'lph-status-'+key,channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
 const message={content:`.lph https://example.org/${key}.lua`,author:{id:'lph-user-'+key,bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
 await handleMessage(message);
 assert.equal(sent.length,1,JSON.stringify(edits));
 assert.equal(sent[0].files[0].name,`${key}.luraph.${mode}.${mode === 'unchanged' ? 'txt' : 'zip'}`);
 assert.ok(sent[0].files[0].bytes.includes(fixtures[key]));
 assert.match(JSON.stringify(sent[0].payload.components),note);
});
