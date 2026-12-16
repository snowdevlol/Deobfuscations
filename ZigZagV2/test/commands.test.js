'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCommand, parseSelectionId, selectionId } = require('../src/commands');

test('recognizes the independent ZigZag command set and aliases', () => {
  assert.deepEqual(parseCommand('.deobf https://files.example/script.lua'), {
    name: 'deobf', rawName: 'deobf', args: 'https://files.example/script.lua',
  });
  assert.equal(parseCommand('.fetch https://files.example/script.lua').name, 'get');
  assert.equal(parseCommand('.deobfuscate').name, 'deobf');
  assert.equal(parseCommand('.detect sample.lua').name, 'detect');
  assert.equal(parseCommand('.dump').name, 'dump');
  assert.equal(parseCommand('ordinary chat'), null);
  assert.equal(parseCommand('.deobf', '!'), null);
});

test('selection custom IDs are bounded and map only to catalog engines', () => {
  const id = selectionId('0123456789abcdefabcd', 'prometheus');
  assert.deepEqual(parseSelectionId(id), { token: '0123456789abcdefabcd', engineId: 'prometheus' });
  assert.equal(parseSelectionId('zigzag:v2:choose:0123456789abcdefabcd:arena-env'), null);
  assert.throws(() => selectionId('not-a-token', 'prometheus'));
});
