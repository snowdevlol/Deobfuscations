'use strict';
// Optional locally generated upstream wrapper; this test never executes it.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runExfuscator} = require('../src/exfuscator');

test('generated lookup-alias sample reconstructs through bot sandbox',
  {skip: !process.env.EXF_LOOKUP_SAMPLE || !process.env.EXFUSCATOR_DEPS, timeout:120000}, async t => {
    const input = process.env.EXF_LOOKUP_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
      '6d25bec388a5951deff43bb4cc10484ac79cb4f85fdf9bde399de275c1fa4a0e');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-lookup-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const result = await runExfuscator(input, path.join(dir, 'partial.lua'), {timeoutMs:90000});
    assert.equal(result.exfSourceCandidate.status, 'partial_model_reconstructed');
    const source = fs.readFileSync(result.exfSourceCandidate.outputPath, 'utf8');
    const expected = fs.readFileSync(path.join(__dirname, '../../ExFuscator/examples/lookup-alias-regression/reconstructed.lua'), 'utf8');
    assert.equal(source, expected);
  });
