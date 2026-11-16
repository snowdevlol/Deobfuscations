'use strict';

// Maximum-V2 builds mirror their masked handler table onto `key+128` from
// inside the VM itself:
//
//   for _ak=0,127 do
//     local _xk = bxor(_ak, mask)
//     if htab[_xk] then htab[_xk+128] = htab[_xk] end
//   end
//
// Bytecode handed to the interpreter may therefore carry either spelling of an
// opcode we already resolved. Without the mirror entry the lift dies with
// "unmapped shuffled opcode N" even though every handler was mapped, and the
// whole sample is reported as an opcode-map failure.
const assert = require('assert');
const test = require('node:test');
const path = require('path');
const fs = require('fs');
const c = require('../clyde_static_deob.js');

const MIRROR_LOOP = 'for _ak=0,127 do local _xk=bit32.bxor(_ak,_I_O2p) if _OI0Ij[_xk] then _OI0Ij[_xk+128]=_OI0Ij[_xk] end end';

test('mirror entries are added when the VM mirrors the handler table', () => {
  const shufMap = { 5: 11, 6: 36, 30: 37 };
  c.mirrorAliasEntries(shufMap, `local _OI0Ij={} ${MIRROR_LOOP}`);
  assert.deepStrictEqual(shufMap, { 5: 11, 6: 36, 30: 37, 133: 11, 134: 36, 158: 37 });
});

test('no mirror entries are invented when the mirror loop is absent', () => {
  const shufMap = { 5: 11, 6: 36 };
  c.mirrorAliasEntries(shufMap, 'local _OI0Ij={} local x=1');
  assert.deepStrictEqual(shufMap, { 5: 11, 6: 36 });
});

test('mirror widening is idempotent and never double-shifts', () => {
  const shufMap = { 5: 11 };
  c.mirrorAliasEntries(shufMap, MIRROR_LOOP);
  c.mirrorAliasEntries(shufMap, MIRROR_LOOP);
  assert.deepStrictEqual(shufMap, { 5: 11, 133: 11 });
});

test('a real Maximum-V2 fixture keeps lifting, and its VM does mirror the table', () => {
  const src = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-attached-maximum.lua'), 'utf8');
  const core = c.peelCipher(c.peelNested(c.peelStub(src).inner).inner).inner;
  assert.ok(/for\s+\w+\s*=\s*0\s*,\s*127\s+do[\s\S]{0,300}?\+\s*128\s*\]\s*=/.test(core),
    'fixture no longer contains the +128 mirror loop; the widening heuristic needs review');
  const result = c.liftMaskedCore(core);
  assert.ok(result.ok, `${result.stage}: ${result.reason}`);
  assert.ok(result.output.length > 0);
});
