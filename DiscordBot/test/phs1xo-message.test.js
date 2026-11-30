'use strict';
const test=require('node:test');
const {chooseMethod} = require('./helpers/method');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const download=require('../src/download');
let downloads=0,override;
const sample=()=>path.join(process.env.PHS1XO_SAMPLES,'matrix-0.lua');
download.downloadFromUrl=async()=>({buffer:downloads++===0?(override || fs.readFileSync(sample())):Buffer.from('unexpected second download'),name:'script.lua'});
const {handleMessage,handleObfuscatorSelection}=require('../src/index');
const guildId='1562196937506295928';
function setup(id,command){
  downloads=0;override=undefined;const edits=[],sent=[];
  const channel={send:async p=>{const files=(p.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload:p,files});return {attachments:{size:files.length}};}};
  const status={id:'status-'+id,channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:`${command} https://example.org/script.lua`,author:{id,bot:false},guildId,channelId:'c',channel,
    attachments:{values:()=>[]},reply:async()=>status};return {edits,sent,status,message};
}
function buttons(payload){return payload.components.flatMap(x=>x.components||[]).flatMap(x=>x.components||[]).filter(x=>x.type===2);}
function interaction(id,status,button){return {isButton:()=>true,customId:button.custom_id,guildId,user:{id},message:status,
  deferUpdate:async()=>{},reply:async()=>{}};}
function verify(e){
  assert.equal(e.sent.length,1);assert.equal(e.sent[0].files.length,1);
  assert.match(e.sent[0].files[0].name,/\.phs1xo\.extracted\.lua$/);
  assert.deepEqual(e.sent[0].files[0].bytes,fs.readFileSync(path.join(process.env.PHS1XO_SAMPLES,'matrix-0.expected')));
  assert.match(JSON.stringify(e.sent[0].payload.components),/equivalent behavior is unverified/i);
}
test('direct .phs extracts the exact embedded bytes without running Lua', {skip:!process.env.PHS1XO_SAMPLES},async()=>{
  const e=setup('phs-direct','.phs');await handleMessage(e.message);verify(e);assert.equal(downloads,1);
});
test('.detect auto button uses original bytes and only accepts the requester', {skip:!process.env.PHS1XO_SAMPLES},async()=>{
  const e=setup('phs-detect','.detect');await handleMessage(e.message);
  assert.equal(downloads,1);const b=buttons(e.edits.at(-1)).find(x=>x.custom_id.startsWith('detect-deobf:'));
  assert.equal(b.disabled,false);assert.match(JSON.stringify(e.edits.at(-1)),/PHS1XO/);
  await chooseMethod(handleObfuscatorSelection, interaction('not-owner',e.status,b));assert.equal(e.sent.length,0);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id,e.status,b));verify(e);assert.equal(downloads,1);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id,e.status,b));assert.equal(e.sent.length,1);
});
test('.deobf suggests PHS1XO and runs the static extractor', {skip:!process.env.PHS1XO_SAMPLES},async()=>{
  const e=setup('phs-deobf','.deobf');await handleMessage(e.message);
  const b=buttons(e.edits.at(-1)).find(x=>x.custom_id.endsWith(':auto'));
  assert.ok(b);assert.equal(b.disabled,false);await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id,e.status,b));
  verify(e);assert.equal(downloads,1);
});


test('binary-looking extracted data remains byte-for-byte and bypasses automatic unluac', {skip:!process.env.PHS1XO_SAMPLES},async()=>{
  const e=setup('phs-binary','.phs');
  const original=fs.readFileSync(sample(),'latin1');
  const parser=require('luaparse');
  const ast=parser.parse(original,{luaVersion:'5.1',encodingMode:'pseudo-latin1',ranges:true});
  const [start,end]=ast.body[9].init[0].range;
  const bytes=Buffer.from([0x1b,0x4c,0x75,0x61,0x51,0x00,0xff]);
  const table='{'+Array.from(bytes,n=>`'\\${String(n).padStart(3,'0')}'`).join(',')+'}';
  override=Buffer.from(original.slice(0,start)+table+original.slice(end),'latin1');
  const luac=require('../src/luac');const originalDecompile=luac.decompileBytecode;let calls=0;
  luac.decompileBytecode=async()=>{calls++;throw Error('must not decompile');};
  try {await handleMessage(e.message);} finally {luac.decompileBytecode=originalDecompile;override=undefined;}
  assert.equal(calls,0);assert.equal(e.sent.length,1);
  assert.match(e.sent[0].files[0].name,/\.phs1xo\.extracted\.bin$/);
  assert.deepEqual(e.sent[0].files[0].bytes,bytes);
});
