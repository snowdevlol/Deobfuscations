'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const tools = require('../src/tools');
download.downloadFromUrl = async () => ({buffer:Buffer.from('input'), name:'sample.lua'});
let mode = 'lift';
tools.runTool = async (key, _input, out) => {
  assert.equal(key, 'luraph15');
  fs.writeFileSync(out, 'error("devirt: unlifted")\n');
  return {luraphMode:mode, luraphSyntaxValid:true, luraphRuntimeIncomplete:true, luraphHttpObserved:true,
    luraphFallbackReason:mode === 'trace' ? 'lift_timeout' : undefined,
    luraphLiftIssues:{functions:1, unlifted:1, jumps:0, unresolved:0}, syntax:'luau'};
};
const {handleMessage} = require('../src/index');
async function send(id) {
  const sent = [];
  const channel = {send:async payload => {sent.push(payload); return {};}};
  await handleMessage({content:'.lph https://example.org/sample.lua', attachments:{values:()=>[]},
    author:{id,bot:false}, guildId:'1562196937506295928',channelId:'c',channel,
    reply:async()=>({channel, edit:async()=>({}),delete:async()=>{}})});
  return sent;
}
test('Luraph result uses Components V2 and warns about incomplete execution and unlifted code', async () => {
  const [message] = await send('lph-message-lift');
  assert.ok(message.flags & (1 << 15));
  assert.equal(message.content, undefined);
  assert.equal(message.embeds, undefined);
  assert.equal(message.files.length, 1);
  const text = JSON.stringify(message.components);
  assert.match(text, /simulated run did not finish/i);
  assert.match(text, /1 unlifted blocks/i);
  assert.match(text, /do not execute/i);
  assert.match(text, /did not fetch external code/i);
});
test('Luraph trace fallback is labeled as observed behavior, not source', async () => {
  mode = 'trace';
  const [message] = await send('lph-message-trace');
  assert.ok(message.flags & (1 << 15));
  assert.match(JSON.stringify(message.components), /Behavior trace only/i);
  assert.match(JSON.stringify(message.components), /not recovered original source/i);
  assert.match(JSON.stringify(message.components), /exceeded its time budget/i);
});
