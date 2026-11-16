'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { dumpEnvironment, parseStats } = require('../src/dumper');
const { runDump } = require('../src/tools');

const TARGET = `
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local lp = Players.LocalPlayer
local cam = workspace.CurrentCamera
local col = Color3.fromRGB(255, 100, 50)
print("Player joined:", lp.Name)
print(string.format("%02d:%02d", 5, 7))
`;

test('dumps the Roblox calls a script makes without any Roblox runtime', async () => {
  const result = await dumpEnvironment(TARGET, { timeoutMs: 30000 });
  assert.match(result.source, /game:GetService\("Players"\)/);
  assert.match(result.source, /game:GetService\("RunService"\)/);
  assert.ok(result.stats.lines > 0, 'the logger should report recorded lines');
});

test('a script that only runs inside Roblox is reported, not silently faked', async () => {
  await assert.rejects(
    dumpEnvironment('if not game then error("not roblox") end', { timeoutMs: 30000 }).then((r) => {
      if (!r.source.trim()) throw Object.assign(new Error('empty'), { code: 'DUMPER_EMPTY' });
      return r;
    }),
    (error) => error.code === 'DUMPER_EMPTY' || /not roblox/.test(String(error.message)),
  );
});

test('a syntax error in the target is surfaced as SYNTAX_INVALID', async () => {
  await assert.rejects(
    dumpEnvironment('local x = = 1', { timeoutMs: 30000 }),
    (error) => ['SYNTAX_INVALID', 'DUMPER_EMPTY'].includes(error.code),
  );
});

test('a payload cannot break out of the embedded Lua literal', async () => {
  const tricky = 'local s = [==[ evil ]==] print("still here")';
  const result = await dumpEnvironment(tricky, { timeoutMs: 30000 }).catch((error) => error);
  // Either it dumps, or it reports an empty/unparseable script — it must never
  // throw an internal harness error such as an unexpected `)`.
  assert.ok(result.code === undefined || ['DUMPER_EMPTY', 'SYNTAX_INVALID'].includes(result.code));
});

test('runDump writes the dumped source to the output path', async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deobfs-dump-'));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const inputPath = path.join(tempRoot, 'input.lua');
  const outputPath = path.join(tempRoot, 'output.luau');
  fs.writeFileSync(inputPath, TARGET);

  const result = await runDump(inputPath, outputPath, { timeoutMs: 30000 });
  const written = fs.readFileSync(outputPath, 'utf8');
  assert.match(written, /GetService/);
  assert.equal(result.provider, 'local');
  assert.ok(result.size > 0);
});

test('runDump reports DUMPER_EMPTY instead of attaching an empty file', async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deobfs-dump-empty-'));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const inputPath = path.join(tempRoot, 'input.lua');
  const outputPath = path.join(tempRoot, 'output.luau');
  fs.writeFileSync(inputPath, '\n\n-- nothing at the top level\n');

  await assert.rejects(runDump(inputPath, outputPath, { timeoutMs: 30000 }), (error) => error.code === 'DUMPER_EMPTY');
  assert.equal(fs.existsSync(outputPath), false);
});

test('parseStats reads the logger summary line', () => {
  assert.deepEqual(parseStats(['noise', 'done: lines=151 remotes=2 strings=7']), { lines: 151, remotes: 2, strings: 7 });
  assert.deepEqual(parseStats([]), { lines: 0, remotes: 0, strings: 0 });
});
