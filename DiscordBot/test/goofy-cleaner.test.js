'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cleanGoofySource } = require('../src/goofy-cleaner');

test('Goofy cleaner emits a separate syntax-checked candidate without changing the source', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'goofy-cleaner-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'decoded.lua');
  const output = path.join(dir, 'decoded.cleaned.lua');
  const original = [
    '-- UNVERIFIED GOOFY READING CANDIDATE',
    'local function callback_12(player)',
    'print("callback_99", player.Name)',
    'end',
    'service.PlayerAdded.Connect(service.PlayerAdded, callback_12)',
    '',
  ].join('\n');
  fs.writeFileSync(input, original);

  const result = await cleanGoofySource(input, output, { timeoutMs: 5000 });
  const cleaned = fs.readFileSync(output, 'utf8');
  assert.equal(fs.readFileSync(input, 'utf8'), original);
  assert.match(cleaned, /^-- Cleaned candidate; original behavior is not verified\./);
  assert.match(cleaned, /onPlayerAdded/);
  assert.match(cleaned, /"callback_99"/);
  assert.equal(result.syntax, 'lua51');
  assert.equal(result.validator, 'luaparse-lua51');
  assert.equal(result.appliedNames, 1);
  assert.equal(fs.existsSync(`${output}.report.json`), false);
  assert.equal(fs.existsSync(`${output}.calls.txt`), false);
});

test('Goofy cleaner skips oversized source before invoking Python', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'goofy-cleaner-limit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'large.lua');
  const output = path.join(dir, 'large.cleaned.lua');
  fs.writeFileSync(input, 'x'.repeat(512 * 1024 + 1));
  await assert.rejects(cleanGoofySource(input, output), { code: 'CLEANER_INPUT_LIMIT' });
  assert.equal(fs.existsSync(output), false);
});
