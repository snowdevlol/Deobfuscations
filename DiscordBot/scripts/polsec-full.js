'use strict';

// One command for one payload: run it, list the path it took, write the register
// image, compile the listing, run the listing under stubs, and say in one place
// what is still missing.
//
//   node scripts/polsec-full.js <payload.lua> [--answers host.json] [--out DIR]
//
// Nothing here invents an answer. If the wrapper stops at its gate, the output
// names the requests it made and the key each answer needs in `host.json`, which
// is the only thing standing between this report and the body.
const fs = require('node:fs');
const path = require('node:path');

const { runPolsec } = require('../src/polsec');

function usage(message) {
  if (message) console.error(`${message}\n`);
  console.error('usage: node scripts/polsec-full.js <payload.lua> [--answers host.json] [--out DIR]');
  process.exit(message ? 2 : 0);
}

function parse(argv) {
  const args = { input: '', answers: '', out: '' };
  const rest = [...argv];
  while (rest.length) {
    const item = rest.shift();
    if (item === '--help' || item === '-h') usage();
    if (item === '--answers') { args.answers = rest.shift() || ''; continue; }
    if (item === '--out') { args.out = rest.shift() || ''; continue; }
    if (item.startsWith('--')) usage(`unknown option: ${item}`);
    if (!args.input) { args.input = item; continue; }
    usage(`unexpected argument: ${item}`);
  }
  if (!args.input) usage('a payload is required');
  return args;
}

const pad = (label, width) => `${label}${' '.repeat(Math.max(1, width - label.length))}`;

async function main() {
  const args = parse(process.argv.slice(2));
  const input = path.resolve(args.input);
  if (!fs.existsSync(input)) usage(`not a file: ${args.input}`);
  const outDir = path.resolve(args.out || path.join(path.dirname(input), 'polsec-out'));
  fs.mkdirSync(outDir, { recursive: true });
  const base = path.basename(input).replace(/\.lua$/i, '');

  const allPath = path.join(outDir, `${base}.flc.all.lua`);
  const imagePath = path.join(outDir, `${base}.registers.json`);
  // A gate that has not moved needs one thing: the answers a real client got.
  const answers = args.answers ? JSON.parse(fs.readFileSync(path.resolve(args.answers), 'utf8')) : {};

  const result = await runPolsec(input, allPath, {
    allStates: true,
    dumpFile: imagePath,
    validate: true,
    sandbox: true,
    hostAnswers: answers,
  });

  const lines = [];
  lines.push(`payload      ${path.relative(process.cwd(), input)}`);
  lines.push(`report       ${path.relative(process.cwd(), allPath)} (${result.size} bytes)`);
  lines.push(`status       ${result.status}${result.bodySeen ? ', a body was reached' : ', no body reached'}`);
  lines.push(`path         ${result.steps} steps, ${result.statements} statements resolved, ${result.unresolved} unresolved`);
  lines.push(`states       ${result.stateBlocks} state blocks, ${result.rangeLeaves} range leaves listed`);
  lines.push(`literals     ${result.literals} decoded by the wrapper`);
  lines.push(`registers    ${result.registers ? `${result.registers.tables} table(s), ${result.registers.cells} cells` : 'none'}`
    + `${result.dumpPath ? ` -> ${path.relative(process.cwd(), result.dumpPath)}` : ''}`);
  lines.push(`luau         ${result.luau ? (result.luau.ok ? 'compiler accepts the listing' : `compiler refused: ${result.luau.errors[0] || ''}`) : 'not asked'}`);
  lines.push(`sandbox      ${result.sandbox ? (result.sandbox.ran ? `ran ${result.sandbox.steps} step(s)` : `stopped: ${result.sandbox.error || result.sandbox.reason}`) : 'not asked'}`);

  // What is still missing, said as an instruction rather than a status.
  const report = fs.readFileSync(allPath, 'utf8');
  const requests = [...report.matchAll(/^-- http: (.*)$/gm)].map(match => match[1]);
  lines.push('');
  const missing = [...new Set(requests.map(url => `http ${url}`))].filter(key => !Object.prototype.hasOwnProperty.call(answers, key));
  if (result.bodySeen) {
    lines.push('the run reached a body: the listing in the report is the wrapper plus what it loaded');
  } else if (missing.length) {
    lines.push('what is missing: an answer for every request below, keyed `kind key` in a JSON file,');
    lines.push('passed back with `--answers`. A guessed answer is never used: an empty one stops the run,');
    lines.push('which is exactly what a stock client sees.');
    for (const key of missing) {
      lines.push(`  "${key}": "<the response body a real client received>"`);
    }
  } else if (requests.length) {
    lines.push(`what is missing: every request this run made was answered, and it still ended at`);
    lines.push(`status "${result.status}" without a body — the report says where it stopped, and that`);
    lines.push('stop is what has to be worked out next, not guessed around.');
  } else {
    lines.push('what is missing: the run stopped before it asked the host anything, so there is no');
    lines.push('request to answer yet; the report lists where it stopped and why.');
  }
  console.log(lines.map(line => (line.startsWith('  ') ? line : line)).join('\n'));
}

main().catch(error => {
  console.error(`failed: ${error && error.message ? error.message : error}`);
  process.exit(1);
});
