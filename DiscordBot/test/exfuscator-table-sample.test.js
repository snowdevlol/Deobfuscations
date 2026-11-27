'use strict';
// Optional locally generated upstream wrapper; no user code is executed.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runExfuscator} = require('../src/exfuscator');

test('generated table sample reconstructs after register-key table support',
  {skip: !process.env.EXF_TABLE_SAMPLE || !process.env.EXFUSCATOR_DEPS, timeout:120000}, async t => {
    const input = process.env.EXF_TABLE_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
      '64789be080c6ef2f3f5c63cd296a46b8e5b111e7be99e67753f287600f6a5236');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-table-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const result = await runExfuscator(input, path.join(dir, 'partial.lua'), {timeoutMs:90000});
    assert.equal(result.exfSourceCandidate.status, 'partial_model_reconstructed');
    const source = fs.readFileSync(result.exfSourceCandidate.outputPath, 'utf8');
    const expected = fs.readFileSync(path.join(__dirname, '../../ExFuscator/examples/table-regression/reconstructed.lua'), 'utf8');
    assert.equal(source, expected);
  });
