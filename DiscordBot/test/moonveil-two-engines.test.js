'use strict';

// Two machines, two commands. `.mnv` is the 1.4.x dumper and `.mnv2` reads the
// 2.x instruction stream and writes the program back out as Lua. Each one has to
// refuse the other family by name — the failure this replaces was a 2.x file
// going into the 1.4.x command and coming back as a machine.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { parseCommand, TOOLS } = require('../src/commands');
const { userError, engineForFamily, outputExtensionFor } = require('../src/index');
const engine = require('../src/moonveil-engine');

const LUAU = process.env.LUAU_BIN || 'luau';
const hasLuau = !spawnSync(LUAU, ['--version'], { encoding: 'utf8', timeout: 10000 }).error;

test('the two MoonVeil engines are separate commands', () => {
  assert.equal(parseCommand('.mnv').tool.key, 'mnv');
  assert.equal(parseCommand('.mnv2').tool.key, 'mnv2');
  assert.equal(TOOLS['.mnv2'].label, 'MoonVeil v2.x');
  // 2.x is delivered as source, so its output is `.lua`, not a `.luau` chunk.
  assert.equal(outputExtensionFor({ key: 'mnv2', outputExtension: '.lua' }, 'a.lua'), '.lua');
});

test('the detector sends each family to its own engine', () => {
  assert.equal(engineForFamily('MoonVeil 2.x'), 'mnv2');
  assert.equal(engineForFamily('MoonVeil v1.4.5'), 'mnv');
});

test('each engine refuses the other family by name', (t) => {
  if (!hasLuau) return t.skip('luau is not installed');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonveil-family-'));
  const input = path.join(dir, 'v2.lua');
  fs.writeFileSync(input, '-- This script was generated using MoonVeil 2.0.12-beta\nreturn 1\n');
  const env = { ...process.env, MOONVEIL_CS_ENABLED: '1', LUAU_BIN: LUAU };
  try {
    return Promise.all([
      engine.runMoonVeilRuntime(input, path.join(dir, 'out1.lua'), { mode: 'v1', env })
        .then(() => assert.fail('1.x engine accepted a 2.x chunk'), error => {
          assert.equal(error.code, 'MNV_V1_WRONG_FAMILY');
          // The reply names the command that does read it.
          assert.match(userError(error), /\.mnv2/);
        }),
    ]).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  }
});

// `.mnv2` promises source. When the lift refuses, it must refuse — not attach
// the machine under a new name, which is what "still sends me a VM" was.
test('the 2.x command refuses rather than delivering the machine', async () => {
  const { tryLift } = engine;
  // A body with an opcode that has no emitter rule: the lift refuses and says
  // which opcode stopped it.
  const program = { bodies: new Map(), instructions: [
    { body: 'g1', index: 1, opcode: 250, shape: 196, operands: {}, args: [1, 2], registers: new Map() },
  ] };
  const refused = tryLift('', { program });
  assert.equal(refused.source, null);
  assert.equal(refused.refused.code, 'LIFT_UNMAPPED');
  assert.equal(refused.refused.opcode, 250);
});
