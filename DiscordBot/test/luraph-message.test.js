'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
let calls = 0;
download.downloadFromUrl = async () => { calls++; return {buffer:fs.readFileSync(process.env.LURAPH_SAMPLE), name:'sample.lua'}; };
const {handleMessage, handleObfuscatorSelection} = require('../src/index');
const guildId = '1562196937506295928';

test('real Luraph sample: .detect button routes exact bytes and safely reports unresolved opcode',
  {skip: !process.env.LURAPH_SAMPLE || !process.env.LURAPH_EXECUTABLE, timeout:40000}, async () => {
    const edits = [], sent = [], id = 'real-luraph-button';
    const channel = {send:async p => {sent.push(p); return {attachments:{size:p.files?.length || 0}};}};
    const status = {id:'luraph-status',channel,editable:true,edit:async p => {edits.push(p); return status;},delete:async()=>{}};
    const message = {content:'.detect https://example.org/sample.lua',author:{id,bot:false},guildId,channelId:'c',channel,
      attachments:{values:()=>[]},reply:async()=>status};
    await handleMessage(message);
    const button = edits.at(-1).components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).find(c=>c.type===2);
    assert.equal(button.disabled,false);
    assert.match(JSON.stringify(edits.at(-1)),/Luraph/);
    assert.equal(calls,1);
    const interaction={isButton:()=>true,customId:button.custom_id,guildId,user:{id},message:status,
      deferUpdate:async()=>{},reply:async()=>{throw Error('unexpected ephemeral reply');}};
    await handleObfuscatorSelection(interaction);
    assert.equal(calls,1);
    assert.equal(sent.length,0, 'unknown opcode must not produce an attachment');
    assert.match(JSON.stringify(edits.at(-1)),/unresolved instruction/i);
  });
