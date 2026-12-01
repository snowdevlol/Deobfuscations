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

// The four answers a fallback may speak to: "no interpreter here", "the runtime
// is switched off", and the two ways the reader itself comes back empty. A
// malformed input, a size limit or a delivery failure are not among them —
// another tool cannot turn those into a reading, and answering anyway would hide
// the real problem.
//
// `MNV_RUNTIME_DISABLED` is included on purpose. MOONVEIL_CS_ENABLED decides
// whether submitted scripts may be *executed*; the fallback executes nothing, it
// runs two static analyzers, and it has its own flag. Leaving the runtime off is
// not a reason to withhold a static reading.
const ANSWERABLE = new Set(['MNV_RUNTIME_UNAVAILABLE', 'MNV_RUNTIME_DISABLED', 'MNV_V2_NOT_READ', 'MNV_V2_NOT_LIFTED']);

/**
 * Ask the vendored third-party tools when this bot's own reader comes back with
 * nothing. The result is an inspection, never a deobfuscation: it is flagged so
 * the reply and the attachment say who produced it, and the original refusal is
 * kept when the fallback has nothing either — "the runtime is missing" is a
 * better sentence than "no tool claimed this build".
 */
async function fallback(error, inputPath, outputPath, options, env) {
  if (!ANSWERABLE.has(error?.code)) throw error;
  const external = require('../moonveil-v2/external-analysis');
  if (!external.enabled(env)) throw error;
  let advised;
  try {
    // The caller's own budget is the ceiling: a fallback that outlives the
    // command it was answering for is a hang, not an answer.
    const budget = Math.min(
      Number(options.externalTimeoutMs) || 90000,
      Number(options.timeoutMs) || 90000,
    );
    advised = await external.advise(inputPath, {
      env,
      tmpDir: options.tmpDir,
      timeoutMs: budget,
      tools: options.externalTools,
    });
  } catch {
    throw error;
  }
  let delivered;
  try {
    delivered = await external.deliver(advised, outputPath, { inputPath });
  } catch {
    // A delivery problem is still not a deobfuscation: the original refusal is
    // the honest answer, not a second failure on top of it.
    throw error;
  }
  return {
    inspectionOnly: true,
    externalAnalysis: {
      ...advised,
      delivered,
      cause: error.code,
      // What our own reader actually said, kept so the reply can repeat it
      // instead of replacing a precise refusal with a vaguer one.
      builtin: { code: error.code, reason: error.reason ?? null, detail: error.detail ?? null },
    },
  };
}

async function runVmp(mode, inputPath, outputPath, options = {}) {
  if (mode !== 'mnv' && mode !== 'mnv2') throw fail('VMP_FAILED');
  // Which pieces this run needs is decided by the file, not by the command: a
  // 2.x chunk sent to `.mnv` is read by the 2.x reader, which needs the
  // interpreter and not the 1.x CLI, and a 1.x build sent to `.mnv2` needs the
  // CLI. Asking for the wrong half would send the reader to the wrong fix.
  const v2 = Boolean(versionOf(await familySample(inputPath)));
  const env = options.env || process.env;
  const state = availability(env, { mode: v2 ? 'v2' : 'v1' });
  try {
    if (!state.available) {
      const error = fail(state.reason === 'disabled' ? 'MNV_RUNTIME_DISABLED' : 'MNV_RUNTIME_UNAVAILABLE');
      error.detail = state.reason;
      throw error;
    }
    // `.mnv` is the 1.x dumper and `.mnv2` is the 2.x reader: two machines, two
    // commands. Each one refuses the other's files instead of failing inside it.
    return await runMoonVeilRuntime(inputPath, outputPath, { ...options, mode: mode === 'mnv2' ? 'v2' : 'v1' });
  } catch (error) {
    return fallback(error, inputPath, outputPath, options, env);
  }
}

module.exports = { runVmp };
