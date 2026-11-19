'use strict';
// Disposable process wrapper: fatal WASM/JS memory exhaustion should not take
// down the Discord bot. The VM worker still enforces per-isolate JS limits.
const path = require('node:path');
const { Worker } = require('node:worker_threads');
let started = false;
process.once('message', data => {
  if (started || !data || typeof data.source !== 'string') return process.exit(2);
  started = true;
  const worker = new Worker(path.join(__dirname, 'luau-worker.js'), {
    workerData: data,
    resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 32, stackSizeMb: 4 },
  });
  let sent = false;
  function send(message) {
    if (sent) return;
    sent = true;
    if (process.connected) process.send(message, () => process.exit(0));
    else process.exit(1);
  }
  worker.once('message', send);
  worker.once('error', () => send({ok: false, code: 'DUMPER_LUAU_FAILED', message: 'Luau worker failed.'}));
  worker.once('exit', code => send({ok: false, code: 'DUMPER_LUAU_FAILED', message: `Luau worker exited (${code}).`}));
});
process.on('disconnect', () => process.exit(1));
