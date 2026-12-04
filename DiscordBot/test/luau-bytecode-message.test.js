'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
let bytes=fs.readFileSync(path.join(__dirname,'fixtures/luau-bytecode/basic.luauc'));let opt;
const download=require('../src/download');download.downloadFromUrl=async(url,max,options)=>{opt=options;return {buffer:bytes,name:'sample.luauc'};};
const {handleMessage}=require('../src/index');let n=0;
async function send(attachment){const sent=[],edits=[];const channel={send:async p=>{sent.push({payload:p,data:fs.readFileSync(p.files[0].attachment),name:p.files[0].name});return {attachments:{size:1}};}};
 const status={channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
 await handleMessage({content:attachment?'.lbc':'.lbc https://example.org/sample.luauc',attachments:{values:()=>attachment?[{name:'sample.luauc',size:bytes.length,url:'https://example.org/sample.luauc'}]:[]},author:{id:'lbc-test-'+n++,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status});return {sent,edits};}
test('real Discord routing decompiles binary URL and attachment with truthful byte statistics',async()=>{
 for(const attachment of [false,true]){const r=await send(attachment);assert.equal(opt.allowBytecode,true);assert.equal(opt.allowLuauBytecode,true);assert.equal(r.sent.length,1,JSON.stringify(r.edits));
 const file=r.sent[0];assert.match(file.name,/\.luau$/);assert.match(file.data.toString(),/print\("hello", 3\)/);const card=JSON.stringify(file.payload.components);
 assert.match(card,/Luau bytecode decompiler/);assert.match(card,/Not applicable \(Luau bytecode input\)/);assert.match(card,/unverified/);
 assert.ok(card.includes(`${bytes.length} bytes input`));assert.ok(card.includes(`${file.data.length} bytes primary attachment`));assert.match(card,/Size does not indicate recovery success/);}
});
test('malformed Luau bytecode produces a safe error and no attachment',async()=>{
 bytes=Buffer.from([14,3,255]);const r=await send(false);assert.equal(r.sent.length,0);assert.match(JSON.stringify(r.edits),/Could not decompile this Luau bytecode/);
});
