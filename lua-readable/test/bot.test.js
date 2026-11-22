import {test} from 'node:test';
import assert from 'node:assert/strict';
import {forDiscord} from '../src/bot-adapter.js';
test('bot adapter returns fixed name, output data and numeric summary', async () => {
  const result=await forDiscord('local L1_1=3\nreturn L1_1');
  assert.equal(result.ok,true); assert.equal(result.file.name,'readable.lua');
  assert.ok(Buffer.isBuffer(result.file.data));
  assert.match(result.message,/^LUA_READABLE_OK (?:-?\d+)(?: -?\d+)*$/);
});
test('bot adapter never copies a secret into error messages', async () => {
  const result=await forDiscord('local SECRET_TOKEN = (');
  assert.equal(result.ok,false); assert.match(result.message,/^LUA_READABLE_ERROR PARSE_FAILED \d+ \d+$/);
  assert.doesNotMatch(result.message,/SECRET_TOKEN/); assert.equal(result.file,undefined);
});
