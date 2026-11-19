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
tools.runTool = async (key, _input, output) => {
  calls.push(key);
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
