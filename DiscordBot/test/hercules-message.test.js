'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const download = require('../src/download');
const { t } = require('../src/i18n');
const sample = fs.readFileSync(path.join(__dirname, '../../Hercules/Samples/sample_calculator_maximum.lua'));
let inputBuffer = sample;
download.downloadFromUrl = async () => ({ buffer: inputBuffer, name: 'input.lua' });
const { handleMessage } = require('../src/index');

test('Hercules commands attach only a clearly labeled partial text report', async () => {
  for (const command of ['.hec', '.deobf']) {
    const sends = [];
    const channel = { send: async payload => {
      if (payload.files) payload.fileContents = fs.readFileSync(payload.files[0].attachment, 'utf8');
      sends.push(payload);
      return {};
    } };
    await handleMessage({ content: `${command} https://example.org/input.lua`, attachments: { values: () => [] },
      author: { id: `hercules-partial-${command}`, bot: false }, guildId: null, channelId: 'c', channel,
      reply: async () => ({ channel, delete: async () => {} }) });
    assert.equal(sends.length, 2);
    assert.ok(JSON.stringify(sends[0]).includes(t('status_hercules_partial', 'en')));
    assert.ok(JSON.stringify(sends[0]).includes(t('status_hercules_partial_note', 'en')));
    assert.ok(JSON.stringify(sends[0]).includes('PARTIAL_SUCCESS'));
    assert.match(sends[1].files[0].name, /\.analysis\.txt$/);
    assert.match(sends[1].fileContents, /^STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS/);
    assert.deepEqual(sends[1].allowedMentions, { parse: [] });
  }
});


test('uploaded static reports are rejected by both commands with no attachment', async () => {
  inputBuffer = Buffer.from('STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS\n\n-- not an original payload');
  try {
    for (const command of ['.hec', '.deobf']) {
      const sends = [];
      const channel = { send: async payload => { sends.push(payload); return {}; } };
      await handleMessage({ content: `${command} https://example.org/input.txt`, attachments: { values: () => [] },
        author: { id: `hercules-report-${command}`, bot: false }, guildId: null, channelId: 'c', channel,
        reply: async () => ({ channel, delete: async () => {}, edit: async payload => { sends.push(payload); return {}; } }) });
      assert.equal(sends.length, 1);
      assert.ok(JSON.stringify(sends[0]).includes(t('err_hercules_analysis_report', 'en')));
      assert.ok(sends.every(item => !item.files));
    }
  } finally { inputBuffer = sample; }
});

test('uploaded file reaches the Hercules adapter and returns a partial report, not Lua', async () => {
  inputBuffer = sample;
  const sends = [];
  const channel = { send: async payload => {
    if (payload.files) payload.fileContents = fs.readFileSync(payload.files[0].attachment, 'utf8');
    sends.push(payload); return {};
  } };
  const attachment = { name: 'original.lua', size: sample.length, url: 'https://example.org/original.lua' };
  await handleMessage({ content: '.hec', attachments: { values: () => [attachment].values() },
    author: { id: 'hercules-upload-fixture', bot: false }, guildId: null, channelId: 'c', channel,
    reply: async () => ({ channel, delete: async () => {} }) });
  assert.equal(sends.length, 2);
  assert.ok(JSON.stringify(sends[0]).includes('PARTIAL_SUCCESS'));
  assert.equal(sends[1].files[0].name, 'original.analysis.txt');
  assert.match(sends[1].fileContents, /^STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS/);
});
