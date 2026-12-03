'use strict';

// `.hook` — build an instrumented copy of a file and hand it back.
//
// Nothing here is executed. The point of the command is the opposite of running
// something on the bot's side: the file is packaged so the user can run it in the
// client where it works, and bring back what it decodes. See `hook-instrument.js`
// for the block that gets prepended.
const fs = require('node:fs');
const path = require('node:path');

const { hookScript, hookNotes } = require('./hook-instrument');

async function runHook(inputPath, outputPath, options = {}) {
  const stage = (name) => { try { options.onStage?.(name); } catch {} };
  stage('Reading input');
  const source = await fs.promises.readFile(inputPath, 'utf8');
  if (source.includes('\u0000')) {
    throw Object.assign(new Error('binary input'), { code: 'INVALID_SOURCE' });
  }
  const limit = Number.isSafeInteger(options.maxInputBytes) && options.maxInputBytes > 0
    ? options.maxInputBytes
    : 8 * 1024 * 1024;
  if (Buffer.byteLength(source, 'utf8') > limit) {
    throw Object.assign(new Error('input is too large for a hook build'), { code: 'HOOK_TOO_LARGE' });
  }
  stage('Sealing the hook block');
  const built = hookScript(source, { name: path.basename(inputPath), plain: options.plain === true });
  stage('Preparing download');
  // The payload is appended byte for byte, so the copy is written as-is and never
  // passes through a formatter or a cleaner on the way out.
  await fs.promises.writeFile(outputPath, built.text, { encoding: 'utf8', mode: 0o600 });
  return {
    hookBuild: true,
    outputPath,
    bytes: Buffer.byteLength(built.text, 'utf8'),
    payloadBytes: built.bytes,
    sha256: built.sha256,
    hook: hookNotes({ sha256: built.sha256, bytes: built.bytes, name: path.basename(inputPath), plain: built.plain }),
  };
}

module.exports = { runHook };
