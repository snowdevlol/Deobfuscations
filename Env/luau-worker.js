'use strict';
// Runs untrusted Luau in a disposable worker. The parent enforces a hard wall
// clock timeout by terminating the worker, including for non-yielding Luau.
const { parentPort, workerData } = require('node:worker_threads');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
(async () => {
  let state;
  try {
    const { LuauState } = await import(pathToFileURL(workerData.runtimePath).href);
    state = await LuauState.createAsync();
    let target;
    try { target = state.loadstring(workerData.source, '=target', true); }
    catch (error) {
      parentPort.postMessage({ ok: false, code: 'SYNTAX_INVALID', message: String(error.message || error) });
      return;
    }
    state.env.set('__arena_target', target, true);
    const runtime = fs.readFileSync(workerData.preludePath, 'utf8');
    const result = await state.loadstring(runtime, '=arena-env', true)();
    const output = Array.isArray(result) ? result[0] : result;
    const lines = Array.isArray(result) ? Number(result[1]) || 0 : 0;
    parentPort.postMessage({ ok: true, output: String(output || ''), lines });
  } catch (error) {
    parentPort.postMessage({ ok: false, code: 'DUMPER_LUAU_FAILED', message: String(error.message || error) });
  } finally {
    if (state && !state.destroyed) state.destroy();
  }
})().catch((error) => parentPort.postMessage({ ok: false, code: 'DUMPER_LUAU_FAILED', message: String(error.message || error) }));
