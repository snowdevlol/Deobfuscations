'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const tools = require('../src/tools');
const { t } = require('../src/i18n');
download.downloadFromUrl = async () => ({ buffer: Buffer.from('return 1'), name: 'input.lua' });
let toolFailure = null;
tools.runTool = async (_engine, _input, output) => {
  if (toolFailure) throw toolFailure;
  fs.writeFileSync(output, 'return 42\n');
  return { ambiguousHandler: true, cleanupApplied: true, sourceRecovery: true, stdout: 'private @everyone', syntax: 'lua51' };
};
const { handleMessage } = require('../src/index');

test('77 reports ambiguous handler without exposing raw logs', async () => {
  const sends = [];
  const channel = { send: async payload => { sends.push(payload); return {}; } };
  await handleMessage({ content: '.77 77Fuscator https://example.org/input.lua', attachments: { values: () => [] },
    author: { id: 'f77-review', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel,
    reply: async () => ({ channel, delete: async () => {} }) });
  assert.equal(sends.length, 1);
  const result = JSON.stringify(sends[0]);
  assert.ok(result.includes(t('status_77_ambiguous_handler', 'en')));
  assert.ok(result.includes(t('status_77_cleaner', 'en')));
  assert.ok(result.includes(t('status_77_cleaner_recovery', 'en')));
  assert.ok(result.includes(t('status_clyde_partial', 'en')));
  assert.doesNotMatch(result, /private|@everyone/);
  assert.equal(sends[0].files.length, 1);
});

test('77 failure is logged with fixed codes and no raw diagnostics', async () => {
  const sends = [], warnings = [];
  const channel = { send: async payload => { sends.push(payload); return {}; } };
  const originalWarn = console.warn;
  toolFailure = Object.assign(new Error('private source'), {
    code: 'F77_FAILED', stage: 'source', failure: 'label-scope', line: 12, column: 2,
    cause: { code: 'ENGINE_EXIT', exitCode: 2, stderr: 'secret @everyone' },
  });
  console.warn = value => warnings.push(value);
  try {
    await handleMessage({ content: '.77 https://example.org/input.lua', attachments: { values: () => [] },
      author: { id: 'f77-error-test', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel,
      reply: async () => ({ channel, delete: async () => {}, edit: async payload => { sends.push(payload); return {}; } }) });
  } finally { console.warn = originalWarn; toolFailure = null; }
  assert.deepEqual(warnings, ['[77Fuscator] stage=source reason=label-scope cause=ENGINE_EXIT exit=2 line=12 column=3']);
  assert.doesNotMatch(JSON.stringify(sends) + warnings.join(''), /private source|secret|@everyone/);
});
