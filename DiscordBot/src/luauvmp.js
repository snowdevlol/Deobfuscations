'use strict';
// `.mnv` is the vendored MoonVeil 1.4.5 deobfuscator and nothing else.
//
// This file used to hold a static LuauVMP worker that tried to lift the VM
// without running it. It could not name the opcodes it did not prove: whole
// ranges came back as `unhandled OP228` next to strings it could not decode, so
// a file that looked like output was not one. The upstream project
// (MoonVeil/MoonVeil, MIT, github.com/prostone4/Moonveil-1.4.5-Deobfuscator)
// recovers source by dumping the VM program under a luau hook and decompiling
// that dump. That is the only engine this command uses now; when it is not
// available the command says exactly which piece is missing instead of printing
// a partial lift under the same name.

const { runMoonVeilRuntime, availability } = require('./moonveil-engine');
const fail = code => Object.assign(new Error(code), { code });

async function runVmp(mode, inputPath, outputPath, options = {}) {
  if (mode !== 'mnv') throw fail('VMP_FAILED');
  const state = availability(options.env || process.env);
  if (!state.available) {
    const error = fail(state.reason === 'disabled' ? 'MNV_RUNTIME_DISABLED' : 'MNV_RUNTIME_UNAVAILABLE');
    error.detail = state.reason;
    throw error;
  }
  return runMoonVeilRuntime(inputPath, outputPath, options);
}

module.exports = { runVmp };
