'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { userError } = require('../src/index');

test('does not expose engine stack traces or temporary paths to Discord users', () => {
  const message = userError(Object.assign(new Error('Unhandled exception /tmp/deobfs-bot-secret'), {
    code: 'ENGINE_EXIT',
    stderr: 'Unhandled exception. System.NullReferenceException at /tmp/deobfs-bot-secret/input.lua',
  }));
  assert.match(message, /صيغة مدعومة/);
  assert.doesNotMatch(message, /NullReferenceException|deobfs-bot-secret|Unhandled exception/);
});

test('uses safe messages for timeouts and output size limits', () => {
  assert.match(userError(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), /انتهت مهلة/);
  assert.match(userError(Object.assign(new Error('too large'), { code: 'OUTPUT_LIMIT' })), /حد الرفع/);
  assert.match(userError(Object.assign(new Error('raw parser details'), { code: 'MOONSEC_DECOMPILE_FAILED' })), /مصدر Lua مقروء/);
});
