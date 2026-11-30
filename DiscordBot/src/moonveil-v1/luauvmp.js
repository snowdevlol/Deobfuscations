'use strict';
// `.mnv` is the vendored MoonVeil 1.4.5 deobfuscator and nothing else.
//
// This file used to hold a static LuauVMP worker that tried to lift the VM
// without running it. It could not name the opcodes it did not prove: whole
// ranges came back as `unhandled OP228` next to strings it could not decode, so
// a file that looked like output was not one. The upstream project
// (MoonVeil/MoonVeil, MIT)
// recovers source by dumping the VM program under a luau hook and decompiling
// that dump. That is the only engine this command uses now; when it is not
// available the command says exactly which piece is missing instead of printing
// a partial lift under the same name.

const fs = require('node:fs');
const { runMoonVeilRuntime, availability } = require('../moonveil-engine');
const { versionOf } = require('../moonveil-v2/v2');
const fail = code => Object.assign(new Error(code), { code });

/**
 * Enough of the upload to name its family without reading all of it: 2.x is
 * recognised by its head (`return({`) together with how it closes, and a chunk
 * can be far larger than either window.
 */
async function familySample(inputPath) {
  let handle;
  try {
    handle = await fs.promises.open(inputPath, 'r');
    const { size } = await handle.stat();
    const span = 8192;
    const head = Buffer.alloc(Math.min(span, size));
    await handle.read(head, 0, head.length, 0);
    const tailLength = Math.min(span, size);
    const tail = Buffer.alloc(tailLength);
    if (tailLength) await handle.read(tail, 0, tailLength, Math.max(0, size - tailLength));
    return `${head.toString('latin1')}\n${tail.toString('latin1')}`;
  } catch {
    return '';
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function runVmp(mode, inputPath, outputPath, options = {}) {
  if (mode !== 'mnv' && mode !== 'mnv2') throw fail('VMP_FAILED');
  // A 2.x chunk handed to `.mnv` is answered with that, even on a host where
  // the 1.x CLI was never built: the file itself already says the command is
  // wrong, and a missing binary would send the user looking for the wrong fix.
  if (mode === 'mnv' && versionOf(await familySample(inputPath))) throw fail('MNV_V1_WRONG_FAMILY');
  const state = availability(options.env || process.env, { mode: mode === 'mnv2' ? 'v2' : 'v1' });
  if (!state.available) {
    const error = fail(state.reason === 'disabled' ? 'MNV_RUNTIME_DISABLED' : 'MNV_RUNTIME_UNAVAILABLE');
    error.detail = state.reason;
    throw error;
  }
  // `.mnv` is the 1.x dumper and `.mnv2` is the 2.x reader: two machines, two
  // commands. Each one refuses the other's files instead of failing inside it.
  return runMoonVeilRuntime(inputPath, outputPath, { ...options, mode: mode === 'mnv2' ? 'v2' : 'v1' });
}

module.exports = { runVmp };
