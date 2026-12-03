'use strict';

// Turns a lifted path, or a report that carries one, into a readable view.
//
//   node scripts/polsec-readable.js report.flc.all.lua --out readable.lua
//   node scripts/polsec-readable.js report.flc.path.lua
//
// The input may be the full report or the executed-path section on its own; the
// section between `==== executed path ====` and `==== end of path ====` is used
// when it is there, so both files give the same answer. The output says in its
// header how many statements of each kind were rewritten, and every code line it
// keeps is a line the run executed.
const fs = require('node:fs');
const path = require('node:path');

const { makeReadable } = require('../src/polsec-readable');

const MAX_INPUT_BYTES = 16 * 1024 * 1024;
const SECTION = /-- ==== executed path ====\n([\s\S]*?)\n-- ==== end of path ====/;

function usage() {
  return 'usage: node scripts/polsec-readable.js <report.lua|path.lua> [--out FILE] [--quiet]';
}

function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let out = null;
  let quiet = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--out') { out = args[index + 1] || null; index += 1; }
    else if (arg === '--quiet') quiet = true;
    else if (arg === '--help' || arg === '-h') { console.log(usage()); return 0; }
    else if (!arg.startsWith('-') && !input) input = arg;
    else { console.error(usage()); return 2; }
  }
  if (!input) { console.error(usage()); return 2; }

  let source;
  try {
    const stat = fs.statSync(input);
    if (stat.size > MAX_INPUT_BYTES) { console.error(`input is ${stat.size} bytes, over the limit`); return 2; }
    source = fs.readFileSync(input, 'utf8');
  } catch (error) {
    console.error(`could not read ${input}: ${error.message}`);
    return 2;
  }

  const section = SECTION.exec(source);
  const body = section ? section[1] : source;
  const result = makeReadable(body);
  if (!result.text.trim()) {
    console.error('the input has no statements: nothing to make readable');
    return 1;
  }

  if (out) {
    fs.writeFileSync(out, `${result.text}\n`, { mode: 0o600 });
    if (!quiet) {
      console.log(`wrote ${out} (${result.stats.transitions} transition(s), ${result.stats.cleanups} cleanup(s), `
        + `${result.stats.shuffles} shuffle(s), ${result.stats.folded} folded string(s), ${result.stats.names} name(s))`);
    }
  } else {
    process.stdout.write(`${result.text}\n`);
  }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv);

module.exports = { main, SECTION };
