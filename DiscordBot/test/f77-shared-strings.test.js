'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { shareRepeatedLiteral } = require('../src/f77-shared-strings');
const raw = '"' + 'long literal '.repeat(6) + '\\001\\255"';
const fixture = `local a, b, c, d\nlocal __f77_shared_string = 'original'\na = ${raw}\nb = ${raw}\nc = ${raw}\nd = ${raw}\nprint(#a, a == b, c == d, __f77_shared_string)\n`;

test('hoists only repeated identical top-level assignment literals', () => {
  const output = shareRepeatedLiteral(fixture);
  assert.equal(output.split(raw).length - 1, 1);
  assert.match(output, /local __f77_shared_string1 =/);
  assert.match(output, /a = __f77_shared_string1/);
  const nested = `local function f()\na = ${raw}\nb = ${raw}\nc = ${raw}\nd = ${raw}\nend`;
  assert.equal(shareRepeatedLiteral(nested), nested);
  assert.equal(shareRepeatedLiteral(`a = ${raw}\nb = ${raw}\nc = ${raw}\n`), `a = ${raw}\nb = ${raw}\nc = ${raw}\n`);
});

test('shared literal retains trusted fixture behavior', { skip: !(process.env.F77_LUA52 && process.env.F77_LUAU) }, t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-literal-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'original.lua'), output = path.join(dir, 'output.lua');
  fs.writeFileSync(original, fixture); fs.writeFileSync(output, shareRepeatedLiteral(fixture));
  const run = (exe, file) => {
    const child = spawnSync(exe, [file], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    return child.stdout;
  };
  const expected = run(process.env.F77_LUA52, original);
  assert.equal(run(process.env.F77_LUA52, output), expected);
  assert.equal(run(process.env.F77_LUAU, output), expected);
});
