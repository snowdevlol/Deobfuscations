import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
test('parse Lua statically and classify common inputs', () => {
  assert.equal(parse('local L0_1 = 1\nreturn L0_1').family, 'unluac');
  assert.equal(parse('local r1 = 1\nreturn r1').family, 'exfuscator');
  assert.equal(parse('local n = 1\nreturn n').family, 'lua');
});
test('parse failure contains only fixed code and position', () => {
  assert.deepEqual(parse('local private_secret = ('),{ok:false,code:'PARSE_FAILED',diagnostics:{line:1,column:24}});
});
