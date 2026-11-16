'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { outputExtensionFor, userError, detectEngine } = require('../src/index');
const { parseCommand } = require('../src/commands');

test('preserves Luau filenames for each deobfuscation engine', () => {
  for (const command of ['.deobf', '.msc', '.ms3', '.ms2', '.clyd', '.rbx', '.rename', '.format', '.reconstruct']) {
    const { tool } = parseCommand(command);
    assert.equal(outputExtensionFor(tool, 'script.luau'), '.luau', command);
    assert.equal(outputExtensionFor(tool, 'script.lua'), '.lua', command);
  }
});

test('.dump always emits .luau because it generates Luau, not a copy of the input', () => {
  const { tool } = parseCommand('.dump');
  assert.equal(outputExtensionFor(tool, 'script.lua'), '.luau');
  assert.equal(outputExtensionFor(tool, 'script.luau'), '.luau');
});

test('explains that unsupported MoonSec V2 formats are not fully supported', () => {
  const error = Object.assign(new Error('decoder failed'), { code: 'MOONSEC_V2_FAILED' });
  assert.match(userError(error), /بعض صيغ V2 غير مدعومة حاليًا/);
});

