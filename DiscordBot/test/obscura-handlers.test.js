'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const { extractHandlers, summarizeHandler } = require('../src/obscura/handlers');

const PAYLOAD = path.resolve(__dirname, '../../artifacts/obscura-payload.txt');
const skip = fs.existsSync(PAYLOAD) ? false : 'sample payload not present';

test('extracts one handler per opcode and nothing else', { skip }, () => {
  const source = fs.readFileSync(PAYLOAD, 'utf8');
  const handlers = extractHandlers(source);
  assert.equal(handlers.size, 65);
  const total = [...handlers.values()].reduce((sum, text) => sum + text.length, 0);
  assert.ok(total > 20000 && total < 40000, `unexpected total ${total}`);
  for (const [opcode, text] of handlers) {
    assert.ok(text.startsWith(`lah[${opcode}]=function`), `handler ${opcode} starts oddly`);
    assert.ok(text.endsWith('end'), `handler ${opcode} is unterminated`);
  }
});

test('handler summaries stay within the stack discipline', { skip }, () => {
  const handlers = extractHandlers(fs.readFileSync(PAYLOAD, 'utf8'));
  const rows = [...handlers].map(([opcode, text]) => ({ opcode, ...summarizeHandler(text) }));
  // Every handler ends by chaining to the next instruction.
  for (const row of rows) {
    assert.ok(row.bytes < 2000, `handler ${row.opcode} suspiciously large`);
    assert.ok(row.pushes >= 0 && row.pops >= 0);
  }
  const constantOps = rows.filter(row => row.markers.includes('constant-pool'));
  assert.ok(constantOps.length >= 2, 'constant pool handlers missing');
});

test('the scanner ignores block keywords inside strings and comments', () => {
  const source = 'lah[7]=function(a)local s="end end if" -- end\nreturn s end lah[8]=function()return 1 end';
  const handlers = extractHandlers(source);
  assert.equal(handlers.size, 2);
  assert.equal(handlers.get(7), 'lah[7]=function(a)local s="end end if" -- end\nreturn s end');
  assert.equal(handlers.get(8), 'lah[8]=function()return 1 end');
});
