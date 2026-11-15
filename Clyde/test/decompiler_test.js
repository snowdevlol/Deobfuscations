'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { decompile } = require('../decompiler.js');
const { remapOps, canonChunk } = require('../clyde/lift2.js');
const { rewrite } = require('../clyde/canon.js');
const { strLit } = require('../clyde/luaemit.js');

// Canonical word streams: constants, calls, conditionals, tables, varargs and
// closures with captured locals. Expected values are hand-written, not derived
// by executing the obfuscated input.
const cases = [
  [{ K: [2, 3], code: [4, 0, 4, 1, 9, 31, 1] }, 'assert(f() == 5)'],
  [{ K: [true, 1, 2], code: [4, 0, 33, 8, 4, 1, 31, 1, 4, 2, 31, 1] }, 'assert(f() == 1)'],
  [{ K: ['x', 12], code: [27, 36, 4, 0, 4, 1, 29, 31, 1] }, 'assert(f().x == 12)'],
  [{ K: ['string', 'upper', 'hello'], code: [7, 0, 4, 1, 28, 4, 2, 30, 1, 31, 1] }, 'assert(f() == "HELLO")'],
  [{ K: [], code: [40, -1, 31, -1] }, 'local a,b,c = f(4, nil, 9); assert(a == 4 and b == nil and c == 9)'],
  [{ K: [5], code: [4, 0, 6, 0, 35, 1, 31, 1], protos: [{ C: [37, 0, 31, 1], U: [[1, 0]] }] }, 'assert(f()() == 5)'],
  [{ K: ['\x0123'], code: [4, 0, 31, 1] }, 'assert(f() == string.char(1) .. "23")'],
];
const outputs = cases.map(([p]) => {
  const result = decompile(p);
  assert.strictEqual(result.success, true, result.reason);
  return result.output;
});
assert.strictEqual(strLit('\x0123'), '"\\00123"');
assert.throws(() => remapOps([43, 0], { 1: 1 }), /not in map/);
assert.throws(() => rewrite([4], () => null), /truncated/);
assert.throws(() => canonChunk([32, 3, 4, 0, 31, 0], 0, null, 1), /instruction boundary/);
assert.throws(() => canonChunk([67, 0, 31, 1], 0, null, 1), /CTX_LOAD could not be resolved/);
for (const input of [
  { K: [], code: [4] },
  { K: [], code: [99] },
  { K: [], code: [32, 3, 4, 0, 31, 0] },
  { K: [], code: [54, 0, 31, 1] },
  { K: [], code: [45, 100000000, 31, 0] },
  { K: [], code: [45, -1, 31, 0] },
  { K: [], code: ['toString'] },
  { K: [1], code: [67, 0, 31, 1] },
  { K: [], code: [35, 1, 31, 1], protos: [{ C: [37, 0, 31, 1], U: [] }] },
  { K: [], code: [31, 0], protos: [{ C: [31, 0], U: [[8, 0]] }] },
]) {
  const r = decompile(input);
  assert.strictEqual(r.success, false, JSON.stringify(input));
  assert.strictEqual(r.output, undefined);
  assert.ok(r.stage && r.reason);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-ir-'));
try {
  const input = path.join(dir, 'program.json'), output = path.join(dir, 'out.luau');
  const cli = path.join(__dirname, '..', 'decompile-ir.js');
  fs.writeFileSync(input, JSON.stringify(cases[0][0]));
  const run = spawnSync(process.execPath, [cli, input, '-o', output], { encoding: 'utf8' });
  assert.strictEqual(run.status, 0, run.stderr);
  assert.strictEqual(fs.readFileSync(output, 'utf8').trim(), outputs[0]);
  fs.unlinkSync(output);
  fs.writeFileSync(input, JSON.stringify({ K: [], code: [4] }));
  const bad = spawnSync(process.execPath, [cli, input, '-o', output], { encoding: 'utf8' });
  assert.strictEqual(bad.status, 1);
  assert.match(bad.stderr, /decompile failed/);
  assert.strictEqual(fs.existsSync(output), false);

  if (process.env.LUAU_COMPILE_EXECUTABLE || process.env.LUAU_EXECUTABLE) {
    const harness = path.join(dir, 'trusted-generated.luau');
    fs.writeFileSync(harness, cases.map(([, check], i) => `do\nlocal f = function(...)\n${outputs[i]}\nend\n${check}\nend`).join('\n'));
    if (process.env.LUAU_COMPILE_EXECUTABLE) {
      const compile = spawnSync(process.env.LUAU_COMPILE_EXECUTABLE, ['--null', harness], { encoding: 'utf8', timeout: 10000 });
      assert.strictEqual(compile.status, 0, compile.stderr);
    }
    if (process.env.LUAU_EXECUTABLE) {
      const run = spawnSync(process.env.LUAU_EXECUTABLE, [harness], { encoding: 'utf8', timeout: 10000 });
      assert.strictEqual(run.status, 0, run.stderr);
    }
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('Canonical V2 decompiler and rejection tests: OK');
