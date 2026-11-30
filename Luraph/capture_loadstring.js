#!/usr/bin/env node
'use strict';

// Capture what a protected file hands to `loadstring`.
//
//   node Luraph/capture_loadstring.js <protected.lua> [out.luau]
//
// A class of Luraph builds does not ship a bytecode VM: the file carries a
// visible decoder and ends with `loadstring(<decoded source>)()`. For those the
// program text exists in memory a moment before it runs. This tool runs the
// file in a bounded Luau sandbox whose `loadstring` records its argument and
// returns an empty function, so nothing the file decodes is ever executed.
//
// It is not a devirtualizer: a build that loads a VM instead of the program
// gives you the VM text, which is a real result but not the program. Every
// captured chunk is reported with its size and a preview so the difference is
// visible, and nothing is run twice.

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_CAPTURE_BYTES = 16 * 1024 * 1024;

const CHILD = String.raw`
const { pathToFileURL } = require('node:url');
const runtimePath = process.argv[1];
const source = require('node:fs').readFileSync(process.argv[2], 'utf8');
(async () => {
  const { LuauState } = await import(pathToFileURL(runtimePath).href);
  const state = await LuauState.createAsync();
  // A pure-Luau stub, installed before the file runs: the file itself is not
  // edited, and the chunk it produces is captured instead of compiled.
  const prelude = [
    '__captured = {}',
    'function loadstring(chunk, name)',
    '  if type(chunk) == "string" then __captured[#__captured + 1] = chunk end',
    '  return function() end',
    'end',
    'function load(chunk, name) return loadstring(chunk, name) end',
  ].join('\n') + '\n';
  let error = '';
  const started = Date.now();
  try {
    const fn = state.loadstring(prelude + source, '=protected', true);
    await fn();
  } catch (caught) {
    error = String(caught && caught.message || caught).slice(0, 400);
  }
  const out = { error, elapsedMs: Date.now() - started, chunks: [] };
  for (let index = 1; index <= Math.min(8, Number(await state.loadstring('return #__captured', '=n', true)()) || 0); index++) {
    const length = Number(await state.loadstring('return #__captured[' + index + ']', '=l', true)()) || 0;
    if (length > ${MAX_CAPTURE_BYTES}) { out.chunks.push({ index, length, skipped: 'over limit' }); continue; }
    const text = String(await state.loadstring('return __captured[' + index + ']', '=c', true)());
    out.chunks.push({
      index,
      length,
      printable: (text.match(/[\t\n\r\x20-\x7e]/g) || []).length / Math.max(1, text.length),
      head: text.slice(0, 160),
      text: index === 1 ? text : undefined,
    });
  }
  // Only the first chunk travels back in full; the rest are described.
  const biggest = out.chunks.slice().sort((a, b) => b.length - a.length)[0];
  if (biggest && biggest.index !== 1) {
    const text = String(await state.loadstring('return __captured[' + biggest.index + ']', '=b', true)());
    out.biggest = { index: biggest.index, text };
  }
  process.stdout.write(JSON.stringify(out));
})();
`;

function captureInChild(input, options = {}) {
  const runtimePath = require.resolve('luau-web', {
    paths: [options.botRoot || path.join(__dirname, '..', 'DiscordBot'), __dirname, process.cwd()],
  });
  const result = spawnSync(process.execPath, ['-e', CHILD, runtimePath, input], {
    encoding: 'utf8',
    timeout: Math.min(Number(options.timeoutMs) || 60000, 240000),
    maxBuffer: 64 * 1024 * 1024,
    env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' },
  });
  if (result.error) return { error: String(result.error.message || result.error), chunks: [] };
  if (result.status !== 0) return { error: (result.stderr || 'the sandbox exited').slice(0, 400), chunks: [] };
  try { return JSON.parse(result.stdout); } catch { return { error: 'unreadable sandbox report', chunks: [] }; }
}

function main(argv) {
  const [input, output] = argv;
  if (!input) {
    process.stdout.write('usage: node Luraph/capture_loadstring.js <protected.lua> [out.luau]\n');
    return 2;
  }
  let size;
  try { size = fs.statSync(input).size; }
  catch (error) {
    process.stdout.write(`cannot read ${input}: ${error.message}\n`);
    return 2;
  }
  if (size > MAX_INPUT_BYTES) {
    process.stdout.write(`input exceeds ${MAX_INPUT_BYTES} bytes\n`);
    return 3;
  }
  const report = captureInChild(input);
  if (report.error && !report.chunks.length) {
    process.stdout.write(`run failed: ${report.error}\n`);
    return 4;
  }
  process.stdout.write(`captured ${report.chunks.length} chunk(s) in ${report.elapsedMs} ms\n`);
  for (const chunk of report.chunks) {
    process.stdout.write(`  [${chunk.index}] ${chunk.length} byte(s), printable ${(chunk.printable * 100).toFixed(1)}%\n`);
    if (chunk.head) process.stdout.write(`      ${JSON.stringify(chunk.head)}\n`);
  }
  if (report.error) process.stdout.write(`note: the run ended with: ${report.error}\n`);
  const largest = report.biggest
    ? report.biggest.text
    : (report.chunks[0] && report.chunks[0].text);
  if (output && largest) {
    if (fs.existsSync(output)) {
      process.stdout.write(`refusing to overwrite ${output}\n`);
      return 5;
    }
    fs.writeFileSync(output, largest);
    process.stdout.write(`wrote ${output} (${Buffer.byteLength(largest)} bytes) - not executed\n`);
  }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, captureInChild };
