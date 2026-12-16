'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../src/config');

test('configuration defaults to safe mode and caps size/process limits', () => {
  assert.equal(config.helpers.parseBoolean(undefined, true), true);
  assert.equal(process.env.SAFE_MODE, config.safeMode ? '1' : '0');
  assert.equal(config.maxInputBytes, 4 * 1024 * 1024);
  assert.equal(config.helpers.boundedInteger('999999999', 10, 1, 100), 100);
  assert.deepEqual(config.helpers.parseEnvLine('TOKEN="a b"'), ['TOKEN', 'a b']);
});
