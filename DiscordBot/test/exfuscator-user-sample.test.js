'use strict';
// Optional private regression: pass EXF_USER_SAMPLE rather than distributing it.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runExfuscator} = require('../src/exfuscator');

test('user sample progresses through resolver and GCALL but fails closed at opcode 164',
  {skip: !process.env.EXF_USER_SAMPLE || !process.env.EXFUSCATOR_DEPS, timeout:120000}, async t => {
    const input = process.env.EXF_USER_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
      'a15d4f4e090c18906ef0b8e3b6a4b62925867cb385eff4491071bb3c3a0085ea');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exf-user-regression-'));
    t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
    const out = path.join(dir, 'partial.lua');
    const result = await runExfuscator(input, out, {timeoutMs:90000});
    assert.equal(result.exfSourceCandidate.status, 'unavailable');
    assert.deepEqual(result.exfSourceCandidate.fallback, {stage:'RECONSTRUCTION', prototype:0, instruction:450});
    assert.equal(result.exfSourceCandidate.hasPrefix, true);
    assert.equal(result.exfSourceCandidate.hypothesisStop, 422);
    const text = fs.readFileSync(out, 'utf8');
    assert.match(text, /error\("UNRESOLVED: runtime guards and environment have not been recovered"\)/);
    assert.match(text, /local method_4/);
    assert.match(text, /__exf_reconstructed_prefix\(environment, resolve_global\)/);
    assert.match(text, /UNRESOLVED_INSTRUCTION\(164, 450\)/);
    assert.match(text, /HYPOTHESIS ONLY: pc 450 opcode 164/);
    assert.match(text, /HYPOTHESIS ONLY: r42 assumed initially nil/);
    assert.match(text, /stopped before entry instruction 422/);
    const report = JSON.parse(fs.readFileSync(`${out}.analysis.json`, 'utf8'));
    assert.equal(report.reconstruction_failure.instruction, 450);
    assert.equal(report.hypothesis_preview.stopped_before, 422);
    assert.equal(report.hypothesis_preview.failure.reason, 'unsupported reachable operation 194');
    assert.equal(report.hypothesis_preview.assumptions[0].assumed_initial_nil, true);
    const next = report.decoded_cfg.guarded_nop_checks.find(x => x.prototype === 0 && x.instruction === 422);
    assert.equal(next.classification, 'UNRESOLVED');
    assert.deepEqual(next.conditional_not_observation.false_guards,
      [{left:1490052,right:6473935},{left:1444086,right:2465681}]);
    assert.equal(next.conditional_not_observation.destination, 40);
    assert.equal(next.conditional_not_observation.source, 39);
    const check = report.decoded_cfg.guarded_nop_checks.find(x => x.prototype === 0 && x.instruction === 450);
    assert.equal(check.classification, 'UNRESOLVED');
    assert.equal(check.conditional_copy_observation.conditional_candidate, 'same-register copy');
    assert.equal(check.conditional_copy_observation.guard_left, 9012204);
    assert.equal(check.conditional_copy_observation.guard_right, 1820787);
    assert.match(check.conditional_copy_observation.caveat, /not a NOP or rewrite/);
  });
