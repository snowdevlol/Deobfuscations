'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { userError, luraphFailureLog } = require('../src/index');

test('does not expose engine stack traces or temporary paths to Discord users', () => {
  const message = userError(Object.assign(new Error('Unhandled exception /tmp/deobfs-bot-secret'), {
    code: 'ENGINE_EXIT',
    stderr: 'Unhandled exception. System.NullReferenceException at /tmp/deobfs-bot-secret/input.lua',
  }));
  assert.match(message, /supported format/);
  assert.doesNotMatch(message, /NullReferenceException|deobfs-bot-secret|Unhandled exception/);
});

test('Luraph errors do not falsely claim input is unsupported or expose details', () => {
  const message = userError(Object.assign(new Error('secret path'), {code:'LPH_FAILED', cause:{stderr:'private source'}}));
  assert.match(message, /exact cause is unknown/);
  assert.doesNotMatch(message, /secret|private source/);
  assert.match(userError({code:'LPH_UNAVAILABLE'}), /isolation is unavailable/);
  assert.equal(luraphFailureLog({code:'LPH_FAILED',cause:{code:'ENGINE_EXIT',stderr:'private source\nLPH_ERROR=ENGINE_FAILED\n'}}), '[Luraph v15] code=LPH_FAILED stage=engine-or-runtime cause=ENGINE_EXIT');
  assert.equal(luraphFailureLog({code:'LPH_UNAVAILABLE',cause:{code:'ENGINE_EXIT',stderr:'LPH_ERROR=SETUP_FAILED\n'}}), '[Luraph v15] code=LPH_UNAVAILABLE stage=sandbox-setup cause=ENGINE_EXIT');
});

test('uses safe messages for timeouts and output size limits', () => {
  assert.match(userError(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), /timed out/);
  assert.match(userError(Object.assign(new Error('too large'), { code: 'OUTPUT_LIMIT' })), /too large/);
  assert.match(userError(Object.assign(new Error('raw parser details'), { code: 'MOONSEC_DECOMPILE_FAILED' })), /readable Lua source/);
});

test('explains when an engine output is invalid Luau and no file is attached', () => {
  const error = Object.assign(new Error('private StyLua parser detail'), { code: 'OUTPUT_SYNTAX_INVALID' });
  assert.match(userError(error, 'ar'), /not valid Luau syntax/);
  assert.match(userError(error, 'en'), /not valid Luau syntax/);
});

test('Clyde errors distinguish unrecognized input from a failed lift', () => {
  const unrecognized = userError(Object.assign(new Error('this does not look like Clyde output, so there is nothing here I know how to undo.'), { code: 'CLYDE_FAILED' }));
  assert.match(unrecognized, /did not recognize/);
  assert.doesNotMatch(unrecognized, /recognized successfully/);
  const failed = userError(Object.assign(new Error('failed [stack-max-v2, inner-vm-lift]: no dispatch'), { code: 'CLYDE_FAILED' }));
  assert.match(failed, /stack-max-v2, inner-vm-lift/);
});

test('Clyde failure detail is localized instead of hardcoded Arabic', () => {
  const detail = 'failed [stack-max-v2, inner-vm-opcode-map]: unmapped shuffled opcode 47';
  const error = Object.assign(new Error(detail), { code: 'CLYDE_FAILED' });
  for (const lang of ['en', 'ar', 'rs']) {
    const message = userError(error, lang);
    assert.match(message, /stack-max-v2, inner-vm-opcode-map/, `stage/reason lost for ${lang}`);
    assert.doesNotMatch(message, /internal error|خطأ داخلي|interne greške/i, `generic text leaked for ${lang}`);
  }
  // English users must not receive an Arabic sentence wrapper.
  assert.match(userError(error, 'en'), /^Clyde deobfuscation failed:/);
});

test('an engine that writes no output is explained, not reported as an internal error', () => {
  const error = Object.assign(new Error('engine produced no output file'), { code: 'NO_OUTPUT' });
  for (const lang of ['en', 'ar', 'rs']) {
    const message = userError(error, lang);
    assert.doesNotMatch(message, /internal error|خطأ داخلي|interne greške/i, `generic text leaked for ${lang}`);
    assert.ok(message.length > 5 && message.length < 100, `not concise for ${lang}: ${message}`);
  }
});
