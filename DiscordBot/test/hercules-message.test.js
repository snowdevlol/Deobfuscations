'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const download = require('../src/download');
const { t } = require('../src/i18n');
const sample = fs.readFileSync(path.join(__dirname, '../../Hercules/Samples/sample_calculator_maximum.lua'));
download.downloadFromUrl = async () => ({ buffer: sample, name: 'input.lua' });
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
    assert.match(sends[1].files[0].name, /\.analysis\.txt$/);
    assert.match(sends[1].fileContents, /^STATIC ANALYSIS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS/);
    assert.deepEqual(sends[1].allowedMentions, { parse: [] });
  }
});
