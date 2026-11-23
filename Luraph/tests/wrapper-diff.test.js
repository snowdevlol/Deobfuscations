'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {compare, MAX_SOURCE} = require('../ConstantDumper/compare-wrappers');
const source = Buffer.from('local a = function(s) return 3 end\na("SECRET_A")');

test('compares normalized syntax but never payload or literal contents', () => {
  const formatted = Buffer.from('-- comment\n local a=function(s)\nreturn 3 end\n a("SECRET_B")');
  assert.deepEqual(compare(source, formatted).differences, []);
  assert.equal(compare(source, formatted).equal, true);
  const different = compare(source, Buffer.from('local a=function(s) return 4 end a("SECRET_B")'));
  assert.equal(different.equal, false);
  assert.equal(different.truncated, false);
  assert.ok(different.differences.some(d => d.kind === 'value'));
  assert.doesNotMatch(JSON.stringify(different), /SECRET/);
});
test('bounded comparison rejects invalid shapes and does not report equality after truncation', () => {
  for (const input of [Buffer.alloc(0), Buffer.alloc(MAX_SOURCE + 1), Buffer.from('return 1'), Buffer.from('a(1)')])
    assert.throws(() => compare(input, source), {code:'UNSUPPORTED'});
  const left = Buffer.from(Array.from({length:80}, (_,i) => `local a${i}=${i}`).join(';') + '; a("x")');
  const right = Buffer.from(Array.from({length:80}, (_,i) => `local a${i}=${i+1}`).join(';') + '; a("y")');
  const result = compare(left, right);
  assert.equal(result.equal, false);
  assert.equal(result.truncated, true);
  assert.equal(result.differences.length, 32);
});
test('pinned v1 formatting and executable mutations are distinguished', {skip:!process.env.LURAPH_V1_SAMPLE}, () => {
  const input = fs.readFileSync(process.env.LURAPH_V1_SAMPLE);
  const formatted = Buffer.from(input.toString('latin1').replace(/^--[^\n]*/, '-- different').replace('local ', 'local\n'), 'latin1');
  const changed = Buffer.from(input.toString('latin1').replace(' = 0;', ' = 1;'), 'latin1');
  assert.equal(compare(input, formatted).equal, true);
  assert.equal(compare(input, changed).equal, false);
});
test('pinned v6.3 is distinguishable from v1 and remains rejected',
  {skip:!process.env.LURAPH_V1_SAMPLE || !process.env.LURAPH_V63_SAMPLE}, () => {
    const crypto = require('node:crypto');
    const input = fs.readFileSync(process.env.LURAPH_V63_SAMPLE);
    const blob = crypto.createHash('sha1').update(`blob ${input.length}\0`).update(input).digest('hex');
    assert.equal(blob, '8cd4945f094e83d5f990e29932c42e2b56baf0f6');
    const report = compare(fs.readFileSync(process.env.LURAPH_V1_SAMPLE), input);
    assert.equal(report.equal, false);
    assert.throws(() => require('../ConstantDumper/legacy').dump(input), {code:'LURAPH_UNSUPPORTED'});
  });
