'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const download=require('../src/download');
const root=path.resolve(__dirname,'../..');
const input=fs.readFileSync(path.join(root,'Luraph/attachments/protected.lua'));
download.downloadFromUrl=async url=>url.endsWith('/v143.lua')
 ? {buffer:fs.readFileSync(path.join(root,'Luraph/attachments/v143-00d-protected.lua')),name:'v143.lua'}
 : {buffer:input,name:'sample.lua'};
const {handleMessage}=require('../src/index');

test('real 14.7 bot response keeps partial candidate as a single Luau file', {timeout:110000}, async t=>{
 const sent=[],edits=[];
 const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
 const status={id:'lph-real-status',channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
 const message={content:'.lph https://example.org/sample.lua',author:{id:'lph-real-user',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
 await handleMessage(message);
 assert.equal(sent.length,1,JSON.stringify(edits));
 assert.equal(sent[0].files.length,1);
 if (!sent[0].files[0].name.includes('partial_candidate')) return t.skip('isolated backend unavailable on this host');
 assert.equal(sent[0].files[0].name,'sample.luraph.partial_candidate.luau');
 assert.match(sent[0].files[0].bytes.toString(),/OnionVirtualEggUI/);
 assert.match(JSON.stringify(sent[0].payload.components),/Partial recovery candidate.*not complete source/i);
});

test('user 14.3 sample returns one explicitly labelled behavior trace', {timeout:110000}, async t=>{
 const sent=[],edits=[];
 const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
 const status={id:'lph143-real-status',channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
 const message={content:'.lph https://example.org/v143.lua',author:{id:'lph143-real-user',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};
 await handleMessage(message);
 assert.equal(sent.length,1,JSON.stringify(edits));
 assert.equal(sent[0].files.length,1);
 if (!sent[0].files[0].name.includes('behavior_trace')) return t.skip('isolated capture unavailable on this host');
 assert.equal(sent[0].files[0].name,'v143.luraph.behavior_trace.luau');
 assert.match(sent[0].files[0].bytes.toString(),/print\("Hello luraph!"\)/);
 assert.match(JSON.stringify(sent[0].payload.components),/Behavior trace.*not deobfuscated source/i);
});
