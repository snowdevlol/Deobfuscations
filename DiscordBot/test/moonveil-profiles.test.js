'use strict';

// A rule table belongs to the build it was measured on.
//
// 2.x opcode numbers are drawn per build, and the numbers of two builds overlap
// by accident: 2.0.12-beta uses 16, 48, 62, 70, 73, 83, 96, 109, 126 and 216,
// and 2.0.5-beta's table calls 48 FORLOOP, 70 JUMP and 216 CLOSE — none of which
// is what 2.0.12 does with them. Applying the table anyway produces a chunk that
// runs and behaves differently, so the version is detected and the table chosen,
// or the lift refuses.
//
// An unbannered machine is the interesting case: the flattening rewrites the
// banner, so a delivered 2.0.5 chunk honestly says only `2.x`. That one is
// identified by its shape — every successor a literal, nothing computed — which
// is the property that made its table walkable in the first place.

const test = require('node:test');
const os = require('node:os');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { profileOf, tableFor, forSource, routesByArithmetic, BUILDS, OPS_2_0_5 } = require('../src/moonveil-v2/profiles');
const { liftWithReport } = require('../src/moonveil-v2/emit');
const engine = require('../src/moonveil-engine');

const samples = path.join(__dirname, '..', '..', 'MoonVeil', 'samples');
const build12 = path.join(samples, '2.0.12-beta-2b82cbb0937dffba.upload.lua');
const build05 = path.join(samples, '2.0.5-beta-d08ee75a.deob.lua');
const LUAU = process.env.LUAU_BIN || 'luau';
const hasLuau = !spawnSync(LUAU, ['--version'], { encoding: 'utf8', timeout: 10000 }).error;

/** The smallest program the emitter will look at: one instruction, one opcode. */
function programWith(opcode) {
  return {
    bodies: new Map(),
    instructions: [{ body: 'g1', index: 1, opcode, shape: 134, operands: {}, args: [1, 2], registers: new Map() }],
  };
}

test('a table is looked up by exact build, never by nearest match', () => {
  assert.equal(profileOf('2.0.5-beta').complete, true);
  assert.equal(profileOf('2.0.12-beta').complete, false);
  assert.equal(profileOf('2.0.5'), null, 'a family is not a build');
  assert.equal(profileOf('2.1.0-beta'), null);
  assert.equal(profileOf(''), null);
  assert.equal(profileOf(null), null);
  assert.equal(profileOf(undefined), null);
});

test('a build with no complete table is refused, whatever its opcodes are', () => {
  // 2.0.12 knows seven names and has no emitter rule: that is not a table.
  assert.deepEqual(BUILDS['2.0.12-beta'].ops, {});
  assert.throws(() => tableFor('2.0.12-beta', [48, 216]), error => {
    assert.equal(error.code, 'LIFT_VERSION_INCOMPLETE');
    assert.equal(error.detail, '2.0.12-beta');
    // The opcode named is one this program actually dispatches.
    assert.equal(error.opcode, 48);
    assert.match(error.message, /2\.0\.12-beta/);
    assert.match(error.message, /seven action bodies/);
    return true;
  });
  assert.throws(() => tableFor('2.1.0-beta', [1]), error => {
    assert.equal(error.code, 'LIFT_VERSION_UNMEASURED');
    assert.equal(error.detail, '2.1.0-beta');
    return true;
  });
  assert.equal(tableFor('2.0.5-beta'), OPS_2_0_5);
});

test('opcode 48 is FORLOOP in one build and not in the other: the collision is refused', () => {
  // Without a version there is nothing to choose by, and the default table says
  // FORLOOP. That is exactly the answer a 2.0.12 chunk must not be given.
  const withoutVersion = liftWithReport(programWith(48));
  assert.equal(typeof withoutVersion.source, 'string');
  // With the version, the same program is refused instead of mis-emitted.
  assert.throws(() => liftWithReport(programWith(48), { version: '2.0.12-beta' }), error => {
    assert.equal(error.code, 'LIFT_VERSION_INCOMPLETE');
    assert.equal(error.opcode, 48);
    return true;
  });
  assert.throws(() => liftWithReport(programWith(48), { version: '2.0.9-beta' }), error => {
    assert.equal(error.code, 'LIFT_VERSION_UNMEASURED');
    return true;
  });
});

test('the banner decides, and an unbannered machine is decided by its shape', { skip: !hasLuau || !fs.existsSync(build05) || !fs.existsSync(build12) }, () => {
  const source05 = fs.readFileSync(build05, 'utf8');
  const source12 = fs.readFileSync(build12, 'utf8');
  // The delivered 2.0.5 chunk has no banner left; its successors are literals.
  assert.equal(require('../src/moonveil-v2/v2').versionOf(source05), '2.x');
  assert.equal(routesByArithmetic(source05), false);
  const detected05 = forSource(source05);
  assert.equal(detected05.version, '2.0.5-beta');
  assert.equal(detected05.profile.complete, true);
  assert.match(detected05.evidence, /literal successors/);
  // The 2.0.12 upload names itself, and computes every successor.
  assert.equal(routesByArithmetic(source12), true);
  const detected12 = forSource(source12);
  assert.equal(detected12.version, '2.0.12-beta');
  assert.equal(detected12.profile.complete, false);
  assert.equal(detected12.evidence, 'banner');
});

test('the engine lifts the build it has a table for and refuses the next one by name', { skip: !hasLuau || !fs.existsSync(build05) || !fs.existsSync(build12) }, () => {
  const lifted = engine.tryLift(fs.readFileSync(build05, 'utf8'), {});
  assert.equal(typeof lifted.source, 'string');
  assert.match(lifted.source, /print/);

  const refused = engine.tryLift(fs.readFileSync(build12, 'utf8'), {});
  assert.equal(refused.source, null);
  assert.equal(refused.refused.code, 'LIFT_VERSION_INCOMPLETE');
  assert.equal(refused.refused.opcode, 83, 'the opcode that costs the most, named');
  assert.equal(refused.refused.read.opcodes, 25);
  assert.equal(refused.refused.read.unnamed, 25, 'no rule in this build, so all of them');
});

test('the upload\'s version wins over the candidate text', { skip: !hasLuau || !fs.existsSync(build05) }, () => {
  // The passes hand the same program in several spellings, and every spelling of
  // this one lost the banner. The upload's version is the one that decides.
  const lifted = engine.tryLift(fs.readFileSync(build05, 'utf8'), { version: '2.0.5-beta' });
  assert.equal(typeof lifted.source, 'string');
  const refused = engine.tryLift(fs.readFileSync(build05, 'utf8'), { version: '2.0.12-beta' });
  assert.equal(refused.source, null);
  assert.equal(refused.refused.code, 'LIFT_VERSION_INCOMPLETE');
});

// The build that works stays exactly where it is.
//
// Everything above is about keeping tables apart; this is the other half of that
// promise — the separation must not move the build that already delivers. The
// expected text is what `.mnv2` wrote before any of this existed, byte for byte,
// so a change that spills out of 2.0.12 and into 2.0.5 fails here instead of in
// someone's hands.
const DELIVERED_2_0_5 = [
  'for i = 1, 10 do',
  '    print(i)',
  'end',
  '',
  'for index, value in pairs({ "h", "e", "l", "l", "o" }) do',
  '    print(index, value)',
  'end',
  '',
  'print("hello world!")',
  '',
].join('\n');

test('2.0.5 still delivers the same nine lines, byte for byte', { skip: !hasLuau || !fs.existsSync(build05) }, async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-pin-'));
  try {
    const output = path.join(dir, 'out.lua');
    await engine.runMoonVeilRuntime(build05, output, {
      mode: 'v2',
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: LUAU },
      tmpDir: dir,
      timeoutMs: 180000,
    });
    const written = await fs.promises.readFile(output, 'utf8');
    assert.equal(written, DELIVERED_2_0_5);
    assert.equal(Buffer.byteLength(written), 144);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});
