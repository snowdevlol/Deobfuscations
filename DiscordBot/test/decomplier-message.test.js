'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'message-decomplier-'));
process.env.DECOMPLIERS_DIR = root;
const plugin = path.join(root, 'Hercules'); fs.mkdirSync(plugin);
fs.writeFileSync(path.join(plugin, 'decomplier.json'), JSON.stringify({ version: 1, runtime: 'node', entry: 'adapter.js', markers: [] }));
fs.writeFileSync(path.join(plugin, 'adapter.js'), `require('fs').writeFileSync(process.argv[3], 'return 42\\n');console.log('DECOMPLIER_V1:MODE=source')`);
const download = require('../src/download');
download.downloadFromUrl = async () => ({ buffer: Buffer.from('HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS\n'), name: 'input.txt' });
const { handleMessage } = require('../src/index');
test.after(() => fs.rmSync(root, { recursive: true, force: true }));

test('Discord .decomplier routes an attachment and supplies a warning with the output', async () => {
  const sends = [], edits = [];
  const message = {
    content: '.decomplier', attachments: { values: () => [{ name: 'input.txt', size: 50, url: 'https://example.org/input.txt' }] },
    author: { id: 'decomplier-test', bot: false }, guildId: '1562196937506295928', channelId: 'channel',
    reply: async () => ({ editable: true, edit: async x => edits.push(x), delete: async () => {}, channel: { send: async x => { sends.push(x); return { attachments: { size: 1 } }; } } }),
  };
  await handleMessage(message);
  // The processing message is edited as the pipeline advances: every edit is a progress
  // card, and the result is the one message that is sent.
  assert.ok(edits.every(p => p.flags === (1 << 15) && p.content === undefined));
  assert.equal(sends.length, 1);
  assert.match(JSON.stringify(sends[0].components), /Decompiler result is unverified/);
  assert.match(JSON.stringify(sends[0].components), /Hercules/);
  assert.equal(sends[0].files[0].name, 'input.hercules.deobfuscated.lua');
});

test('Discord reports the detected family when its plugin is not installed', async () => {
  fs.rmSync(plugin, { recursive: true, force: true });
  const edits = [];
  const message = {
    content: '.decomplier https://example.org/input.txt', attachments: { values: () => [] },
    author: { id: 'decomplier-missing-test', bot: false }, guildId: '1562196937506295928', channelId: 'channel',
    reply: async () => ({ editable: true, edit: async x => edits.push(x) }),
  };
  await handleMessage(message);
  // The refusal arrives in place, after the progress edits, so the last edit is the answer.
  assert.ok(edits.length >= 1);
  assert.ok(edits.slice(0, -1).every(p => p.flags === (1 << 15)));
  assert.match(JSON.stringify(edits.at(-1)), /No configured decompiler.*Hercules/);
});
