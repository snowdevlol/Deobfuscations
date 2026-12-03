'use strict';

// `.hook` builds a copy of a file with a logger in front. The tests below cover
// the two things that can go wrong: the payload stops being byte-identical, and
// the logger stops capturing what the wrapper decodes.
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { hookScript, MAX_PAYLOAD_BYTES } = require('../src/hook-instrument');
const { runHook } = require('../src/hook');
const { runTool } = require('../src/tools');
const { parseCommand } = require('../src/commands');
const { compileLuau, runLuau } = require('../src/polsec-compile');

const PAYLOAD = 'local hidden = "inner"\nreturn setmetatable({}, { __index = function() return hidden end })\n';
const BLOCK_END = '-- [[ end of hook block ]]';

function tmpdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hook-'));
}

test('the payload is copied byte for byte, after the hook block', () => {
  const built = hookScript(PAYLOAD, { name: 'sample.lua' });
  assert.equal(built.text.includes(PAYLOAD), true);
  const blockEnd = built.text.indexOf(BLOCK_END);
  const payloadAt = built.text.indexOf(PAYLOAD);
  assert.ok(blockEnd > 0 && payloadAt > blockEnd, 'the hook must be installed before the payload runs');
  assert.equal(built.sha256, crypto.createHash('sha256').update(PAYLOAD, 'utf8').digest('hex'));
  assert.equal(built.bytes, Buffer.byteLength(PAYLOAD, 'utf8'));
  assert.ok(built.text.includes('sha256 ' + built.sha256), 'the header names the payload it copied');
});

test('an instrumented copy still compiles as Luau', async () => {
  const built = hookScript(PAYLOAD, { name: 'sample.lua' });
  const verdict = await compileLuau(built.text);
  assert.deepEqual(verdict.errors.slice(0, 3), []);
  assert.equal(verdict.ok, true);
});

test('a payload past the size bound is refused, not truncated', () => {
  const tooBig = 'x'.repeat(MAX_PAYLOAD_BYTES + 1);
  assert.throws(() => hookScript(tooBig), error => error.code === 'HOOK_TOO_LARGE');
});

const STUBS = [
  'saved = {}',
  'function writefile(name, text) saved[#saved + 1] = { name = name, size = #text } return true end',
  'function loadstring(text) return function() return text end end',
].join('\n');

async function savedCount(source) {
  return runLuau(STUBS + '\n' + source, '(function() return #saved end)()');
}

test('a chunk handed to loadstring is captured and written out', async () => {
  const built = hookScript('loadstring(string.rep("x", 100))\nloadstring("tiny")\n', { name: 'p.lua' });
  assert.equal(await savedCount(built.text), 1);
});

test('the same chunk twice is captured once', async () => {
  const built = hookScript('loadstring(string.rep("y", 100))\nloadstring(string.rep("y", 100))\n', { name: 'p.lua' });
  assert.equal(await savedCount(built.text), 1);
});

test('wrapLoadstring = false leaves loadstring alone', async () => {
  const built = hookScript('loadstring(string.rep("z", 100))\n', { name: 'p.lua' });
  const disabled = built.text.replace('wrapLoadstring = true', 'wrapLoadstring = false');
  assert.notEqual(disabled, built.text);
  assert.equal(await savedCount(disabled), 0);
});

test('runHook writes the file and reports the payload it copied', async () => {
  const dir = tmpdir();
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'input.hook.luau');
  fs.writeFileSync(input, PAYLOAD);
  const result = await runHook(input, output, {});
  assert.equal(result.hookBuild, true);
  assert.equal(result.payloadBytes, Buffer.byteLength(PAYLOAD, 'utf8'));
  const written = fs.readFileSync(output, 'utf8');
  assert.equal(written, hookScript(PAYLOAD, { name: 'input.lua' }).text);
  assert.equal(result.bytes, Buffer.byteLength(written, 'utf8'));
  assert.match(result.hook, /not a deobfuscation/i);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('binary input is refused before anything is written', async () => {
  const dir = tmpdir();
  const input = path.join(dir, 'input.bin');
  const output = path.join(dir, 'input.hook.luau');
  fs.writeFileSync(input, Buffer.from([0x1b, 0x4c, 0x75, 0x61, 0x00, 0x01]));
  await assert.rejects(() => runHook(input, output, {}), error => error.code === 'INVALID_SOURCE');
  assert.equal(fs.existsSync(output), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('.hook is routed as a tool and rejects options', () => {
  const parsed = parseCommand('.hook https://example.com/a.lua');
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.command, '.hook');
  assert.equal(parsed.tool.key, 'hook');
  const flagged = parseCommand('.hook --deep https://example.com/a.lua');
  assert.equal(flagged.kind, 'invalid');
});

test('runTool returns the build untouched, without a final scan', async () => {
  const dir = tmpdir();
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'input.hook.luau');
  fs.writeFileSync(input, PAYLOAD);
  const result = await runTool('hook', input, output, {});
  assert.equal(result.hookBuild, true);
  assert.equal(result.universalScan, undefined);
  assert.equal(fs.readFileSync(output, 'utf8'), hookScript(PAYLOAD, { name: 'input.lua' }).text);
  fs.rmSync(dir, { recursive: true, force: true });
});
