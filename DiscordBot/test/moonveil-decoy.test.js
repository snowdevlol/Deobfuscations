'use strict';
// A MoonVeil build can be a decoy: it prints a watermark and nothing else, and no
// reader will ever get a program out of it. These tests hold the reply to that:
// the watermark is read off the upload's own run, and what the person is told is
// what the file did, not a promise about a reader update.
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const eng = require('../src/moonveil-engine');
const { decoyBannerOf } = eng;
const { userError } = require('../src/index');

const STUB = 'hi, this is skid vm no antitamper/safeEnv\n~ brought to you by discord.gg/25ms ~\n';

test('a run that prints the watermark is a decoy, and the head is kept', () => {
  assert.strictEqual(decoyBannerOf({ out: STUB }), 'hi, this is skid vm no antitamper/safeEnv');
  assert.strictEqual(
    decoyBannerOf({ out: 'hi this is CFF with full settings\n~ brought to you by discord.gg/25ms ~\n' }),
    'hi this is CFF with full settings',
  );
});

test('a real program is not a decoy, whatever it prints', () => {
  assert.strictEqual(decoyBannerOf({ out: 'hello from a real script\n' }), null);
  assert.strictEqual(decoyBannerOf({ out: '' }), null);
  assert.strictEqual(decoyBannerOf(null), null);
  // The mark alone is not enough: a file that merely mentions it in passing is
  // not the stub, and refusing it would be refusing a program over a string.
  assert.strictEqual(decoyBannerOf({ out: 'see discord.gg/25ms\n' }), null);
});

test('the reply quotes the banner and does not blame the reader', () => {
  const text = userError({ code: 'MNV_DECOY_OUTPUT', detail: '2.1.0', banner: 'hi, this is skid vm' }, 'en');
  assert.ok(text.includes('2.1.0'), 'names the build the file claims');
  assert.ok(text.includes('hi, this is skid vm'), 'quotes what the upload printed');
  assert.ok(!/gap in the reader/i.test(text), 'a decoy is not a reader gap');
  assert.ok(/decoy banner/i.test(text));
});

test('a decoy refusal without a banner still reads', () => {
  const text = userError({ code: 'MNV_DECOY_OUTPUT', detail: '2.x' }, 'en');
  assert.ok(text.includes('a decoy banner'));
});

// The wiring, not just the wording: the 2.x pass runs the upload once, and that
// run's own output is what decides the refusal. A fake interpreter stands in for
// luau so the test says nothing about the samples it was measured on.
function withFakeInterpreter(lines, run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mnv-decoy-wire-'));
  const binary = path.join(dir, 'fake-luau');
  fs.writeFileSync(binary, `#!/bin/sh\n${lines.map(line => `echo "${line}"`).join('\n')}\nexit 0\n`, { mode: 0o755 });
  const v2 = require('../src/moonveil-v2/v2');
  const original = v2.deobfuscate2;
  v2.deobfuscate2 = async source => ({ code: source, inlined: 0 });
  return Promise.resolve()
    .then(() => run({ dir, binary }))
    .finally(() => {
      v2.deobfuscate2 = original;
      fs.rmSync(dir, { recursive: true, force: true });
    });
}

test('the 2.x pass refuses an upload whose own run prints the watermark', async () => {
  const previous = process.env.MOONVEIL_CS_ENABLED;
  process.env.MOONVEIL_CS_ENABLED = '1';
  try {
    await withFakeInterpreter(
      ['hi, this is skid vm no antitamper/safeEnv', '~ brought to you by discord.gg/25ms ~'],
      async ({ dir, binary }) => {
        await assert.rejects(
          eng.runConstantsPass(Buffer.from('-- MoonVeil 2.1.0 [x]\nreturn 1'), path.join(dir, 'o.lua'), '2.1.0', {
            luau: binary, requested: 'v2', tmpDir: dir, timeoutMs: 20000,
          }),
          error => {
            assert.strictEqual(error.code, 'MNV_DECOY_OUTPUT');
            assert.strictEqual(error.banner, 'hi, this is skid vm no antitamper/safeEnv');
            return true;
          },
        );
      },
    );
  } finally {
    if (previous === undefined) delete process.env.MOONVEIL_CS_ENABLED;
    else process.env.MOONVEIL_CS_ENABLED = previous;
  }
});

test('a quiet run is not called a decoy', async () => {
  const previous = process.env.MOONVEIL_CS_ENABLED;
  process.env.MOONVEIL_CS_ENABLED = '1';
  try {
    await withFakeInterpreter(['nothing to say'], async ({ dir, binary }) => {
      await assert.rejects(
        eng.runConstantsPass(Buffer.from('-- MoonVeil 2.1.0 [x]\nreturn 1'), path.join(dir, 'o.lua'), '2.1.0', {
          luau: binary, requested: 'v2', tmpDir: dir, timeoutMs: 20000,
        }),
        error => {
          assert.notStrictEqual(error.code, 'MNV_DECOY_OUTPUT');
          return true;
        },
      );
    });
  } finally {
    if (previous === undefined) delete process.env.MOONVEIL_CS_ENABLED;
    else process.env.MOONVEIL_CS_ENABLED = previous;
  }
});
