'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { outputExtensionFor } = require('../src/index');
const { parseCommand } = require('../src/commands');

test('preserves Luau filenames for each deobfuscation engine', () => {
  for (const command of ['.msc', '.wrd', '.rbx', '.lob', '.rename', '.format', '.reconstruct']) {
    const { tool } = parseCommand(command);
    assert.equal(outputExtensionFor(tool, 'script.luau'), '.luau', command);
    assert.equal(outputExtensionFor(tool, 'script.lua'), '.lua', command);
  }
});
