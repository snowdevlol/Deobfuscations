'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const repo = path.resolve(__dirname, '../..');
let file = '';
const download = require('../src/download');
download.downloadFromUrl = async () => ({ buffer: fs.readFileSync(file), name: 'input.lua' });
const { handleMessage } = require('../src/index');

async function request(id) {
  const sends = [], edits = [];
  const status = { editable: true, edit: async p => edits.push(p), delete: async () => {},
    channel: { send: async p => { sends.push({ ...p, contents: fs.readFileSync(p.files[0].attachment, 'utf8') }); return { attachments: { size: 1 } }; } } };
  await handleMessage({ content: '.decomplier', attachments: { values: () => [{ name: 'input.lua', size: fs.statSync(file).size, url: 'https://example.org/input.lua' }] },
    author: { id, bot: false }, guildId: '1562196937506295928', channelId: 'channel', reply: async () => status });
  // The processing message is edited as the pipeline advances: every edit is a progress
  // card, and the result is the one message that is sent.
  assert.ok(edits.every(p => p.flags === (1 << 15) && p.content === undefined));
  assert.equal(sends.length, 1); return sends[0];
}

test('Discord decompiles a synthetic Luast input automatically after deobfuscation', async () => {
  file = path.join(repo, 'Luast/deobfuscator/tests/fixtures/level1_dispatch_synthetic.lua');
  const result = await request('chain-luast-test');
  assert.equal(result.files[0].name, 'input.luast.deobfuscated.lua');
  assert.match(result.contents, /(?:print|printRef)\("hello"\)/);
  // The delivered file carries the uniform header, but not the plugin marker
  // that is only restored for a source the pipeline itself branded.
  assert.match(result.contents, /^-- This File Deobfuscation With Arena Devs\./);
  assert.doesNotMatch(result.contents, /^-- Deobfuscated by Arena Deobfuscations \(Luast/);
  assert.match(JSON.stringify(result.components), /Formatted Luast source/);
});

test('Discord labels Hercules constants as diagnostic when reconstruction is incomplete', async () => {
  file = path.join(repo, 'Hercules/Samples/sample_calculator_maximum.lua');
  const result = await request('chain-hercules-test');
  assert.equal(result.files[0].name, 'input.constants.txt');
  assert.match(result.contents, /^HERCULES CONSTANTS ONLY/);
  assert.match(JSON.stringify(result.components), /Constants only, not recovered source/);
});
