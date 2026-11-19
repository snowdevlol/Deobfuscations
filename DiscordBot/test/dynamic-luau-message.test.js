'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const download = require('../src/download');
const tools = require('../src/tools');
const root = path.resolve(__dirname, '../../Luraph/v15/samples');
download.downloadFromUrl = async url => ({
  buffer: fs.readFileSync(path.join(root, url.includes('ib1') ? '001_vm_like_dispatch-ib1.lua' : '001_vm_like_dispatch-obfuscated.lua')),
  name: 'input.lua',
});
const calls = [];
let simulatedMode;
tools.runTool = async (key, _input, output) => {
  calls.push(key);
  if (simulatedMode) {
    fs.writeFileSync(output, simulatedMode === 'empty' ? '-- header only\n' : 'error("devirt: unsupported")\n');
    fs.writeFileSync(`${output}.trace.luau`, '-- Deobfuscated by deobf (dynamic trace)\nprint(42)\n');
    return { dynamicMode: simulatedMode, dynamicTrace: { outputPath: `${output}.trace.luau` } };
  }
  fs.writeFileSync(output, key === 'ironbrew1' ? '-- Deobfuscated by deobf (dynamic trace)\nprint(42)\n' : 'return 34\n');
  return { dynamicMode: key === 'ironbrew1' ? 'trace' : 'candidate' };
};
const { handleMessage } = require('../src/index');

test('direct and automatic commands route to the right engine and label the result', async () => {
  for (const [i, [command, key, needle]] of [
    ['.lph https://example.org/lph.lua', 'luraph15', /Unverified devirtualization candidate/],
    ['.ib1 https://example.org/ib1.lua', 'ironbrew1', /Behavioral trace/],
    ['.deobf https://example.org/lph.lua', 'luraph15', /Unverified devirtualization candidate/],
    ['.deobf https://example.org/ib1.lua', 'ironbrew1', /Behavioral trace/],
  ].entries()) {
    const sends = [];
    const channel = { send: async payload => { sends.push(payload); return { attachments: { size: 1 } }; } };
    await handleMessage({ content: command, attachments: { values: () => [] }, author: { id: `dynamic-${i}`, bot: false }, guildId: null, channelId: 'c', channel,
      reply: async () => ({ channel, delete: async () => {} }) });
    assert.equal(calls.at(-1), key, command);
    assert.equal(sends.length, 1, command);
    assert.match(JSON.stringify(sends[0].components), needle);
    assert.match(sends[0].files[0].name, /\.luau$/);
  }
});

test('incomplete dynamic outputs are clearly labelled and traces are separate', async () => {
  for (const [mode, command, warning] of [
    ['empty', '.lph https://example.org/lph.lua', /only comments and no recovered code/],
    ['partial', '.ib1 https://example.org/ib1.lua', /contains devirtualizer errors/],
  ]) {
    simulatedMode = mode;
    const sends = [];
    const channel = { send: async payload => { sends.push(payload); return { attachments: { size: payload.files?.length || 0 } }; } };
    try {
      await handleMessage({ content: command, attachments: { values: () => [] }, author: { id: `dynamic-incomplete-${mode}`, bot: false }, guildId: null, channelId: 'c', channel,
        reply: async () => ({ channel, delete: async () => {} }) });
      assert.equal(sends.length, 1);
      assert.match(JSON.stringify(sends[0].components), warning);
      assert.match(JSON.stringify(sends[0].components), /separate behavioral trace/);
      const names = sends[0].files.map(f => f.name);
      assert.equal(names.length, mode === 'empty' ? 1 : 2);
      assert.ok(names.some(n => n.endsWith('.trace.luau')));
      if (mode === 'partial') assert.ok(names.some(n => n.endsWith('.partial-candidate.luau')));
    } finally { simulatedMode = undefined; }
  }
});
