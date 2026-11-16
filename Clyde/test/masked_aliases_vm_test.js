'use strict';

// Regression tests for Maximum-V2 alias discovery. Both gaps below caused the
// whole sample to be reported as an unsupported VM ("alias discovery
// incomplete" / "unmapped shuffled opcode N") while the handlers were in fact
// fully registered and liftable.
const assert = require('assert');
const test = require('node:test');
const path = require('path');
const fs = require('fs');
const c = require('../clyde_static_deob.js');

const FIXTURE = path.join(__dirname, 'fixtures', 'stack-v2-attached-maximum.lua');
const core = () => c.peelCipher(c.peelNested(c.peelStub(fs.readFileSync(FIXTURE, 'utf8')).inner).inner).inner;

test('vmAliases resolves a bit32-masked stack push helper', () => {
  const aliases = c.vmAliases(core());
  // This build writes `top = top + band(1, 0xFF)` instead of `top = top + 1`,
  // and the band alias itself is an escaped global lookup.
  assert.equal(aliases.push, '_0l1t');
  assert.equal(aliases.top, '_l_0la');
  assert.equal(aliases.stack, '_1___9');
  assert.ok(aliases.pop && aliases.getL && aliases.setL && aliases.resK);
});

test('handler mapping no longer stops at "alias discovery incomplete"', () => {
  const content = core();
  const { extractHandlers } = require('../clyde/inner_vm/handlers.js');
  const extracted = extractHandlers(content, c.bodyFrom);
  assert.ok(extracted.ok, extracted.reason);
  const mapped = c.mapBodies(extracted.bodies, content);
  assert.equal(mapped.err, undefined, mapped.err);
  assert.ok(Object.keys(mapped.shufMap).length >= 40,
    `only ${Object.keys(mapped.shufMap).length} handlers mapped`);
});

test('opcode-map failures report handler coverage, not just an opcode number', () => {
  const content = core();
  // Drop one handler so the bytecode references an opcode the map cannot know.
  const crippled = content.replace(/_OI0Ij\[_l_O7x\(47,_I_O2p\)\]=/, '_OI0Ij[_l_O7x(400,_I_O2p)]=');
  assert.notStrictEqual(crippled, content, 'fixture shape changed; update the corruption');
  const result = c.liftMaskedCore(crippled);
  assert.equal(result.ok, false);
  assert.equal(result.stage, 'inner-vm-opcode-map');
  assert.match(result.reason, /unmapped shuffled opcode \d+/);
  assert.match(result.reason, /\(\d+\/\d+ handlers mapped\)$/,
    `coverage missing from: ${result.reason}`);
});

test('the unmodified fixture still lifts to Luau and validates', () => {
  const result = c.deobfuscateClyde(fs.readFileSync(FIXTURE, 'utf8'));
  assert.ok(result.success, result.error);
  assert.equal(result.stats.mode, 'stack-max-inner-static');
});
