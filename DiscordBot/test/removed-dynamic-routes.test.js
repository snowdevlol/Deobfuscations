'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/download');
const tools = require('../src/tools');
let sample;
download.downloadFromUrl = async () => ({ buffer: Buffer.from(sample), name: 'input.lua' });
let calls = 0;
tools.runTool = async () => { calls++; throw new Error('selection must not execute an engine'); };
const { handleMessage } = require('../src/index');

test('only Luraph v15.0 is suggested; later versions and IronBrew 1 remain unsupported', async () => {
  const samples = [
    '-- This file was protected using Luraph Obfuscator v15.0\nreturn 1',
    '-- this file was generated using ironbrew1\nreturn 1',
    '-- This file was protected using Luraph Obfuscator v15.1\nreturn 1',
    '-- This file was protected using Luraph Obfuscator v15.2\nreturn 1',
  ];
  for (const [i, source] of samples.entries()) {
    sample = source;
    const edits = [];
    const channel = { send: async () => { throw new Error('unexpected output'); } };
    await handleMessage({ content: '.deobf https://example.org/input.lua', attachments: { values: () => [] },
      author: { id: `removed-engine-${i}`, bot: false }, guildId: '1562196937506295928', channelId: 'c', channel,
      reply: async () => ({ channel, editable: true, edit: async payload => edits.push(payload) }) });
    assert.equal(calls, 0);
    assert.equal(edits.length, 1);
    const content = JSON.stringify(edits[0]);
    assert.match(content, /deobf-select:[^" ]+:luraph15/);
    assert.doesNotMatch(content, /deobf-select:[^" ]+:ironbrew1/);
    const auto = content.match(/\{[^{}]*"custom_id":"deobf-select:[^" ]+:auto"[^{}]*\}/)?.[0];
    assert.ok(auto);
    assert.equal(/"disabled":true/.test(auto), i !== 0);
  }
});
