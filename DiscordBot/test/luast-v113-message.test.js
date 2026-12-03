'use strict';
const test = require('node:test');
const {chooseMethod} = require('./helpers/method');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const samplePath = process.env.LUAST_113_SAMPLE || path.join(__dirname, '../../Luast/deobfuscator/tests/fixtures/level1_dispatch_synthetic.lua');
const original = fs.readFileSync(samplePath, 'utf8');
let input = Buffer.from(original);
const download = require('../src/download');
download.downloadFromUrl = async () => ({ buffer: input, name: 'input.lua' });
const { handleMessage, handleObfuscatorSelection } = require('../src/index');
const { runWithDeobfChoice } = require('./helpers/deobf-choice');
// The processing message is edited as the pipeline runs; those edits are not results.
const isProgressCard = p => Array.isArray(p?.components) && JSON.stringify(p.components).includes('**Steps**');
for (const [command, headerless] of [['.lus', false], ['.lus', true], ['.deobf', false]]) {
  test(`${command} sends recovered v1.1.3 dispatcher source${headerless ? ' without a banner' : ''}`, async () => {
    input = Buffer.from(headerless ? original.replace(/^--[^\n]*\n/, '') : original);
    const sends = [];
    const channel = { send: async payload => {
      if (payload.files) payload.fileContents = fs.readFileSync(payload.files[0].attachment, 'utf8');
      sends.push(payload); return { attachments: { size: payload.files?.length || 0 } };
    } };
    await runWithDeobfChoice(handleMessage, handleObfuscatorSelection, { content: `${command} https://example.org/input.lua`, attachments: { values: () => [] },
      author: { id: `luast-message-${command}-${headerless}`, bot: false }, guildId: '1562196937506295928', channelId:'c', channel,
      reply: async () => ({ channel, delete: async () => {}, edit: async payload => { if (!isProgressCard(payload)) sends.push(payload); return {}; } }) });
    assert.equal(sends.length, 1);
    assert.equal(sends[0].files.length, 1);
    assert.match(sends[0].files[0].name, /\.deobfuscated\.lua(u)?$/);
    assert.match(sends[0].fileContents, /^-- This File Deobfuscation With Arena Devs\./);
    assert.doesNotMatch(sends[0].fileContents, /while true do/);
  });
}
