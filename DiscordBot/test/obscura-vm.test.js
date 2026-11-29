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

test('the payload chunks are decoded with the key the file carries', () => {
  const analysis = obscura.analyze(sample);
  assert.equal(analysis.chunks, 2);
  assert.equal(analysis.keyed, 2, 'both chunks carry their own key table');
  assert.ok(analysis.chunkBytes >= 60);
  // xor of the first chunk bytes with its 8-byte key, as the dispatcher does it
  assert.deepEqual(analysis.opcodes.slice(0, 8), [160, 183, 83, 8, 26, 159, 11, 23]);
  assert.ok(analysis.opcodeDistinct > 10);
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
  assert.match(body, /does not lift the VM/);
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
