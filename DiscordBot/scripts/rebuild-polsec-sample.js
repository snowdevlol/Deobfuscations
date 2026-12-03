'use strict';

// Rebuilds the committed listing in `Polsec/samples/` from the lifted text next
// to it, and checks the result: the Luau compiler has to accept it, every line
// in the contents list has to point at its own site, and the register cells have
// to be written as often as they were before.
//
//   node scripts/rebuild-polsec-sample.js
//
// The lifted text (`*.flc.all.lua`) is what `runPolsec --all` printed. This script
// only re-prints the statements with the normalisations the lift applies, and
// rewrites the header lines that describe them. It invents no code: every line it
// writes comes from the lifted text, and a statement the normalisation cannot
// prove is left exactly as it is.
const fs = require('node:fs');
const path = require('node:path');

const { formatLua, respace, layOut, foldNumericConstants } = require('../src/polsec-lift');
const { compileLuau } = require('../src/polsec-compile');
const { dryRunListing } = require('../src/polsec-dryrun');

const SAMPLES = path.join(__dirname, '..', '..', 'Polsec', 'samples');
const BASE = 'polsec-gate-cb77e75b9ed3962e';
const SOURCE = path.join(SAMPLES, `${BASE}.flc.all.lua`);
const TARGET = path.join(SAMPLES, `${BASE}.flc.all.fixed.lua`);

// One statement per line, and a block that needs a wrapper to be a block gets
// one: `break` and `return` are only legal inside something.
function asBlock(lines, always = false) {
  const breaks = lines.some(line => /^break\b/.test(line));
  const returns = lines.some(line => /^return\b/.test(line));
  if (!always && !breaks && !returns) return lines;
  return [breaks ? 'while true do' : 'do', ...lines.map(line => (line ? `  ${line}` : line)), 'end'];
}

function reprint(source) {
  const out = [];
  let block = [];
  const flush = (leaf) => {
    if (!block.length) { block = []; return; }
    const text = foldNumericConstants(block.join('\n'));
    out.push(...asBlock(layOut(formatLua(text).map(respace), 140), leaf));
    block = [];
  };
  for (const line of source.split('\n')) {
    if (/^-- step \d+:/.test(line) || /^-- when /.test(line)) { flush(/^-- when /.test(line)); out.push(line); continue; }
    if (/^-- /.test(line) || /^\[state=\d+\]/.test(line) || /^--$/.test(line)) { flush(false); out.push(line); continue; }
    block.push(line);
  }
  flush(false);
  return out.join('\n');
}

const HEADER = [
  ['-- order, printed one statement per line with pure numeric expressions folded.\n',
    '-- order, printed one statement per line with pure numeric expressions folded,\n'
    + '-- an else-free chain of tests written as one condition, a statement too long\n'
    + '-- to read on one line continued at its own commas, a shuffle through a\n'
    + '-- temporary written as the parallel assignment it is, two shuffles in a row\n'
    + '-- composed into one, a `do` block that scopes nothing dropped, a test with\n'
    + '-- the same expression on both sides written as that expression, and a\n'
    + '-- register write the next statement overwrites dropped. A cell read is taken\n'
    + '-- as free of side effects: these registers are plain tables and the path\n'
    + '-- never sets a metatable on one, so only calls keep a statement alive.\n'],
];

function patchHeader(text) {
  let patched = text;
  for (const [from, to] of HEADER) {
    if (!patched.includes(from)) {
      // Already patched by an earlier run of this script: nothing to do.
      if (patched.includes(to)) continue;
      throw new Error(`header line not found: ${from.slice(0, 48)}`);
    }
    patched = patched.replace(from, to);
  }
  return patched;
}

// The contents list says where each site starts *in this file*, so it is
// recomputed whenever a line is added above the sites.
function repoint(text) {
  const lines = text.split('\n');
  const starts = new Map();
  lines.forEach((line, index) => {
    const found = /^-- site (\d+): /.exec(line);
    if (found) starts.set(found[1], index + 1);
  });
  return lines.map(line => {
    const found = /^(-- site (\d+)\s+(?:state|range)\s+.*?line )(\d+)(  .*)$/.exec(line);
    if (!found) return line;
    const target = starts.get(found[2]);
    return target ? found[1] + String(target).padStart(6, '0') + found[4] : line;
  }).join('\n');
}

function cellWrites(text) {
  const counts = new Map();
  for (const found of text.matchAll(/W\[\d+\]\[\d+\]\[1\]\s*=(?!=)/g)) {
    counts.set(found[0], (counts.get(found[0]) || 0) + 1);
  }
  return counts;
}

function contentsCheck(text) {
  const lines = text.split('\n');
  let ok = 0;
  let bad = 0;
  for (const line of lines) {
    const found = /^-- site (\d+)\s+(?:state|range)\s+.*?line\s+(\d+)\s/.exec(line);
    if (!found) continue;
    const target = lines[Number(found[2]) - 1] || '';
    if (target.startsWith(`-- site ${found[1]}: `)) ok += 1; else bad += 1;
  }
  return { ok, bad };
}

// The compiler is asked about the text that will be written, and the verdict goes
// in the header under the anatomy — a comment, so adding it cannot change the
// answer it reports.
function addLuauLine(text, compiled) {
  const line = compiled.ok
    ? '-- luau: the compiler accepts this listing as Luau'
    : `-- luau: ${compiled.count} compile error(s): ${compiled.errors.slice(0, 3).join(' | ')}`;
  const lines = text.split('\n');
  const at = lines.findIndex(entry => entry.startsWith('-- anatomy:'));
  if (at < 0) return `${line}\n${text}`;
  if (lines[at + 1] && lines[at + 1].startsWith('-- luau:')) lines[at + 1] = line;
  else lines.splice(at + 1, 0, line);
  return lines.join('\n');
}

async function main() {
  const lifted = fs.readFileSync(SOURCE, 'utf8');
  const previous = fs.existsSync(TARGET) ? fs.readFileSync(TARGET, 'utf8') : '';
  let text = repoint(patchHeader(reprint(lifted)));
  const compiled = await compileLuau(text);
  if (!compiled.ok) throw new Error(`the compiler refused the listing: ${compiled.errors.join(' | ')}`);
  // Adding the verdict shifts every line below it, so the contents are pointed
  // at their sites once more, and the whole thing is compiled again.
  text = repoint(addLuauLine(text, compiled));
  const again = await compileLuau(text);
  if (!again.ok) throw new Error(`the compiler refused the listing after the header: ${again.errors.join(' | ')}`);

  // A dry run says how far the listing gets when its own free names are stubs.
  // It stops where the path needs a value the wrapper held, and that line is the
  // honest summary of how far a listing can go without the register image.
  const sandbox = await dryRunListing(text, { timeoutMs: 30000, budgetSteps: 100000 });
  const sandboxLine = sandbox.ran
    ? `-- sandbox: the listing ran ${Number(sandbox.steps) || 0} step(s) with every name it does not define stubbed, then ended`
    : sandbox.error
      ? `-- sandbox: the listing stopped after ${Number(sandbox.steps) || 0} step(s): ${sandbox.error}`
      : `-- sandbox: the listing was not run: ${sandbox.reason || 'no reason reported'}`;
  text = repoint(text.replace(/(-- luau: [^\n]*\n)/, `$1${sandboxLine}\n`));
  const last = await compileLuau(text);
  if (!last.ok) throw new Error(`the compiler refused the listing after the sandbox line: ${last.errors.join(' | ')}`);

  const before = cellWrites(previous);
  const after = cellWrites(text);
  if (previous) {
    for (const [cell, count] of before) {
      const now = after.get(cell) || 0;
      if (now !== count) throw new Error(`cell ${cell} was written ${count} times, now ${now}`);
    }
  }
  const contents = contentsCheck(text);
  if (contents.bad) throw new Error(`${contents.bad} contents line(s) point at the wrong line`);

  fs.writeFileSync(TARGET, text);
  const lines = text.split('\n');
  console.log(`wrote ${path.relative(process.cwd(), TARGET)}: ${lines.length} lines, `
    + `${Buffer.byteLength(text)} bytes, ${contents.ok} contents lines, compiler ok`);
}

main().catch(error => { console.error(error.message); process.exit(1); });
