'use strict';

// Checks the two files a Polsec run needs, before the run: the payload, and the
// answers a real client received for the requests it makes.
//
//   node scripts/polsec-intake.js <payload.lua> [--answers host.json] [--coverage]
//
// `--coverage` runs the payload with the answers it has and writes a skeleton for
// the ones it does not: a key with `null` is a request still to be recorded, and
// the run reports it unanswered rather than answering it with something invented.
const fs = require('node:fs');
const path = require('node:path');

const { checkPayload, checkAnswers, missingKeys, skeleton } = require('../src/polsec-intake');
const { analyzeSource, runPolsec } = require('../src/polsec');

function usage(message) {
  if (message) console.error(`${message}\n`);
  console.error('usage: node scripts/polsec-intake.js <payload.lua> [--answers host.json] [--coverage] [--out host.json]');
  process.exit(message ? 2 : 0);
}

function parse(argv) {
  const args = { input: '', answers: '', coverage: false, out: '' };
  const rest = [...argv];
  while (rest.length) {
    const item = rest.shift();
    if (item === '-h' || item === '--help') usage();
    if (item === '--answers') { args.answers = rest.shift() || ''; continue; }
    if (item === '--out') { args.out = rest.shift() || ''; continue; }
    if (item === '--coverage') { args.coverage = true; continue; }
    if (item.startsWith('--')) usage(`unknown option: ${item}`);
    if (!args.input) { args.input = item; continue; }
    usage(`unexpected argument: ${item}`);
  }
  if (!args.input) usage('a payload is required');
  return args;
}

function line(ok, text) {
  return `${ok ? 'ok  ' : 'no  '} ${text}`;
}

async function main() {
  const args = parse(process.argv.slice(2));
  const payload = checkPayload(args.input);
  const answers = checkAnswers(args.answers);

  console.log(line(payload.ok, `payload  ${path.relative(process.cwd(), payload.path)}`));
  for (const note of payload.notes) console.log(`     ${note}`);
  for (const problem of payload.problems) console.log(`     ! ${problem}`);

  if (payload.source) {
    const analysis = analyzeSource(payload.source);
    console.log(line(analysis.confidence !== 'none',
      `evidence ${analysis.confidence}${analysis.evidence.length ? ` (${analysis.evidence.join(', ')})` : ''}`));
    if (analysis.confidence === 'none') console.log('     ! no Polsec or Fulcrum evidence: this is probably not the payload');
  }

  console.log(line(answers.ok, `answers  ${args.answers ? path.relative(process.cwd(), path.resolve(args.answers)) : '(none)'}`));
  for (const note of answers.notes) console.log(`     ${note}`);
  for (const problem of answers.problems) console.log(`     ! ${problem}`);

  let missingCount = 0;
  if (args.coverage && payload.ok) {
    // One real run with what is on hand: it says which requests it made, and which
    // of them had no answer.
    const scratch = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'polsec-intake-')), 'report.lua');
    const result = await runPolsec(payload.path, scratch, { hostAnswers: answers.answers, timeoutMs: 30000 });
    const report = fs.readFileSync(scratch, 'utf8');
    const requests = [...report.matchAll(/^-- http: (.*)$/gm)].map(match => `http ${match[1]}`);
    const missing = missingKeys(requests, answers.answers);
    missingCount = missing.length;
    console.log(line(missing.length === 0, `coverage ${requests.length} request(s) asked, ${missing.length} without an answer`));
    for (const key of missing) console.log(`     - ${key}`);
    if (result.bodySeen) console.log('     the run reached a body already');
    const text = skeleton(requests, answers.answers);
    if (text) {
      const out = args.out ? path.resolve(args.out) : '';
      if (out) { fs.writeFileSync(out, text); console.log(`     wrote ${path.relative(process.cwd(), out)}: fill the null entries from a real capture`); }
      else console.log(`     a skeleton for those keys:\n${text.trimEnd()}`);
    }
    fs.rmSync(path.dirname(scratch), { recursive: true, force: true });
  }

  const ready = payload.ok && answers.ok && payload.source && analyzeSource(payload.source).confidence !== 'none';
  console.log('');
  if (!ready) {
    console.log('not ready: fix the lines marked ! above');
    process.exitCode = 1;
  } else if (missingCount) {
    // A payload with no answers still runs; it just stops at the gate, and that is
    // worth saying before the run rather than after it.
    console.log(`ready to run, and ${missingCount} request(s) have no answer yet:`);
    console.log('the run will stop at the gate until they are filled from a real capture.');
  } else {
    console.log('ready: run `node scripts/polsec-full.js <payload.lua> --answers <host.json>`');
  }
}

main().catch(error => { console.error(`failed: ${error && error.message ? error.message : error}`); process.exit(1); });
