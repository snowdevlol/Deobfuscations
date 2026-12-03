'use strict';

// The child process is where the listing runs: a listing can hold a `while` the
// instrumentation missed, and a hang has to be killable.
const path = require('node:path');
const { fork } = require('node:child_process');

const CHILD = path.join(__dirname, 'polsec-dryrun-child.js');

// A cell in the image is a value the wrapper really held, so the sandbox starts
// from it: `W[514][23][1] = 42`. Numbers, strings, booleans only — anything else
// stays a stub, because an object in the image is a shape the sandbox would have
// to rebuild rather than a value it can copy.
function seedFromImage(image) {
  if (!image) return '';
  let parsed;
  try { parsed = typeof image === 'string' ? JSON.parse(image) : image; }
  catch { return ''; }
  const lines = [];
  const walk = (node, prefix) => {
    if (!node || typeof node !== 'object') {
      if (typeof node === 'number') lines.push(`${prefix} = ${Number.isFinite(node) ? node : 0}`);
      else if (typeof node === 'string') lines.push(`${prefix} = ${JSON.stringify(node).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}`);
      else if (typeof node === 'boolean') lines.push(`${prefix} = ${node ? 'true' : 'false'}`);
      return;
    }
    if (Array.isArray(node)) { node.forEach((item, index) => walk(item, `${prefix}[${index + 1}]`)); return; }
    for (const [key, item] of Object.entries(node)) walk(item, `${prefix}[${key}]`);
  };
  for (const table of Array.isArray(parsed.tables) ? parsed.tables : []) {
    if (table && table.cells && typeof table.cells === 'object') walk(table.cells, 'W');
  }
  return lines.join('\n');
}

function dryRunListing(source, options = {}) {
  const timeoutMs = Math.max(1000, Math.min(Number(options.timeoutMs) || 8000, 60000));
  const budgetSteps = Math.max(1000, Math.min(Number(options.budgetSteps) || 50000, 2000000));
  return new Promise((resolve) => {
    const child = fork(CHILD, [], {
      execArgv: ['--max-old-space-size=256', '--wasm-max-mem-pages=4096'],
      env: { PATH: process.env.PATH || '/usr/bin:/bin', LANG: 'C.UTF-8' },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child.connected) child.disconnect();
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      resolve(value);
    };
    const timer = setTimeout(() => finish({ ran: false, reason: 'timeout', error: `no answer in ${timeoutMs} ms` }), timeoutMs);
    child.on('message', message => { if (message && message.type === 'done') finish(message); });
    child.on('error', () => finish({ ran: false, reason: 'failed', error: 'sandbox could not start' }));
    child.on('exit', (code, signal) => {
      setTimeout(() => finish({ ran: false, reason: 'exit', error: `sandbox exited (${signal || code})` }), 100);
    });
    const seed = seedFromImage(options.image);
    child.send({ type: 'run', source, budgetSteps, seed }, error => {
      if (error) finish({ ran: false, reason: 'failed', error: 'sandbox could not start' });
    });
  });
}

module.exports = { dryRunListing, seedFromImage };
