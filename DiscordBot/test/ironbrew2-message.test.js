'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const download=require('../src/download'); let data, downloads;
download.downloadFromUrl=async()=>{downloads++;return {buffer:data,name:'input.lua'};};
const {handleMessage,handleObfuscatorSelection}=require('../src/index');
const fixture=fs.readFileSync(path.resolve(__dirname,'../../IronBrew2/tests/fixtures/loop_nested_break.obfuscated.lua'));
const guildId='1562196937506295928';
function setup(id,command,input){
  data=input;downloads=0;const sent=[],edits=[];
  const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
  const status={id:'status-'+id,channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:`${command} https://example.org/input.lua`,author:{id,bot:false},guildId,channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};return {sent,edits,status,message};
}
function buttons(payload){return payload.components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).filter(c=>c.type===2);}
function interaction(id,status,button){return {isButton:()=>true,customId:button.custom_id,guildId,user:{id},message:status,deferUpdate:async()=>{},reply:async()=>{}};}
function verify(e){
  assert.equal(downloads,1);assert.equal(e.sent.length,1);const {files,payload}=e.sent[0];
  assert.deepEqual(files.map(x=>x.name),['input.ironbrew2.optimized-candidate.lua','input.ironbrew2.raw-candidate.lua','input.ironbrew2.recovery-report.json']);
  assert.match(files[0].bytes.toString(),/for ib_for_0/);assert.match(files[1].bytes.toString(),/local r0/);
  assert.equal(JSON.parse(files[2].bytes).semantic_equivalence_status,'not verified');assert.match(JSON.stringify(payload.components),/behavior is unverified/i);
}
test('direct .ib2 sends optimized, raw and report',async()=>{const e=setup('ib2-direct','.ib2',fixture);await handleMessage(e.message);verify(e);});
test('manual .deobf selection uses exactly the detected input',async()=>{
  const e=setup('ib2-manual','.deobf',fixture);await handleMessage(e.message);
  const b=buttons(e.edits.at(-1)).find(x=>x.custom_id.endsWith(':ironbrew2'));assert.ok(b);
  await handleObfuscatorSelection(interaction('not-owner',e.status,b));assert.equal(e.sent.length,0);
  await handleObfuscatorSelection(interaction(e.message.author.id,e.status,b));verify(e);
});
test('forged IronBrew 2 banner cannot bypass engine refusal',async()=>{
  const e=setup('ib2-forged','.detect',Buffer.from('-- IronBrew 2\nreturn 1'));await handleMessage(e.message);
  const b=buttons(e.edits.at(-1)).find(x=>x.custom_id.startsWith('detect-deobf:'));assert.ok(b);assert.equal(b.disabled,false);
  await handleObfuscatorSelection(interaction(e.message.author.id,e.status,b));assert.equal(e.sent.length,0);
  assert.match(JSON.stringify(e.edits.at(-1)),/Unsupported, modified or invalid IronBrew 2/i);
});
