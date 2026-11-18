'use strict';
// Parses the pinned original as data; never executes the source or payload.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const luaparse = require('luaparse');

test('pinned v1.6.2 wrapper has no POW NOT or LEN dispatch cases', { skip: !process.env.HERCULES_0122_SAMPLE }, () => {
  const bytes = fs.readFileSync(process.env.HERCULES_0122_SAMPLE);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), '8e63a2c4aba12de1814ed75853b30f73622796cc4add60fa5af1dd06901db509');
  const ast = luaparse.parse(bytes.toString('utf8'), { luaVersion: '5.3' });
  const dispatches = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'IfStatement' && node.clauses.length >= 30) dispatches.push(node);
    for (const value of Object.values(node)) if (value && typeof value === 'object') {
      for (const child of Array.isArray(value) ? value : [value]) visit(child);
    }
  }
  visit(ast);
  assert.equal(dispatches.length, 1);
  const values = dispatches[0].clauses.map(c => c.condition).filter(c => c?.type === 'BinaryExpression' && c.operator === '==' && c.left?.type === 'Identifier' && c.right?.type === 'NumericLiteral');
  assert.equal(values.length, dispatches[0].clauses.length);
  assert.equal(new Set(values.map(c => c.left.name)).size, 1);
  const ops = new Set(values.map(c => c.right.value));
  for (const n of [0, 12, 16, 18, 21, 30, 35]) assert.ok(ops.has(n));
  for (const n of [17, 19, 20]) assert.ok(!ops.has(n));
});
