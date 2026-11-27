'use strict';
// Optional static regression: the upstream wrapper is generated locally and
// is not distributed here because the upstream repository has no license.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runExfuscator} = require('../src/exfuscator');

test('generated ExFuscator sample passes MOD and stops safely at unknown opcode',
  {skip: !process.env.EXF_GENERATED_SAMPLE || !process.env.EXFUSCATOR_DEPS, timeout:120000}, async t => {
    const input = process.env.EXF_GENERATED_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
      '432a1aefc62454a10b979d69f8d796af6f3b5ca5961e3db44a3301a3685c70fc');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-generated-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const out = path.join(dir, 'partial.lua');
    const result = await runExfuscator(input, out, {timeoutMs:90000});
    assert.equal(result.exfSourceCandidate.status, 'unavailable');
    assert.deepEqual(result.exfSourceCandidate.fallback, {stage:'RECONSTRUCTION', prototype:0, instruction:39});
    assert.equal(result.exfSourceCandidate.hasPrefix, true);
    const source = fs.readFileSync(`${out}.source.lua`, 'utf8');
    assert.match(source, /arithmetic_33 % 749/);
    assert.match(source, /UNRESOLVED: incomplete source prefix; do not execute/);
    assert.match(fs.readFileSync(out, 'utf8'), /UNRESOLVED_INSTRUCTION\(209, 39\)/);
  });
