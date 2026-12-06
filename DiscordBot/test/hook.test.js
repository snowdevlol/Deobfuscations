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
  const built = hookScript(PAYLOAD, { name: 'sample.lua', plain: true });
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

// Only the per-chunk files count here; the combined file has its own test.
const STUBS = [
  'saved = {}',
  'function writefile(name, text) if name ~= "hook-capture-all.lua" then saved[#saved + 1] = name end return true end',
  'function loadstring(text) return function() return text end end',
].join('\n');

async function savedCount(source) {
  return runLuau(STUBS + '\n' + source, '(function() return #saved end)()');
}

test('a chunk handed to loadstring is captured and written out', async () => {
  const built = hookScript('loadstring(string.rep("x", 100))\nloadstring("tiny")\n', { name: 'p.lua', plain: true });
  assert.equal(await savedCount(built.text), 1);
});

test('the same chunk twice is captured once', async () => {
  const built = hookScript('loadstring(string.rep("y", 100))\nloadstring(string.rep("y", 100))\n', { name: 'p.lua', plain: true });
  assert.equal(await savedCount(built.text), 1);
});

test('wrapLoadstring = false leaves loadstring alone', async () => {
  const built = hookScript('loadstring(string.rep("z", 100))\n', { name: 'p.lua', plain: true });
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

test('.hook is routed as a tool, accepts --plain, and rejects anything else', () => {
  const parsed = parseCommand('.hook https://example.com/a.lua');
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.command, '.hook');
  assert.equal(parsed.tool.key, 'hook');
  assert.equal(parsed.hookPlain, undefined);
  const plain = parseCommand('.hook --plain https://example.com/a.lua');
  assert.equal(plain.kind, 'tool');
  assert.equal(plain.hookPlain, true);
  assert.equal(plain.remainder, 'https://example.com/a.lua');
  assert.equal(parseCommand('.hook --deep https://example.com/a.lua').kind, 'invalid');
  assert.equal(parseCommand('.hook --plain --plain x').kind, 'invalid');
});

test('--plain writes the readable logger block; the default writes the generated one', async () => {
  const dir = tmpdir();
  const input = path.join(dir, 'input.lua');
  fs.writeFileSync(input, PAYLOAD);
  const readable = path.join(dir, 'readable.luau');
  const generated = path.join(dir, 'generated.luau');
  await runHook(input, readable, { plain: true });
  await runHook(input, generated, {});
  const readableText = fs.readFileSync(readable, 'utf8');
  const generatedText = fs.readFileSync(generated, 'utf8');
  assert.match(readableText, /wrapLoadstring = true/);
  assert.match(readableText, /hook-capture-all\.lua/);
  assert.doesNotMatch(generatedText.slice(0, 12000), /wrapLoadstring = true/);
  assert.ok(generatedText.includes(PAYLOAD), 'the payload is still appended byte for byte');
  assert.ok(readableText.length < generatedText.length);
  fs.rmSync(dir, { recursive: true, force: true });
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

// The executor surface a stronger build is expected to use: a clipboard, files,
// an HTTP call and a scheduler that runs the summary at the end.
const STRONG_STUBS = [
  'clipboard = nil',
  'function setclipboard(text) clipboard = text end',
  'written = {}',
  'function writefile(name, text) written[name] = text return true end',
  'function loadstring(text) return function() return text end end',
  // Short on purpose: a long answer would itself be captured as source, which
  // would renumber the chunks this test asserts on.
  'function HttpGet() return "ok" end',
  'task = { delay = function(_, fn) fn() end }',
].join('\n');

async function strongRun(payload, expression) {
  const built = hookScript(payload, { name: 'p.lua', plain: true });
  return runLuau(STRONG_STUBS + '\n' + built.text, expression);
}

test('the capture is copied to the clipboard automatically', async () => {
  const body = 'local secret = "hidden body that is long enough"\nprint(secret)\n';
  const clipboard = await strongRun(`loadstring([==[${body}]==])\n`, 'clipboard or ""');
  assert.equal(typeof clipboard, 'string');
  assert.ok(clipboard.includes(body.trim()), 'the clipboard carries the decrypted body');
});

test('one combined file holds every capture, with the URLs the file touched', async () => {
  const first = 'first decoded body, comfortably over thirty two bytes';
  const second = 'second decoded body, also comfortably over thirty two bytes';
  const payload = `HttpGet("https://polsec.net/gate")\nloadstring([==[${first}]==])\nloadstring([==[${second}]==])\n`;
  const combined = await strongRun(payload, 'written["hook-capture-all.lua"] or ""');
  assert.ok(combined.includes(first), 'first chunk');
  assert.ok(combined.includes(second), 'second chunk');
  assert.ok(combined.includes('urls seen: https://polsec.net/gate'), 'the URL log is in the same file');
  assert.match(combined, /-- ===== captured source 1 from loadstring chunk/);
  const perChunk = await strongRun(payload, '(written["hook-capture-1.lua"] and written["hook-capture-2.lua"]) and "both" or "missing"');
  assert.equal(perChunk, 'both');
});

test('a chunk that fails to compile is reported, then the same error is raised', async () => {
  const built = hookScript('loadstring("this chunk is broken for the test, over 32 bytes")()\n', { name: 'p.lua', plain: true });
  const stubs = STRONG_STUBS.replace(
    'function loadstring(text) return function() return text end end',
    'function loadstring() return function() error("syntax error: unexpected symbol") end end',
  );
  await assert.rejects(
    () => runLuau(stubs + '\n' + built.text, '1'),
    error => /syntax error: unexpected symbol/.test(String(error.message)),
  );
});

test('relayErrors = false leaves a failing chunk exactly as it was', async () => {
  const built = hookScript('loadstring("this chunk is broken for the test, over 32 bytes")()\n', { name: 'p.lua', plain: true });
  const text = built.text.replace('relayErrors = true', 'relayErrors = false');
  assert.notEqual(text, built.text);
  const stubs = STRONG_STUBS.replace(
    'function loadstring(text) return function() return text end end',
    'function loadstring() return function() error("syntax error: unexpected symbol") end end',
  );
  await assert.rejects(() => runLuau(stubs + '\n' + text, '1'), /syntax error/);
});

test('a broken writefile or setclipboard does not stop the script', async () => {
  const built = hookScript('loadstring([==[a body long enough to be captured by the hook]==])\nreturn "payload-finished"\n', { name: 'p.lua', plain: true });
  const stubs = [
    'function setclipboard() error("clipboard unavailable") end',
    'function writefile() error("disk full") end',
    'function loadstring(text) return function() return text end end',
    'task = { delay = function(_, fn) fn() end }',
  ].join('\n');
  const result = await runLuau(stubs + '\n' + built.text, '1');
  assert.equal(result, 1);
});

test('request response table body is captured without changing its return value', async () => {
  const stub = `written = {}
function writefile(name, text) written[name] = text end
function request(opts) return {Body=string.rep('x', 40), StatusCode=200, marker='intact'} end`;
  const built = hookScript(`local r = request({Url='https://example.org/'})\nresultMarker = r.marker`, {plain:true});
  const result = await runLuau(stub + '\n' + built.text, `(function() return resultMarker .. ':' .. tostring(string.find(written['hook-capture-all.lua'] or '', string.rep('x',40), 1, true) ~= nil) end)()`);
  assert.equal(result, 'intact:true');
});

test('URL control characters cannot escape the combined output comment', async () => {
  const stub = `written = {}
function writefile(name,text) written[name]=text end
function request(opts) return {Body=string.rep('x',40), StatusCode=200} end`;
  const built = hookScript(`request({Url='https://example.org/\\nprint(123)'})`, {plain:true});
  const combined = await runLuau(stub + '\n' + built.text, `written['hook-capture-all.lua'] or ''`);
  assert.ok(combined.includes('https://example.org/ print(123)'));
  assert.doesNotMatch(combined, /\nprint\(123\)/);
});
