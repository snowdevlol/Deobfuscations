'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const source=Buffer.from('local v1=0\n::loop::\nv1=v1+1\nif v1<3 then goto loop end\nreturn v1\n');
const download=require('../src/download');download.downloadFromUrl=async()=>({buffer:source,name:'code.luau'});
const {handleMessage}=require('../src/index');let n=0;
for(const command of ['.rename','.format'])test(`${command} reports Lua 5.2 and attaches a .lua file for goto`,async()=>{
 const sent=[],edits=[];const channel={send:async p=>{sent.push({payload:p,name:p.files[0].name,data:fs.readFileSync(p.files[0].attachment)});return {attachments:{size:1}};}};
 const status={channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
 await handleMessage({content:`${command} https://example.org/code.luau`,attachments:{values:()=>[]},author:{id:'goto-msg-'+n++,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status});
 assert.equal(sent.length,1,JSON.stringify(edits));assert.match(sent[0].name,/\.lua$/);assert.match(sent[0].data.toString(),/goto loop/);assert.match(JSON.stringify(sent[0].payload.components),/Output syntax: Lua 5.2/);
 assert.ok(JSON.stringify(sent[0].payload.components).includes(`${sent[0].data.length} bytes primary attachment`));
});
