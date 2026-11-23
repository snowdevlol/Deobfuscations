'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/download');
const tools = require('../src/tools');
let sample;
download.downloadFromUrl = async () => ({buffer:Buffer.from(sample), name:'input.lua'});
let calls = 0;
tools.runTool = async () => { calls++; throw new Error('selection must not execute an engine'); };
const {handleMessage} = require('../src/index');
test('removed routes are not suggested or offered in the engine selector', async () => {
  for (const [i, source] of ['-- Luraph Obfuscator v15.0\nreturn 1', '-- this file was generated using ironbrew1\nreturn 1'].entries()) {
    sample = source;
    const edits = [];
    const channel = {send:async () => {throw new Error('unexpected output');}};
    await handleMessage({content:'.deobf https://example.org/input.lua', attachments:{values:()=>[]},
      author:{id:`removed-${i}`,bot:false},guildId:'1562196937506295928',channelId:'c',channel,
      reply:async()=>({channel,editable:true,edit:async payload=>edits.push(payload)})});
    assert.equal(calls,0);
    const content=JSON.stringify(edits[0]);
    assert.doesNotMatch(content,/deobf-select:[^" ]+:(?:luraph15|ironbrew1)/);
    assert.match(content,/"custom_id":"deobf-select:[^" ]+:auto"[^{}]*"disabled":true/);
  }
});
