'use strict';
const test = require('node:test');
const {chooseMethod} = require('./helpers/method');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const download = require('../src/download');
const root = path.join(__dirname, '..', '..', 'AZT', 'samples', 'encrypted');
let downloads = 0, bytes;
download.downloadFromUrl = async () => ({buffer: downloads++ === 0 ? bytes : Buffer.from('wrong second download'), name: 'script.lua'});
const {handleMessage, handleObfuscatorSelection} = require('../src/index');
const guildId = '1562196937506295928';
function setup(id, command, source) {
  downloads = 0; bytes = source; const edits = [], sent = [];
  const channel = {send: async p => {
    const files = (p.files || []).map(f => ({name: f.name, bytes: fs.readFileSync(f.attachment)}));
    sent.push({payload:p, files}); return {attachments:{size:files.length}};
  }};
  const status = {id:'status-' + id, channel, editable:true, edit:async p => {edits.push(p);return status;}, delete:async()=>{}};
  const message = {content:`${command} https://example.org/script.lua`, author:{id, bot:false}, guildId,
    channelId:'c', channel, attachments:{values:()=>[]}, reply:async()=>status};
  return {edits, sent, status, message};
}
function buttons(payload) {
  return payload.components.flatMap(c => c.components || []).flatMap(c => c.components || []).filter(c => c.type === 2);
}
function interaction(id, status, button) {
  return {isButton:()=>true, customId:button.custom_id, guildId, user:{id}, message:status,
    deferUpdate:async()=>{}, reply:async()=>{}};
}
function verify(e, expected) {
  assert.equal(e.sent.length, 1);
  assert.equal(e.sent[0].files.length, 1);
  assert.match(e.sent[0].files[0].name, /\.azt\.candidate\.txt$/);
  const content = e.sent[0].files[0].bytes.toString('utf8');
  assert.match(content, /^-- AZT UNVERIFIED AST CANDIDATE/);
  assert.ok(content.includes(expected));
  const status = JSON.stringify(e.sent[0].payload.components);
  assert.match(status, /Unverified AZT AST candidate/);
  assert.match(status, /runtime guards and wrapper effects are omitted/i);
  assert.match(status, /wrapper effects are omitted/i);
  assert.equal(downloads, 1);
}
const sample = n => fs.readFileSync(path.join(root, `sample-0${n}.lua`));

test('direct .azt generates an explicitly unverified candidate', async () => {
  const e = setup('azt-direct', '.azt', sample(1)); await handleMessage(e.message); verify(e, 'AZT alpha');
});
test('.detect identifies AZT and its owner-only action runs the original bytes', async () => {
  const e = setup('azt-detect', '.detect', sample(2)); await handleMessage(e.message);
  const b = buttons(e.edits.at(-1)).find(x => x.custom_id.startsWith('detect-deobf:'));
  assert.ok(b); assert.equal(b.disabled, false); assert.match(JSON.stringify(e.edits.at(-1)), /AZT/);
  await chooseMethod(handleObfuscatorSelection, interaction('not-owner', e.status, b)); assert.equal(e.sent.length, 0);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id, e.status, b)); verify(e, 'Sapphire');
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id, e.status, b)); assert.equal(e.sent.length, 1);
});
test('.deobf offers AZT and suggestion processes the third sample', async () => {
  const e = setup('azt-suggestion', '.deobf', sample(3)); await handleMessage(e.message);
  const bs = buttons(e.edits.at(-1));
  assert.ok(bs.find(x => x.custom_id.endsWith(':azt')));
  const b = bs.find(x => x.custom_id.endsWith(':auto')); assert.ok(b); assert.equal(b.disabled, false);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id, e.status, b)); verify(e, 'AZT gamma');
});
test('.deobf manual AZT button runs the selected engine', async () => {
  const e = setup('azt-manual', '.deobf', sample(1)); await handleMessage(e.message);
  const b = buttons(e.edits.at(-1)).find(x => x.custom_id.endsWith(':azt'));
  assert.ok(b); assert.notEqual(b.disabled, true);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id, e.status, b)); verify(e, 'AZT alpha');
});
test('profile match with invalid checksum gets no attachment', async () => {
  const source = sample(1).toString('utf8').replace(/t=\{(\d+),/, (_, n) => `t={${(Number(n) + 1) % 65536},`);
  const e = setup('azt-invalid', '.detect', Buffer.from(source)); await handleMessage(e.message);
  const b = buttons(e.edits.at(-1)).find(x => x.custom_id.startsWith('detect-deobf:'));
  assert.ok(b); assert.equal(b.disabled, false);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id, e.status, b));
  assert.equal(e.sent.length, 0);
  assert.match(JSON.stringify(e.edits.at(-1)), /Unsupported, modified, malformed/i);
});
