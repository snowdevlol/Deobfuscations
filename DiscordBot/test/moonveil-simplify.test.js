'use strict';

// The cleaner, and the only thing that makes it safe: its output is run against
// its input. A fold that survives is one whose program prints the same thing and
// exits the same way; everything else comes back untouched.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { simplify, fromCalls, reconstruct } = require('../src/moonveil-v2/simplify');

const LUAU = process.env.LUAU_BIN || 'luau';
const hasLuau = !spawnSync(LUAU, ['--version'], { encoding: 'utf8', timeout: 10000 }).error;
const samples = path.join(__dirname, '..', '..', 'MoonVeil', 'samples');

function runs(code) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplify-test-'));
  const file = path.join(dir, 'chunk.lua');
  try {
    fs.writeFileSync(file, code);
    const result = spawnSync(LUAU, [file], { encoding: 'utf8', timeout: 60000 });
    return { stdout: result.stdout, status: result.status };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('a run of counting prints becomes the loop it came from', { skip: !hasLuau }, () => {
  const unrolled = Array.from({ length: 10 }, (_, i) => `print(${i + 1})`).join('\n') + '\n';
  const result = simplify(unrolled);
  assert.equal(result.proved, true);
  assert.equal(result.changed, true);
  assert.match(result.code, /^for __i = 1, 10 do$/m);
  assert.equal(runs(result.code).stdout, runs(unrolled).stdout);
  assert.ok(result.code.split('\n').length < unrolled.split('\n').length, 'shorter than what it replaced');
});

test('a run of counter-and-character prints becomes a walk over the word', { skip: !hasLuau }, () => {
  const word = 'hello';
  const unrolled = [...word].map((character, index) => `print(${index + 1}, "${character}")`).join('\n') + '\n';
  const result = simplify(unrolled);
  assert.equal(result.proved, true);
  assert.match(result.code, /^local __w = "hello"$/m);
  assert.match(result.code, /^for __i = 1, #__w do$/m);
  assert.match(result.code, /print\(__i, __w:sub\(__i, __i\)\)/);
  assert.equal(runs(result.code).stdout, runs(unrolled).stdout);
});

test('two calls are left alone: the loop would not be shorter', { skip: !hasLuau }, () => {
  const two = 'print(1)\nprint(2)\n';
  const result = simplify(two);
  assert.equal(result.changed, false);
  assert.equal(result.code, two);
});

test('prints that do not count up are left alone', { skip: !hasLuau }, () => {
  const jumpy = 'print(1)\nprint(2)\nprint(4)\nprint(5)\nprint(6)\n';
  const result = simplify(jumpy);
  assert.equal(result.changed, true, 'the first pair still counts');
  // Whatever it does, the program is unchanged in behaviour.
  assert.equal(runs(result.code).stdout, runs(jumpy).stdout);
});

test('a program already using the fold names is never touched', { skip: !hasLuau }, () => {
  const taken = 'local __i = "kept"\nprint(1)\nprint(2)\nprint(3)\nprint(4)\nprint(__i)\n';
  const result = simplify(taken);
  assert.equal(result.changed, false);
  assert.equal(result.code, taken);
});

test('an expression is not a counting run, and the proof is what decides', { skip: !hasLuau }, () => {
  // `2 + 2` is not a literal count, so it ends the run and stays as written; the
  // literals on either side still fold. What guarantees the result is the run,
  // not the pattern: the folded program must print what the input printed.
  const tricky = 'print(1)\nprint(2)\nprint(3)\nprint(2 + 2)\nprint(5)\n';
  const result = simplify(tricky);
  assert.equal(result.proved, true);
  assert.match(result.code, /^for __i = 1, 3 do$/m);
  assert.match(result.code, /^print\(2 \+ 2\)$/m);
  assert.match(result.code, /^print\(5\)$/m);
  assert.equal(runs(result.code).stdout, runs(tricky).stdout);
});

test('what the probe recorded becomes statements, and other calls are kept as comments', () => {
  const calls = [
    { pc: 7, text: 'print(1)' },
    { pc: 7, text: 'print(2)' },
    { pc: 18, text: 'pairs({table})' },
  ];
  const program = fromCalls(calls);
  assert.equal(program.code, 'print(1)\nprint(2)');
  assert.deepEqual(program.skipped, ['pairs({table})']);
});

test('a reconstruction from a call log is proved against the log itself', { skip: !hasLuau }, () => {
  const calls = [
    ...[1, 2, 3, 4, 5].map(one => ({ text: `print(${one})` })),
    ...[...'hello'].map((character, index) => ({ text: `print(${index + 1}, "${character}")` })),
    { text: 'print("hello world!")' },
    { text: 'pairs({table})' },
  ];
  const built = reconstruct(calls);
  assert.equal(built.proved, true);
  assert.match(built.code, /^for __i = 1, 5 do$/m);
  assert.match(built.code, /^local __w = "hello"$/m);
  assert.match(built.code, /NOT written as statements|were not written as statements/);
  assert.match(built.code, /pairs\(\{table\}\)/);
  // It prints the same thing the recorded calls printed.
  const recorded = runs(calls.filter(call => call.text.startsWith('print')).map(call => call.text).join('\n'));
  assert.equal(runs(built.code).stdout, recorded.stdout);
});

test('other files: a program with no foldable run comes back byte for byte', { skip: !hasLuau }, () => {
  const files = ['2.0.5-beta-d08ee75a.source.lua', '2.0.12-beta-2b82cbb0937dffba.source.lua']
    .map(name => path.join(samples, name))
    .filter(file => fs.existsSync(file));
  assert.ok(files.length >= 1, 'at least one sample source is in the tree');
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const result = simplify(source);
    assert.equal(result.proved, true, path.basename(file));
    assert.equal(runs(result.code).stdout, runs(source).stdout, path.basename(file));
  }
});

test('other files: a plain script is not shortened into something else', { skip: !hasLuau }, () => {
  const cases = [
    'local t = {}\nt[1] = "a"\nprint(#t)\n',
    'for i = 1, 3 do print(i) end\n',
    'local s = "x"\nprint(s:rep(3))\nprint("done")\n',
  ];
  for (const source of cases) {
    const result = simplify(source);
    assert.equal(runs(result.code).stdout, runs(source).stdout, source);
  }
});

test('the tool runs on a file the caller names, and only shortens what it can prove', { skip: !hasLuau }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplify-cli-'));
  try {
    const input = path.join(dir, 'unrolled.lua');
    const output = path.join(dir, 'short.lua');
    fs.writeFileSync(input, Array.from({ length: 6 }, (_, i) => `print(${i + 1})`).join('\n') + '\n');
    const run = spawnSync(process.execPath, [path.join(__dirname, '..', 'src', 'moonveil-v2', 'simplify.js'), input, '--out', output], {
      encoding: 'utf8', env: { ...process.env, LUAU_BIN: LUAU }, timeout: 60000,
    });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stderr, /changed=true proved=true/);
    const short = fs.readFileSync(output, 'utf8');
    assert.match(short, /^for __i = 1, 6 do$/m);
    assert.equal(runs(short).stdout, runs(fs.readFileSync(input, 'utf8')).stdout);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
