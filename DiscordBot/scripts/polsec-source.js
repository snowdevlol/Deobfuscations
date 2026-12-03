'use strict';

// Writes the plain-Lua reconstruction from a report that is already on disk.
//
//   node scripts/polsec-source.js report.flc.all.lua --out source.luau
//
// The input is a `.flc` report. Everything used here is quoted from that report's
// own header — the licence, the digest, the notice, the ordered literal log, the
// host calls and the environment reads — so the output says nothing the report
// does not say. A report of a run that decoded a body is refused: that case has
// statements of a program to list, and this file would misrepresent it.
const fs = require('node:fs');
const path = require('node:path');

const { buildSource } = require('../src/polsec-source');

const MAX_INPUT_BYTES = 32 * 1024 * 1024;

function usage() {
  return 'usage: node scripts/polsec-source.js <report.flc.all.lua> [--out FILE] [--force]';
}

// The header fields the report already prints, read back one line at a time.
function parseReport(text) {
  const get = (label) => {
    const found = new RegExp(`^-- ${label}: (.*)$`, 'm').exec(text);
    return found ? found[1].trim() : null;
  };
  const list = (label) => {
    const value = get(label);
    if (!value) return [];
    return value.split(',').map(part => part.trim()).filter(Boolean);
  };
  const strings = [];
  for (const found of text.matchAll(/^-- literal \((?:char|concat|rep|load)\): (.*)$/gm)) {
    const text2 = found[1];
    if (text2 && text2 !== 'none decoded') strings.push(text2);
  }
  const status = get('status') || '';
  return {
    strings,
    notice: get('gate.notice'),
    subscription: get('gate.subscription'),
    digest: get('gate.digest'),
    globals: list('environment reads'),
    host: list('host calls'),
    output: (get('printed') || '').split(' | ').map(part => part.trim()).filter(Boolean),
    bodySeen: /body decoded: yes/i.test(status) ? true : /body decoded: no/i.test(status) ? false : undefined,
  };
}

function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let out = null;
  let force = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--out') { out = args[index + 1] || null; index += 1; }
    else if (arg === '--force') force = true;
    else if (arg === '--help' || arg === '-h') { console.log(usage()); return 0; }
    else if (!arg.startsWith('-') && !input) input = arg;
    else { console.error(usage()); return 2; }
  }
  if (!input) { console.error(usage()); return 2; }

  let text;
  try {
    const stat = fs.statSync(input);
    if (stat.size > MAX_INPUT_BYTES) { console.error(`input is ${stat.size} bytes, over the limit`); return 2; }
    text = fs.readFileSync(input, 'utf8');
  } catch (error) {
    console.error(`could not read ${input}: ${error.message}`);
    return 2;
  }

  const report = parseReport(text);
  if (report.bodySeen === true && !force) {
    console.error('this report decoded a body: its statements are the program, not a gate. Nothing written.');
    console.error('use the clean/readable files for that run, or pass --force to write the gate view anyway.');
    return 1;
  }

  const built = buildSource(report);
  if (out) {
    fs.writeFileSync(out, built.text, { mode: 0o600 });
    console.log(`wrote ${out} (${built.literals} literal(s), ${built.named} named value(s))`);
  } else {
    process.stdout.write(built.text);
  }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv);

module.exports = { main, parseReport };
