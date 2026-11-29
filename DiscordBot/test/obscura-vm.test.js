'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const obscura = require('../src/obscura-vm');
const sample = fs.readFileSync(path.join(__dirname, '..', '..', 'Samples', 'obscura-luaxen', 'vo3pal', 'protected.luau'), 'utf8');

test('the payload shape is recognised from structure, with its format marker', () => {
  const analysis = obscura.analyze(sample);
  assert.equal(analysis.detected, true);
  assert.equal(analysis.header, '[c6736349db9021c8]');
  assert.ok(analysis.signals.includes('header'));
  assert.ok(analysis.signals.includes('wrap32'), 'the 32-bit wrap is part of the generated dispatcher');
  assert.notEqual(analysis.confidence, 'low');
});

test('the payload is described by its strings and constants, not by a fake decode', () => {
  const analysis = obscura.analyze(sample);
  assert.equal(analysis.detected, true);
  assert.equal(analysis.kind, 'payload');
  assert.equal(Object.hasOwn(analysis, 'opcodes'), false, 'no decoded opcode stream is produced');
  assert.equal(Object.hasOwn(analysis, 'chunks'), false);
  assert.ok(analysis.strings.length >= 5);
  const body = obscura.report(analysis);
  assert.doesNotMatch(body, /opcodes|chunks|decoded with their own key/);
  assert.match(body, /only the strings and/);
});

test('the strings and constants the payload uses are recovered', () => {
  const analysis = obscura.analyze(sample);
  assert.ok(analysis.strings.includes('VM: bad opcode '));
  assert.ok(analysis.strings.includes('VM: integrity check failed'));
  assert.ok(analysis.numbers.includes('4294967296'));
  assert.equal(analysis.blobs.length >= 1, true);
});

test('the report is a Lua program that returns a table', async () => {
  const analysis = obscura.analyze(sample);
  const body = obscura.report(analysis);
  assert.match(body, /^-- Obscura VM static analysis/);
  assert.match(body, /NOT a decompiled program/);
  assert.match(body, /What the protected body does is not recovered here/);
  assert.match(body, /format = "obscura-vm-report"/);
  assert.match(body, /decompiled = false/);
  const Parser = require('tree-sitter');
  const parser = new Parser();
  parser.setLanguage(require('tree-sitter-luau'));
  const tree = parser.parse(body);
  assert.equal(tree.rootNode.hasError, false, 'the report must parse as Luau');
});

test('an unrelated script is refused instead of described', async () => {
  assert.equal(obscura.analyze('print("hello")').detected, false);
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'obs-test-'));
  try {
    const input = path.join(dir, 'in.lua');
    await fs.promises.writeFile(input, 'local x = 1\nreturn x\n');
    const error = await obscura.analyzeToFile(input, path.join(dir, 'out.lua')).catch(caught => caught);
    assert.equal(error.code, 'OBSCURA_NOT_DETECTED');
    assert.equal(fs.existsSync(path.join(dir, 'out.lua')), false);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('escaped byte literals are decoded, and printable runs are extracted', () => {
  assert.deepEqual([...obscura.unescape('\\228\\051\\065')], [228, 51, 65]);
  assert.deepEqual([...obscura.unescape('\\x41\\x42')], [65, 66]);
  assert.deepEqual(obscura.printableRuns(Buffer.from('ab\x01hello', 'latin1')), ['hello']);
});

test('.obs attaches the report under a name that says what it is', async () => {
  const download = require('../src/download');
  const original = download.downloadFromUrl;
  download.downloadFromUrl = async () => ({ buffer: Buffer.from(sample, 'utf8'), name: 'protected.luau' });
  const sent = [];
  try {
    const { handleMessage } = require('../src/index');
    const channel = { send: async payload => {
      if (payload.files) sent.push({ name: payload.files[0].name, body: fs.readFileSync(payload.files[0].attachment, 'utf8') });
      else sent.push(payload);
      return { attachments: { size: payload.files ? payload.files.length : 0 } };
    } };
    const status = { id: 'obs-status', channel, editable: true, delete: async () => {}, edit: async payload => { sent.push(payload); return status; } };
    await handleMessage({ content: '.obs https://example.org/protected.luau', attachments: { values: () => [] },
      author: { id: 'obs-e2e', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel, reply: async () => status });
    const file = sent.find(item => item && item.name);
    assert.ok(file, 'the report is attached');
    assert.match(file.name, /\.obscura\.report\.luau$/);
    assert.match(file.body, /obscura-vm-report/);
  } finally { download.downloadFromUrl = original; }
});

test('a real bootstrap is read field by field, not called unknown', () => {
  const bootstrap = fs.readFileSync(path.join(__dirname, 'fixtures', 'obscura-bootstrap-v5.lua'), 'utf8');
  const analysis = obscura.analyze(bootstrap);
  assert.equal(analysis.kind, 'bootstrap');
  assert.equal(analysis.base, 'https://api.obscuravm.com');
  assert.equal(analysis.project, '58cf548d5b1a9b5e99b00a690e8ed363cd2f50f71795975a');
  assert.match(analysis.download, /\/download$/);
  // The bootstrap computes its own challenge: h = (h * 31 + byte) % 16777213.
  assert.equal(analysis.challenge, '277927');
  assert.deepEqual(analysis.keys, ['bb0a59876a2f8f1f', '8044685fc23a839a']);
  assert.deepEqual(analysis.clientChecks, ['uid', 'pid', 'plr', 'exec', 'hwid']);
  assert.ok(analysis.protections.includes('antiHookProbe'));
  assert.ok(analysis.protections.includes('roundTripToken'));
  assert.equal(analysis.score >= 90, true);
});

test('the bootstrap report is Lua, and says the payload is not in the file', () => {
  const bootstrap = fs.readFileSync(path.join(__dirname, 'fixtures', 'obscura-bootstrap-v5.lua'), 'utf8');
  const body = obscura.report(obscura.analyze(bootstrap));
  assert.match(body, /format = "obscura-bootstrap-report"/);
  assert.match(body, /payloadRequiresClient = true/);
  assert.match(body, /NOT the protected script/);
  assert.doesNotMatch(body, /decompiled = true/);
  const Parser = require('tree-sitter');
  const parser = new Parser();
  parser.setLanguage(require('tree-sitter-luau'));
  assert.equal(parser.parse(body).rootNode.hasError, false);
});

test('a file that is neither shape is explained, never an internal error', () => {
  const { userError } = require('../src/index');
  const text = userError(Object.assign(new Error('neither shape'), { code: 'OBSCURA_NOT_DETECTED' }), 'en');
  assert.doesNotMatch(text, /internal error/i);
  assert.match(text, /neither an Obscura VM payload nor an Obscura bootstrap/);
  assert.match(text, /\.detect/);
  // Oversized or empty input is its own answer, not a generic failure.
  const limit = userError(Object.assign(new Error('too big'), { code: 'OBSCURA_INPUT' }), 'en');
  assert.doesNotMatch(limit, /internal error/i);
  assert.match(limit, /empty or larger than/);
});

test('the one-line loader is named, with the entry it points at', () => {
  const loader = fs.readFileSync(path.join(__dirname, 'fixtures', 'obscura-loader.lua'), 'utf8');
  const analysis = obscura.analyze(loader);
  assert.equal(analysis.kind, 'loader');
  assert.equal(analysis.endpoint, 'https://api.obscuravm.com');
  assert.equal(analysis.scriptId, '8574986361760759157');
  assert.equal(analysis.url, 'https://api.obscuravm.com/scripts/8574986361760759157');
  const body = obscura.report(analysis);
  assert.match(body, /format = "obscura-loader-report"/);
  assert.match(body, /script is behind this URL, not in this file/);
  const Parser = require('tree-sitter');
  const parser = new Parser();
  parser.setLanguage(require('tree-sitter-luau'));
  assert.equal(parser.parse(body).rootNode.hasError, false);
});

test('the decoy bootstrap says it is a decoy', () => {
  const decoy = fs.readFileSync(path.join(__dirname, 'fixtures', 'obscura-decoy-bootstrap.lua'), 'utf8');
  const analysis = obscura.analyze(decoy);
  assert.equal(analysis.kind, 'bootstrap');
  assert.equal(analysis.decoy, true);
  assert.match(obscura.report(analysis), /decoy variant a detected client is handed/);
});

test('the engine runs both shapes and refuses a third', async () => {
  const tools = require('../src/tools');
  const { parseCommand } = require('../src/commands');
  assert.equal(parseCommand('.obs https://example.org/x').tool.key, 'obscura');
  assert.equal(parseCommand('.obsc').tool.key, 'obscura');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'obs-engine-'));
  try {
    for (const [fixture, format] of [['obscura-loader.lua', 'obscura-loader-report'], ['obscura-vm-payload.lua', 'obscura-vm-report']]) {
      const input = path.join(dir, fixture);
      await fs.promises.writeFile(input, fs.readFileSync(path.join(__dirname, 'fixtures', fixture)));
      const output = path.join(dir, `${fixture}.out.lua`);
      const result = await tools.runTool('obscura', input, output, {});
      assert.equal(result.provider, 'local');
      assert.match(fs.readFileSync(output, 'utf8'), new RegExp(format));
    }
    const plain = path.join(dir, 'plain.lua');
    await fs.promises.writeFile(plain, 'local x = 1\n');
    const error = await tools.runTool('obscura', plain, path.join(dir, 'plain.out.lua'), {}).catch(caught => caught);
    assert.equal(error.code, 'OBSCURA_NOT_DETECTED');
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('a payload recovered from inside a larger file says where it was', async () => {
  const payload = fs.readFileSync(path.join(__dirname, 'fixtures', 'obscura-vm-payload.lua'), 'utf8');
  const container = `<html><body><script>var loader = 1;</script>\n${payload}\n</body></html>`;
  const analysis = obscura.embedded(container, obscura.analyze);
  assert.equal(analysis.embedded, true);
  assert.ok(analysis.offset > 0);
  const body = obscura.report(analysis);
  assert.match(body, /Recovered from inside a larger file at offset/);
  assert.match(body, /embeddedAt = \d+/);

  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'obs-embedded-'));
  try {
    const input = path.join(dir, 'page.html');
    await fs.promises.writeFile(input, container);
    const output = path.join(dir, 'out.lua');
    const result = await require('../src/tools').runTool('obscura', input, output, {});
    assert.equal(result.obscura.kind, 'payload');
    assert.match(fs.readFileSync(output, 'utf8'), /embeded|embeddedAt/);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});

test('.obs on an entry URL reads what the host hands out, not the decoy', async () => {
  const scriptHost = require('../src/script-host');
  const original = scriptHost.fetchScriptHost;
  const bootstrap = fs.readFileSync(path.join(__dirname, 'fixtures', 'obscura-bootstrap-v5.lua'), 'utf8');
  scriptHost.fetchScriptHost = async () => {
    throw Object.assign(new Error('refused'), {
      code: 'OBSCURA_PAYLOAD_REFUSED', bootstrap,
      attempts: [{ profile: 'roblox-executor', status: 200, ok: false, reason: 'OBSCURA_PAYLOAD_REFUSED' }],
    });
  };
  const sent = [];
  try {
    const { handleMessage } = require('../src/index');
    const channel = { send: async payload => {
      if (payload.files) sent.push({ name: payload.files[0].name, body: fs.readFileSync(payload.files[0].attachment, 'utf8') });
      else sent.push(payload);
      return { attachments: { size: payload.files ? payload.files.length : 0 } };
    } };
    const status = { id: 'obs-entry', channel, editable: true, delete: async () => {}, edit: async payload => { sent.push(payload); return status; } };
    await handleMessage({ content: '.obs https://api.obscuravm.com/scripts/8329488671867840265', attachments: { values: () => [] },
      author: { id: 'obs-entry', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel, reply: async () => status });
    const file = sent.find(item => item && item.name);
    assert.match(file.name, /obscura\.report\.lua$/);
    assert.match(file.body, /obscura-bootstrap-report/);
    assert.match(file.body, /challenge = "277927"/);
    const text = JSON.stringify(sent);
    assert.doesNotMatch(text, /Hostile file detected/, 'the bot does not call its own fetch an attack');
    assert.match(text, /bootstrap/);
  } finally { scriptHost.fetchScriptHost = original; }
});

test('a bootstrap report ends with the entry and what it answers, in the reply too', async () => {
  const tools = require('../src/tools');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'obs-next-'));
  try {
    const input = path.join(dir, 'bootstrap.lua');
    await fs.promises.writeFile(input, fs.readFileSync(path.join(__dirname, 'fixtures', 'obscura-bootstrap-v5.lua')));
    const output = path.join(dir, 'out.lua');
    const result = await tools.runTool('obscura', input, output, {});
    assert.equal(result.obscura.kind, 'bootstrap');
    assert.match(result.obscura.download, /\/download$/);
    assert.equal(result.obscura.challenge, '277927');
    const body = fs.readFileSync(output, 'utf8');
    assert.match(body, /nextStep = \{/);
    assert.match(body, /answers the game client that plays the script/);
    assert.match(body, /howToProceed/);
  } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
});
