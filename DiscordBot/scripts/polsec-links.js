'use strict';

// Every link a payload carries, including the ones it writes as numbers.
//
//   node scripts/polsec-links.js payload.lua
//   node scripts/polsec-links.js payload.lua --json
//   node scripts/polsec-links.js payload.lua --out links.txt
//
// Text hits are reported as `literal`; hits that only exist because the file
// would turn a numeric array or a `string.char(...)` list into text are reported
// with the line that array is on, so each one can be checked in place. A payload
// with no link prints `none` and exits 0 — "no link" is an answer, not a failure.
const fs = require('node:fs');
const path = require('node:path');

const { findLinks, renderLinks } = require('../src/polsec-links');

const MAX_INPUT_BYTES = 4 * 1024 * 1024;

function usage() {
  return 'usage: node scripts/polsec-links.js <payload.lua> [--json] [--out FILE] [--limit N]';
}

function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let out = null;
  let limit = 40;
  let json = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--json') json = true;
    else if (arg === '--out') { out = args[index + 1] || null; index += 1; }
    else if (arg === '--limit') { limit = Number(args[index + 1]) || 40; index += 1; }
    else if (arg === '--help' || arg === '-h') { console.log(usage()); return 0; }
    else if (!arg.startsWith('-') && !input) input = arg;
    else { console.error(usage()); return 2; }
  }
  if (!input) { console.error(usage()); return 2; }

  let source;
  try {
    const stat = fs.statSync(input);
    if (stat.size > MAX_INPUT_BYTES) { console.error(`input is ${stat.size} bytes, over the ${MAX_INPUT_BYTES} byte limit`); return 2; }
    source = fs.readFileSync(input, 'utf8');
  } catch (error) {
    console.error(`could not read ${input}: ${error.message}`);
    return 2;
  }

  const result = findLinks(source);
  const body = json
    ? `${JSON.stringify({ input: path.basename(input), bytes: Buffer.byteLength(source, 'utf8'), ...result }, null, 2)}\n`
    : `${renderLinks(result, { limit }).join('\n')}\n`;

  if (out) {
    fs.writeFileSync(out, body, { mode: 0o600 });
    console.log(`wrote ${out} (${result.links.length} link(s), ${result.arraysDecoded} array(s) decoded)`);
  } else {
    process.stdout.write(body);
  }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv);

module.exports = { main };
