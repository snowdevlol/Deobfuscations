'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const tools = require('../src/tools');
const { t } = require('../src/i18n');
download.downloadFromUrl = async () => ({ buffer: Buffer.from('return 1'), name: 'input.lua' });
tools.runTool = async (engine, _input, output) => {
  fs.writeFileSync(output, 'return 42\n');
  return engine === 'wearedevs' ? { engineReview: ['step-failed'], formattingWarning: true }
    : { engineReview: ['warning'] };
};
const { handleMessage } = require('../src/index');

test('message handler shows each engine warning, preserves format warning and attaches output', async () => {
  for (const [command, key] of [['.wrd', 'status_engine_step_failed'], ['.rbx', 'status_engine_warning']]) {
    const sends = [];
    const channel = { send: async payload => { sends.push(payload); return {}; } };
    const message = {
      content: `${command} https://example.org/input.lua`, attachments: { values: () => [] },
      author: { id: `review-test-${command}`, bot: false }, guildId: '1562196937506295928', channelId: 'c', channel,
      reply: async () => ({ channel, delete: async () => {} }),
    };
    await handleMessage(message);
    assert.equal(sends.length, 1);
    const result = JSON.stringify(sends[0]);
    assert.ok(result.includes(t(key, 'en')));
    assert.ok(result.includes(t('status_clyde_partial', 'en')) || result.includes(t('status_format_partial', 'en')));
    if (command === '.wrd') assert.ok(result.includes(t('status_format_warning', 'en')));
    assert.equal(sends[0].files.length, 1);
    assert.deepEqual(sends[0].allowedMentions, { parse: [] });
  }
});
