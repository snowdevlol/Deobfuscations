'use strict';

// Cleans a lifted path into a Luau file that reads like a script.
//
//   node scripts/polsec-clean.js report.flc.all.lua --out clean.lua
//   node scripts/polsec-clean.js readable.lua --out clean.lua --check
//
// The input can be the full report, the executed-path section, or an already
// readable file; each is reduced to its statements first, so all three give the
// same answer. `--check` asks the Luau compiler about the result and prints the
// verdict, which is the only thing here that is a judgment rather than a count.
const fs = require('node:fs');

const { cleanLua } = require('../src/polsec-clean');
const { makeReadable } = require('../src/polsec-readable');
const { compileLuau } = require('../src/polsec-compile');

const MAX_INPUT_BYTES = 16 * 1024 * 1024;
const SECTION = /-- ==== executed path ====\n([\s\S]*?)\n-- ==== end of path ====/;
const READABLE = /^-- readable view of the executed path$/m;

function usage() {
  return 'usage: node scripts/polsec-clean.js <report.lua|path.lua|readable.lua> [--out FILE] [--no-header] [--check] [--quiet]';
}

function statementsOf(source) {
  const section = SECTION.exec(source);
  const body = section ? section[1] : source;
  // A readable file is already folded; feeding it back through the fold would
  // count the same statement twice, so it goes straight to the cleaner.
  if (READABLE.test(body)) return body;
  return makeReadable(body).text;
}

async function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let out = null;
  let quiet = false;
  let check = false;
  let header = true;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--out') { out = args[index + 1] || null; index += 1; }
    else if (arg === '--quiet') quiet = true;
    else if (arg === '--check') check = true;
    else if (arg === '--no-header') header = false;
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

  const result = cleanLua(statementsOf(source), { header });
  if (!result.text.trim()) {
    console.error('the input has no statements: nothing to clean');
    return 1;
  }

  let verdict = null;
  if (check) {
    verdict = await compileLuau(result.text);
    if (!quiet) {
      console.log(verdict.ok
        ? 'luau: the compiler accepts the cleaned file'
        : `luau: ${verdict.count} error(s): ${verdict.errors.slice(0, 3).join(' | ')}`);
    }
  }

  if (out) {
    fs.writeFileSync(out, result.text, { mode: 0o600 });
    if (!quiet) {
      const stats = result.stats;
      console.log(`wrote ${out} (${stats.lines} line(s); ${stats.comments} comment(s) removed, `
        + `${stats.inlined} cell(s) inlined, ${stats.dropped} dead write(s) removed, `
        + `${stats.cells} live cell(s), ${stats.decoders} decoder(s) named)`);
    }
  } else {
    process.stdout.write(result.text);
  }
  return verdict && !verdict.ok ? 1 : 0;
}

if (require.main === module) {
  main(process.argv).then(code => { process.exitCode = code; }, error => {
    console.error(error && error.message ? error.message : String(error));
    process.exitCode = 1;
  });
}

module.exports = { main, statementsOf };
