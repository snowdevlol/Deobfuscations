'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const download=require('../src/download');
let calls=0,current;
download.downloadFromUrl=async()=>{calls++;return {buffer:fs.readFileSync(current),name:'sample.lua'};};
const {handleMessage,handleObfuscatorSelection}=require('../src/index');
const guildId='1562196937506295928';
function setup(id,command) {
  const edits=[],sent=[];
  const channel={send:async p=>{
    const files=(p.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));
    sent.push({payload:p,files});return {attachments:{size:files.length}};
  }};
  const status={id:'status-'+id,channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:`${command} https://example.org/sample.lua`,author:{id,bot:false},guildId,channelId:'c',channel,
    attachments:{values:()=>[]},reply:async()=>status};
  return {message,status,edits,sent};
}
for(const version of ['v1','v2','v3','v4','v5.1']) test(`real ${version}: detect button sends labeled constant JSON`,
  {skip:!process.env.LURAPH_LEGACY_SAMPLES,timeout:30000},async()=>{
    current=path.join(process.env.LURAPH_LEGACY_SAMPLES,`${version}.lua`);calls=0;
    const e=setup('real-luraph-'+version,'.detect');await handleMessage(e.message);
    const button=e.edits.at(-1).components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).find(c=>c.type===2);
    assert.equal(button.disabled,false);assert.equal(calls,1);
    const outsider={isButton:()=>true,customId:button.custom_id,guildId,user:{id:'not-owner'},message:e.status,
      deferUpdate:async()=>{throw Error('nonowner cannot execute');},reply:async()=>{}};
    await handleObfuscatorSelection(outsider);assert.equal(e.sent.length,0);
    const click={isButton:()=>true,customId:button.custom_id,guildId,user:{id:e.message.author.id},message:e.status,
      deferUpdate:async()=>{},reply:async()=>{throw Error('unexpected reply');}};
    await handleObfuscatorSelection(click);
    assert.equal(calls,1);assert.equal(e.sent.length,1);assert.equal(e.sent[0].files.length,1);
    assert.match(e.sent[0].files[0].name,/\.luraph\.constants\.json$/);
    const report=JSON.parse(e.sent[0].files[0].bytes.toString('utf8'));
    assert.equal(report.format,`Luraph ${version} constant pool`);assert.ok(report.prototypes.length);
    assert.match(JSON.stringify(e.sent[0].payload.components),/constant.*(?:inspection|dump)|inspection.*constant/i);
    assert.match(JSON.stringify(e.sent[0].payload.components),/Static constant-pool inspection only/i);
  });

test('unsupported real version is rejected without an attachment',
  {skip:!process.env.LURAPH_LEGACY_SAMPLES,timeout:30000},async()=>{
    current=path.join(process.env.LURAPH_LEGACY_SAMPLES,'v6.3.lua');calls=0;
    const e=setup('real-luraph-unsupported','.lur');await handleMessage(e.message);
    assert.equal(calls,1);assert.equal(e.sent.length,0);
    assert.match(JSON.stringify(e.edits.at(-1)),/unsupported or invalid luraph wrapper/i);
  });

test('direct .lur sends a JSON constant report', {skip:!process.env.LURAPH_LEGACY_SAMPLES,timeout:30000},async()=>{
  current=path.join(process.env.LURAPH_LEGACY_SAMPLES,'v1.lua');calls=0;
  const e=setup('direct-luraph-real','.lur');await handleMessage(e.message);
  assert.equal(calls,1);assert.equal(e.sent.length,1);
  assert.match(e.sent[0].files[0].name,/\.luraph\.constants\.json$/);
  const json=JSON.parse(e.sent[0].files[0].bytes.toString('utf8'));
  assert.equal(json.format,'Luraph v1 constant pool');assert.equal(json.prototypes[0].constants.length,27);
});
