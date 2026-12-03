'use strict';

const assert = require('node:assert');
const { test } = require('node:test');

const { analyseLuraph, renderStaticReport } = require('../src/luraph-static');

const HEAD = '-- This file was protected using Luraph Obfuscator v';
const tail = ' [https://lura.ph/]\n\nreturn setmetatable({}, {__index = function() return 1 end})\n';

test('a v15 banner is read as version 15.0 and reported as unsupported', () => {
  const analysis = analyseLuraph(`${HEAD}15.0${tail}`);
  assert.equal(analysis.version, '15.0');
  assert.equal(analysis.supported, false);
  const report = renderStaticReport(analysis);
  assert.match(report, /version {4}: 15\.0/);
  assert.match(report, /supported {2}: no — this pass reads 14\.3 and 14\.7/);
});

test('a 14.7 banner is still reported as supported', () => {
  const analysis = analyseLuraph(`${HEAD}14.7${tail}`);
  assert.equal(analysis.version, '14.7');
  assert.equal(analysis.supported, true);
  assert.match(renderStaticReport(analysis), /supported {2}: yes \(14\.3 \/ 14\.7\)/);
});

test('a three-part version keeps all of it', () => {
  assert.equal(analyseLuraph(`${HEAD}14.3.2${tail}`).version, '14.3.2');
  assert.equal(analyseLuraph(`${HEAD}14.3.2${tail}`).supported, true);
});

test('no banner is still reported as unrecognised, not as unsupported', () => {
  const analysis = analyseLuraph('return 1\n');
  assert.equal(analysis.version, null);
  assert.equal(analysis.supported, false);
  assert.match(renderStaticReport(analysis), /version {4}: unrecognised banner/);
});
