'use strict';
// Isolate the legacy Lua/WASM logger (and its runtime-load recovery) from the
// bot process. The parent enforces the deadline and terminates this process.
process.once('message', async data => {
  if (!data || typeof data.source !== 'string' || !data.options) return process.exit(2);
  try {
    const { dumpEnvironmentInProcess } = require('./dumper');
    const result = await dumpEnvironmentInProcess(data.source, data.options);
    const encoded = JSON.stringify({ok: true, result});
    if (Buffer.byteLength(encoded) > 10 * 1024 * 1024) {
      process.send({ok: false, code: 'OUTPUT_LIMIT', message: 'Dumper output exceeded its limit.'}, () => process.exit(0));
    } else {
      process.send({ok: true, result}, () => process.exit(0));
    }
  } catch (error) {
    const code = /^[A-Z_]{2,40}$/.test(error.code || '') ? error.code : 'DUMPER_LUAU_FAILED';
    const message = String(error.message || 'Dumper failed.').slice(0, 600);
    if (process.connected) process.send({ok: false, code, message}, () => process.exit(0));
    else process.exit(1);
  }
});
process.on('disconnect', () => process.exit(1));
