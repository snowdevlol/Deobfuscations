'use strict';
const path = require('node:path');
const { Worker } = require('node:worker_threads');

function findLuau() {
  // Env is beside DiscordBot in a checkout and under /app/tools in Docker.
  const search = [__dirname, process.cwd(), path.resolve(__dirname, '..', 'DiscordBot'), '/app'];
  try { return require.resolve('luau-web', { paths: search }); }
  catch (cause) {
    throw Object.assign(new Error('Arena Env Luau runtime (luau-web) is not installed.'), { code: 'DUMPER_UNAVAILABLE', cause });
  }
}

function dumpLuau(source, options = {}) {
  const runtimePath = findLuau();
  const timeout = Math.max(1, Math.min(Number(options.timeoutMs) || 45000, 120000));
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'luau-worker.js'), {
      workerData: { source, runtimePath, preludePath: path.join(__dirname, 'luau-runtime.luau') },
      resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 32, stackSizeMb: 4 },
    });
    let finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      worker.terminate();
      reject(Object.assign(new Error('Arena Env Luau worker timed out; no complete trace is available.'), {code: 'ETIMEDOUT'}));
    }, timeout);
    function done(error, value) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (error) reject(error); else resolve(value);
    }
    worker.on('message', message => {
      if (!message.ok) return done(Object.assign(new Error(message.message), {code: message.code}));
      done(null, {source: message.output, stats: {lines: message.lines, remotes: null, strings: null}, log: [], recoveredFrom: 'luau-logger', layers: null, runtime: 'luau-web'});
    });
    worker.on('error', error => done(Object.assign(new Error(`Luau worker failed: ${error.message}`), {code: 'DUMPER_LUAU_FAILED', cause: error})));
    worker.on('exit', code => { if (!finished) done(Object.assign(new Error(`Luau worker exited before producing a trace (${code}).`), {code: 'DUMPER_LUAU_FAILED'})); });
  });
}
module.exports = {dumpLuau};
