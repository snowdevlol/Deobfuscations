'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const tools = require('../src/tools');
const { t } = require('../src/i18n');
download.downloadFromUrl = async () => ({ buffer: Buffer.from('return 1'), name: 'input.lua' });
tools.runTool = async (_engine, _input, output) => {
  fs.writeFileSync(output, 'return 42\n');
  return { ambiguousHandler: true, cleanupApplied: true, sourceRecovery: true, stdout: 'private @everyone', syntax: 'lua51' };
};
const { handleMessage } = require('../src/index');

test('77 reports ambiguous handler without exposing raw logs', async () => {
  const sends = [];
  const channel = { send: async payload => { sends.push(payload); return {}; } };
  await handleMessage({ content: '.77 77Fuscator https://example.org/input.lua', attachments: { values: () => [] },
    author: { id: 'f77-review', bot: false }, guildId: null, channelId: 'c', channel,
    reply: async () => ({ channel, delete: async () => {} }) });
  assert.equal(sends.length, 2);
  const result = JSON.stringify(sends[0]);
  assert.ok(result.includes(t('status_77_ambiguous_handler', 'en')));
  assert.ok(result.includes(t('status_77_cleaner', 'en')));
  assert.ok(result.includes(t('status_77_cleaner_recovery', 'en')));
  assert.ok(result.includes(t('status_clyde_partial', 'en')));
  assert.doesNotMatch(result, /private|@everyone/);
  assert.equal(sends[1].files.length, 1);
});
