'use strict';
// Static tests use trusted snippets/fixtures. Never execute protected payloads.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { lex, WATERMARK } = require('../ClydeDecomplier');
const { restoreClydeOutput, MAX_SOURCE_BYTES } = require('../clyde/postprocess');
const { deobfuscateClyde } = require('../clyde_static_deob');
const { validateLift } = require('../clyde/inner_vm/validate');

const tokenPairs = source => lex(source).filter(t => t.type !== 'eof').map(t => [t.type, t.value]);
const examples = [
  'local x=1\nreturn x\n',
  // The restorer's default simplifier turns this into false, changing nil.
  'local x = false\nreturn x or nil\n',
  'local s = "-- not a comment"\nreturn s\n',
  'local function __clyde_vm_op68(a, b) return a + b end\nreturn __clyde_vm_op68(2, 3)\n',
  'local t = {1, 2}\nlocal function f() return t end\n;(f()).x = 3\nreturn t.x\n',
];
for (const source of examples) {
  const result = restoreClydeOutput(source);
  assert.strictEqual(result.applied, true, result.reason);
  assert.ok(result.output.startsWith(WATERMARK + '\n'));
  assert.deepStrictEqual(tokenPairs(result.output), tokenPairs(source));
  assert.strictEqual(validateLift(result.output).ok, true);
}
for (const source of ['--!strict\nreturn 1\n', 'return 1 -- keep this comment\n', 'return (\n', ' '.repeat(MAX_SOURCE_BYTES + 1) + 'return 1']) {
  const result = restoreClydeOutput(source);
  assert.strictEqual(result.applied, false);
  assert.strictEqual(result.output, source);
}
// Both larger arithmetic helpers and a returned closure survive the formatter.
for (const file of ['stack-v2-nested.lua', 'stack-v2-site-maximum.lua', 'stack-v2-protecth.lua']) {
  const input = fs.readFileSync(path.join(__dirname, 'fixtures', file), 'utf8');
  const lifted = deobfuscateClyde(input);
  assert.strictEqual(lifted.success, true, lifted.error);
  const result = restoreClydeOutput(lifted.output);
  assert.strictEqual(result.applied, true, file + ': ' + result.reason);
  assert.deepStrictEqual(tokenPairs(result.output), tokenPairs(lifted.output));
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-restorer-'));
try {
  const cli = path.join(__dirname, '../cli.js');
  const fixture = path.join(__dirname, 'fixtures/stack-v2-site-maximum.lua');
  const out = path.join(dir, 'restored.lua'), original = path.join(dir, 'original.lua');
  const call = args => spawnSync(process.execPath, [cli, fixture, ...args], { encoding: 'utf8', timeout: 30000 });
  const run = call(['-o', out]);
  assert.strictEqual(run.status, 0, run.stderr);
  assert.match(run.stdout, /Clyde restorer: (formatted|restored)/);
  assert.ok(fs.readFileSync(out, 'utf8').startsWith(WATERMARK + '\n'));
  const raw = call(['-o', original, '--no-restore']);
  assert.strictEqual(raw.status, 0, raw.stderr);
  const expected = deobfuscateClyde(fs.readFileSync(fixture, 'utf8'));
  assert.strictEqual(fs.readFileSync(original, 'utf8'), expected.output);
  assert.deepStrictEqual(tokenPairs(fs.readFileSync(out, 'utf8')), tokenPairs(expected.output));
  // The supplied standalone CLI remains usable for already decrypted output.
  const standalone = path.join(dir, 'standalone.lua');
  const child = spawnSync(process.execPath, [path.join(__dirname, '../ClydeDecomplier.js'), original,
    '-o', standalone, '--keep-vm', '--no-guess'], { encoding: 'utf8', timeout: 30000 });
  assert.strictEqual(child.status, 0, child.stderr);
  assert.ok(fs.readFileSync(standalone, 'utf8').startsWith(WATERMARK + '\n'));

  // Differential execution uses only the handcrafted snippets above.
  let executions = 0;
  for (const exe of [process.env.LUAU_EXECUTABLE, process.env.LUA_EXECUTABLE]) {
    if (!exe) continue;
    for (const source of examples) {
      const transformed = restoreClydeOutput(source).output;
      const harness = `local function before()\n${source}\nend\nlocal function after()\n${transformed}\nend\nassert(before() == after())\n`;
      const file = path.join(dir, 'trusted.lua'); fs.writeFileSync(file, harness);
      const result = spawnSync(exe, [file], { encoding: 'utf8', timeout: 10000 });
      assert.strictEqual(result.status, 0, result.stderr || result.stdout || String(result.error));
      executions++;
    }
  }
  console.log(`Clyde postprocessor: OK${executions ? ` (${executions} runtime comparisons)` : ' (runtime not configured)'}`);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
