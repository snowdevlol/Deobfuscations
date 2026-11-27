'use strict';
process.env.DUMP_TIMEOUT_MS='1100';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../../Env/examples/larp-tamper/input.lua'));
require('../src/download').downloadFromUrl=async()=>({buffer:source,name:'tamper.lua'});
const {handleMessage}=require('../src/index');
test('Discord .dump attaches a labelled conditional static candidate after timeout', {timeout:15000},async()=>{
 const sent=[];const channel={send:async p=>{sent.push({payload:p,files:(p.files||[]).map(f=>fs.readFileSync(f.attachment,'utf8'))});return {attachments:{size:p.files?.length||0}};}};
 const msg={content:'.dump https://example.org/tamper.lua',author:{id:'123456789012345678',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>({channel,delete:async()=>{},edit:async p=>{sent.push({payload:p,files:[]});return {};}})};
 await handleMessage(msg);
 const item=sent.find(x=>x.files.length);assert.ok(item);assert.match(item.files[0],/print\("larp"\)/);
 assert.match(JSON.stringify(item.payload.components),/conditional static VM candidate/);
 assert.match(JSON.stringify(item.payload.components),/not an observed trace/);
 assert.doesNotMatch(JSON.stringify(item.payload.components),/Runtime-derived output/);
});
