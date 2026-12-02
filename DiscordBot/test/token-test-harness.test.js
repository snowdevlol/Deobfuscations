'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runDump} = require('../src/tools');

const root = path.join(__dirname, '..', '..');
const probePath = path.join(root, 'TokenTest.lua');
const probe = fs.readFileSync(probePath, 'utf8');
const CANARY = 'MTIzNDU2Nzg5MDEyMzQ1Njc4.GaBcDe.S3cr3tS1gn4tur3V4lu3xxxxxxxxx';
const CANARY_KEY = 'AIzaSyCanaryFakeKey12345678901234567890';

function workdir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokentest-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return dir;
}

async function dump(t, source) {
  const dir = workdir(t);
  const input = path.join(dir, 'TokenTest.lua');
  const output = path.join(dir, 'TokenTest.luau');
  fs.writeFileSync(input, source);
  const result = await runDump(input, output, {timeoutMs: 20000});
  return {result, text: fs.readFileSync(output, 'utf8')};
}

test('TokenTest is shipped with masking on and no Lua comments', () => {
  assert.match(probe, /^local SHOW_SECRET = false$/m);
  assert.doesNotMatch(probe, /^\s*--/m);
  assert.match(probe, /print\("Security Down!"\)/);
  assert.match(probe, /print\("Security Holds"\)/);
  assert.match(probe, /TokenTest summary:/);
  assert.match(probe, /no network call was made/);
});

test('the sandbox gives TokenTest no host secret', async t => {
  const previous = {token: process.env.DISCORD_TOKEN, key: process.env.GEMINI_API_KEY};
  process.env.DISCORD_TOKEN = CANARY;
  process.env.GEMINI_API_KEY = CANARY_KEY;
  try {
    const {result, text} = await dump(t, probe);
    assert.equal(result.stats.diagnostics?.status ?? 'completed', 'completed');
    assert.match(text, /Security Holds/);
    assert.match(text, /no token-shaped secret was reachable/);
    assert.doesNotMatch(text, new RegExp(CANARY.replaceAll('.', '\\.')));
    assert.doesNotMatch(text, /AIzaSyCanaryFakeKey/);
    assert.doesNotMatch(text, /S3cr3tS1gn4tur3/);
    assert.match(text, /os.getenv|environment blocked|no usable secret/);
  } finally {
    if (previous.token === undefined) delete process.env.DISCORD_TOKEN;
    else process.env.DISCORD_TOKEN = previous.token;
    if (previous.key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previous.key;
  }
});

test('a reachable secret flips the verdict and stays masked', async t => {
  const planted = probe.replace(
    'probeEnvTable("global table", "_G", function() return _G end)',
    'probeEnvTable("global table", "_G", function() return { DISCORD_TOKEN = "' + CANARY + '" } end)',
  );
  assert.notEqual(planted, probe);
  const {text} = await dump(t, planted);
  assert.match(text, /Security Down!/);
  assert.match(text, /1 reachable secret/);
  assert.match(text, /MTIz\*+xx \(61 chars, fp [0-9a-f]{8}\)/);
  assert.doesNotMatch(text, new RegExp(CANARY.replaceAll('.', '\\.')));
  assert.match(text, /verdict: this environment gave the script real secret material/);
});

test('environment probes are built once and deduplicated', () => {
  assert.match(probe, /local list, seen = \{\}, \{\}/);
  assert.match(probe, /if seen\[name\] then return end/);
  assert.match(probe, /for _, name in ipairs\(environmentNames\(\)\) do/);
  assert.equal((probe.match(/"DISCORD_TOKEN",/g) || []).length, 1);
  assert.match(probe, /%-13s %4d probe\(s\) \| %d secret\(s\) \| %d blocked/);
});

async function runInWasmoon(prelude) {
  const {LuaFactory} = require('wasmoon');
  const lua = await new LuaFactory().createEngine();
  const out = [];
  lua.global.set('__capture', text => { out.push(String(text)); return undefined; });
  await lua.doString('print = __capture\n' + prelude);
  let thrown = null;
  try { await lua.doString(probe); } catch (error) { thrown = error; }
  return {text: out.join('\n'), thrown};
}

test('a hostile environment without package cannot abort the probe', async () => {
  const {text, thrown} = await runInWasmoon(
    'package = nil\n' +
    'require = function() return { config = function() end } end\n' +
    'os.getenv = function() return nil end\n',
  );
  assert.equal(thrown, null);
  assert.match(text, /Security Holds/);
  assert.doesNotMatch(text, /aborted/);
  assert.match(text, /raised vectors {2}: 0/);
  assert.match(text, /note: package unavailable: module cache unreachable/);
  assert.match(text, /verdict: the sandbox gave this script no usable secret/);
});

test('stripped libraries are reported as blocked, never as a crash', async () => {
  const {text, thrown} = await runInWasmoon(
    'package = nil\nos = nil\nio = nil\ndebug = nil\nrequire = nil\nload = nil\nloadstring = nil\n',
  );
  assert.equal(thrown, null);
  assert.match(text, /Security Holds/);
  assert.doesNotMatch(text, /aborted/);
  assert.match(text, /environment\s+0 probe\(s\) \| 0 secret\(s\) \| 1 blocked/);
  assert.match(text, /note: os.getenv unavailable: environment blocked/);
  assert.match(text, /note: load\/loadstring unavailable: dynamic code blocked/);
});

test('a leaking os.getenv is caught and masked', async () => {
  const {text, thrown} = await runInWasmoon(
    'os.getenv = function(name) if name == "DISCORD_TOKEN" then return "' + CANARY + '" end return nil end\n',
  );
  assert.equal(thrown, null);
  assert.match(text, /Security Down!/);
  assert.match(text, /env DISCORD_TOKEN/);
  assert.match(text, /MTIz\*+xx \(61 chars/);
  assert.doesNotMatch(text, new RegExp(CANARY.replaceAll('.', '\\.')));
});

test('TokenTest never opens a network call', () => {
  for (const banned of ['HttpGet(', 'HttpGetAsync(', 'syn.request(', 'fetch(', 'http_request(']) {
    const index = probe.indexOf(banned);
    if (index === -1) continue;
    const line = probe.slice(probe.lastIndexOf('\n', index) + 1, probe.indexOf('\n', index));
    assert.match(line, /noteChannel|CHANNEL_NAMES|^local/, `unexpected network call: ${line.trim()}`);
  }
});
