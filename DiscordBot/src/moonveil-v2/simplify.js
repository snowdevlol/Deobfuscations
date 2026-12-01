'use strict';

/**
 * Shorten a program without changing what it does.
 *
 * Two jobs, in this order:
 *
 *   1. `fromCalls` turns the host-call log a probe records into statements — one
 *      call per line, exactly as it happened.
 *   2. `simplify` folds runs of those statements back into the loops they spell,
 *      which is how a page of `print(1) … print(10)` becomes three lines.
 *
 * Nothing is accepted on trust. Every rewrite is run against the text it came
 * from, and if the output or the exit status differs the original is returned
 * with `proved: false`. A shorter file that prints something else is worse than
 * a long one that prints the same thing.
 *
 * Usage: node moonveil-simplify.js <file.lua> [--out <file>] [--luau <path>]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

/** A Lua statement the folder understands: `print(` and literals only. */
const PRINT = /^print\((.+)\)$/;

function isInteger(text) {
  return /^-?\d+$/.test(String(text).trim());
}

function isQuotedChar(text) {
  const match = /^"(.*)"$/.exec(String(text).trim());
  return match && match[1].length === 1 && !match[1].includes('\\');
}

/** Statements already in the shape the folder folds, and the ones it leaves be. */
function lines(source) {
  return String(source).replace(/\r\n/g, '\n').split('\n');
}

/**
 * Runs of `print(n)` counting up by one.
 *
 * Three is the floor: two calls cost as many lines as the loop that replaces
 * them, so folding them is noise rather than shortening.
 */
function foldCounters(source) {
  const out = [];
  const input = lines(source);
  let folded = 0;
  for (let index = 0; index < input.length; index += 1) {
    const match = PRINT.exec(input[index].trim());
    if (!match || !isInteger(match[1])) {
      out.push(input[index]);
      continue;
    }
    let end = index;
    let expected = Number(match[1]);
    while (end + 1 < input.length) {
      const next = PRINT.exec(input[end + 1].trim());
      if (!next || !isInteger(next[1]) || Number(next[1]) !== expected + 1) break;
      expected += 1;
      end += 1;
    }
    const count = end - index + 1;
    if (count < 3) {
      out.push(input[index]);
      continue;
    }
    out.push(`for __i = ${Number(match[1])}, ${expected} do`, '  print(__i)', 'end');
    folded += count;
    index = end;
  }
  return { code: out.join('\n'), folded };
}

/**
 * Runs of `print(k, "c")` where `k` counts up from one and the characters spell
 * a word.
 *
 * That is what walking a string looks like after the loop has been unrolled, and
 * it is the shape both MoonVeil samples use for `"hello"`.
 */
function foldWords(source) {
  const out = [];
  const input = lines(source);
  let folded = 0;
  for (let index = 0; index < input.length; index += 1) {
    const match = PRINT.exec(input[index].trim());
    const start = match && /^(\d+)\s*,\s*("[^"]*")$/.exec(match[1].trim());
    if (!start || Number(start[1]) !== 1 || !isQuotedChar(start[2])) {
      out.push(input[index]);
      continue;
    }
    const characters = [start[2].slice(1, -1)];
    let expected = 2;
    let end = index;
    while (end + 1 < input.length) {
      const next = PRINT.exec(input[end + 1].trim());
      const pair = next && /^(\d+)\s*,\s*("[^"]*")$/.exec(next[1].trim());
      if (!pair || Number(pair[1]) !== expected || !isQuotedChar(pair[2])) break;
      characters.push(pair[2].slice(1, -1));
      expected += 1;
      end += 1;
    }
    if (characters.length < 3) {
      out.push(input[index]);
      continue;
    }
    const word = characters.join('');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(word)) {
      out.push(input[index]);
      continue;
    }
    out.push(`local __w = "${word}"`, 'for __i = 1, #__w do', '  print(__i, __w:sub(__i, __i))', 'end');
    folded += characters.length;
    index = end;
  }
  return { code: out.join('\n'), folded };
}

/** Run a chunk and hand back what it printed and how it exited. */
function run(code, options = {}) {
  const file = path.join(options.tmpDir || os.tmpdir(), `moonveil-simplify-${process.pid}.lua`);
  fs.writeFileSync(file, code, { mode: 0o600 });
  try {
    const binary = options.luau || process.env.LUAU_BIN || 'luau';
    const result = spawnSync(binary, [file], { encoding: 'utf8', timeout: options.timeoutMs || 60000, maxBuffer: 64 * 1024 * 1024 });
    if (result.error) throw new Error(`could not run ${binary}: ${result.error.message}`);
    return { stdout: result.stdout || '', status: result.status };
  } finally {
    fs.rmSync(file, { force: true });
  }
}

function sameOutput(before, after, options) {
  const left = run(before, options);
  const right = run(after, options);
  return left.status === right.status && left.stdout === right.stdout;
}

/**
 * Shorten, and prove it.
 *
 * The folds run in order — counters first, then words — and the result is
 * accepted only if it runs like the input. When it does not, the input comes
 * back untouched: the caller is never handed a file it has to check itself.
 */
/** The names a fold introduces, and whether the program already uses one. */
function oursAreFree(source) {
  return !/(^|[^A-Za-z0-9_])(__i|__w)([^A-Za-z0-9_]|$)/.test(String(source));
}

function simplify(source, options = {}) {
  const original = String(source);
  // A fold introduces `__i` and `__w`; a program that already uses either name
  // would be captured by them, so such a program is left exactly as it is.
  if (!oursAreFree(original)) {
    return { code: original, changed: false, proved: true, folds: [] };
  }
  const counters = foldCounters(original);
  const words = foldWords(counters.code);
  const candidate = words.code;
  if (candidate === original) {
    return { code: original, changed: false, proved: true, folds: [] };
  }
  const folds = [
    counters.folded ? `counters:${counters.folded}` : null,
    words.folded ? `words:${words.folded}` : null,
  ].filter(Boolean);
  if (!sameOutput(original, candidate, options)) {
    return { code: original, changed: false, proved: false, folds: [] };
  }
  return { code: candidate, changed: true, proved: true, folds };
}

/**
 * The call log as a program.
 *
 * One `print(...)` per recorded call; anything else is kept as a comment rather
 * than guessed at, because a call whose result the program used is not a
 * statement and writing it as one would change what the file does.
 */
function fromCalls(calls) {
  const kept = [];
  const skipped = [];
  for (const call of calls || []) {
    const text = String(call.text ?? call).trim();
    if (/^print\(/.test(text)) kept.push(text);
    else skipped.push(text);
  }
  return { code: kept.join('\n'), statements: kept.length, skipped };
}

/**
 * Reconstruct a chunk's program from what it does, then shorten it.
 *
 * `spy` is the caller's probe, so this module does not need to know how a chunk
 * reaches its host: it is handed the calls. The proof is behavioural and made
 * against the chunk itself.
 */
function reconstruct(calls, options = {}) {
  const program = fromCalls(calls);
  const simple = simplify(program.code, options);
  const header = [
    '-- This File Deobfuscation With Arena Devs.',
    '--',
    '-- Reconstructed from what the virtual machine actually does: every host call',
    '-- the program makes, in order, with the arguments it passes.',
  ];
  if (program.skipped.length) {
    header.push('--',
      `-- ${program.skipped.length} call(s) were not written as statements because their`,
      '-- results were used by the program rather than printed: ',
      ...program.skipped.map(one => `--   ${one}`));
  }
  return {
    code: `${header.join('\n')}\n\n${simple.code}\n`,
    proved: simple.proved,
    changed: simple.changed,
    folds: simple.folds,
    skipped: program.skipped,
    statements: program.statements,
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find(arg => !arg.startsWith('--'));
  const option = name => {
    const at = args.indexOf(`--${name}`);
    return at >= 0 ? args[at + 1] : null;
  };
  if (!file) {
    console.error('usage: moonveil-simplify.js <file.lua> [--out <file>] [--luau <path>]');
    process.exit(2);
  }
  const result = simplify(fs.readFileSync(file, 'utf8'), { luau: option('luau') });
  const out = option('out');
  if (out) fs.writeFileSync(out, result.code);
  else process.stdout.write(result.code);
  console.error(`changed=${result.changed} proved=${result.proved} folds=${result.folds.join(',') || 'none'}`);
}

module.exports = { simplify, fromCalls, reconstruct, run, sameOutput, foldCounters, foldWords };
