'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { assessReconstruction, chooseSafeOutput } = require('../quality');

test('falls back to the rewritten source when reconstruction has unknown VM operations', () => {
  const result = chooseSafeOutput(
    'local function main()\n  do end\n  do end\n  return main()\nend\nreturn main()\n',
    'local state = 1\nreturn state\n',
    { usedMap: { 17: 'UNKNOWN' }, cfg: { jmps: 10, removed: 5 } },
  );
  assert.equal(result.mode, 'source-fallback');
  assert.match(result.assessment.reasons.join(','), /unknown-opcodes/);
  assert.equal(result.source, 'local state = 1\nreturn state\n');
});

test('keeps a parseable reconstruction when no unsafe signal is present', () => {
  const result = chooseSafeOutput(
    'local function main()\n  print("ok")\nend\nreturn main()\n',
    'local state = 1\nreturn state\n',
    { usedMap: { 17: 'CALL' }, cfg: { jmps: 0, removed: 0 } },
  );
  assert.equal(result.mode, 'reconstructed');
  assert.equal(result.assessment.safe, true);
});

test('reports aggressive jump removal as a quality risk', () => {
  const assessment = assessReconstruction('local function main()\nend\nreturn main()\n', {
    usedMap: {},
    cfg: { jmps: 10, removed: 6 },
    rewrittenSource: 'local state = 1\nreturn state\n',
  });
  assert.match(assessment.reasons.join(','), /aggressive-jump-removal/);
});

test('uses the selected reconstruction CFG ratio instead of total removed instructions', () => {
  const assessment = assessReconstruction('local function main()\n  print("ok")\nend\nreturn main()\n', {
    usedMap: { 1: 'TEST', 2: 'JMP', 3: 'CALL' },
    cfg: { jmps: 3, removed: 1, scope: 'reconstructed-prototype' },
    rewrittenSource: 'local state = 1\nreturn state\n',
  });
  assert.equal(assessment.removalRatio, 1 / 3);
  assert.equal(assessment.safe, true);
  assert.doesNotMatch(assessment.reasons.join(','), /aggressive-jump-removal/);
});
