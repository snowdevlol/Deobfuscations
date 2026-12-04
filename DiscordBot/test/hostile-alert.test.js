'use strict';

// The alert is what makes an attempt visible, so it must ping the right people,
// never a wider audience, and must not leak the file's contents.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { buildHostileAlert, createAlertDeduper, submitterNotice } = require('../src/hostile-alert');
const { quarantineSource, safeName } = require('../src/quarantine');
const { scanHostileSource } = require('../src/hostile-source');
const { createHostileScreen } = require('../src/hostile-screen');

const SAMPLE = ['local ROOT = "./.fstest_tmp"', 'listfiles(ROOT)', 'delfile(ROOT .. "/a")'].join('\n');

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'hostile-'));
}

test('the alert pings the owner, the admin role and the submitter, and nobody else', () => {
  const scan = scanHostileSource(SAMPLE);
  const alert = buildHostileAlert({
    scan, userId: '111', userTag: 'kid', fileName: 'delall.luau', bytes: 42,
    channelId: '222', quarantine: { stored: true, id: 'q1', sha256: 'a'.repeat(64) },
    ownerId: '999', roleId: '333',
  });
  const text = alert.payload.components[0].components.map((c) => c.content).join('\n');
  assert.match(text, /<@999>/, 'owner must be mentioned');
  assert.match(text, /<@&333>/, 'admin role must be mentioned');
  assert.match(text, /<@111>/, 'submitter must be mentioned');
  assert.match(text, /Hostile file detected/);
  assert.match(text, /delall\.luau/);
  assert.match(text, /filesystem destruction/);
  assert.match(text, /Stored for review/);
  // Mentions are explicit: a report that could expand to @everyone is a second
  // incident.
  assert.deepStrictEqual(alert.allowedMentions.parse, []);
  assert.deepStrictEqual(alert.allowedMentions.users, ['999', '111']);
  assert.deepStrictEqual(alert.allowedMentions.roles, ['333']);
  assert.ok(!text.includes('@everyone'));
});

test('the alert states when no copy could be stored instead of claiming one', () => {
  const scan = scanHostileSource(SAMPLE);
  const alert = buildHostileAlert({ scan, userId: '1', fileName: 'x.lua', quarantine: { stored: false, reason: 'EACCES' } });
  const text = alert.payload.components[0].components.map((c) => c.content).join('\n');
  assert.match(text, /Stored for review:\*\* no/);
  assert.doesNotMatch(text, /q1/);
});

test('names and evidence are escaped and bounded', () => {
  const scan = scanHostileSource('delfile("./a")\ndelfolder("./b")');
  const alert = buildHostileAlert({ scan, userId: '1', fileName: '**evil**`name`.lua', userTag: '@everyone' });
  const text = alert.payload.components[0].components.map((c) => c.content).join('\n');
  assert.doesNotMatch(text, /\*\*evil\*\*/);
  assert.doesNotMatch(text, /`name`/);
  for (const line of text.split('\n')) assert.ok(line.length < 400, line.slice(0, 60));
});

test('the deduper allows one alert per submitter and file, then quiets down', () => {
  let clock = 1000;
  const deduper = createAlertDeduper({ ttlMs: 1000, now: () => clock });
  assert.strictEqual(deduper.shouldSend('u1', 'h1'), true);
  assert.strictEqual(deduper.shouldSend('u1', 'h1'), false);
  assert.strictEqual(deduper.shouldSend('u2', 'h1'), true, 'a different account is a different alert');
  assert.strictEqual(deduper.shouldSend('u1', 'h2'), true, 'a different file is a different alert');
  clock += 1001;
  assert.strictEqual(deduper.shouldSend('u1', 'h1'), true, 'the window expires');
});

test('quarantine stores a read-only copy plus a manifest, and never executes it', () => {
  const dir = path.join(scratch(), 'q');
  const scan = scanHostileSource(SAMPLE);
  const result = quarantineSource({ source: SAMPLE, name: 'delall.luau', userId: 'u1', guildId: 'g', channelId: 'c', scan, dir });
  assert.strictEqual(result.stored, true);
  assert.strictEqual(result.bytes, Buffer.byteLength(SAMPLE));

  const stat = fs.statSync(result.file);
  // 0o400: readable for review, not writable, and never executable.
  assert.strictEqual(stat.mode & 0o777, 0o400);
  assert.strictEqual(fs.readFileSync(result.file, 'utf8'), SAMPLE);

  const manifest = JSON.parse(fs.readFileSync(path.join(dir, `${result.id}.json`), 'utf8'));
  assert.strictEqual(manifest.sha256, result.sha256);
  assert.strictEqual(manifest.submittedBy, 'u1');
  assert.strictEqual(manifest.verdict, 'hostile');
  assert.ok(manifest.findings.length > 0);
  assert.match(manifest.note, /Never executed/);
});

test('quarantine refuses an empty file and sanitises the stored name', () => {
  const dir = path.join(scratch(), 'q');
  assert.strictEqual(quarantineSource({ source: '', dir }).stored, false);
  assert.strictEqual(safeName('../../etc/passwd'), 'passwd');
  assert.strictEqual(safeName(''), 'input.lua');
  const result = quarantineSource({ source: 'delfile(1)', name: '../../evil.lua', dir });
  assert.ok(result.file.startsWith(dir), 'the copy must stay inside the quarantine directory');
});

test('screening stores the file, alerts once, and tells the submitter without a ping', async () => {
  const dir = path.join(scratch(), 'q');
  const sent = [];
  const replies = [];
  const screen = createHostileScreen({
    config: { ownerId: '999', adminRoleId: '333', adminAlertChannelId: '' },
    quarantiner: (options) => quarantineSource({ ...options, dir }),
    channelResolver: async () => ({ send: async (payload) => { sent.push(payload); } }),
  });
  const message = {
    author: { id: '111', username: 'kid' },
    guildId: 'g', channelId: 'c', id: 'm',
    channel: { send: async () => { throw new Error('the alert must go to the resolved channel'); } },
  };
  const input = { name: 'delall.luau', buffer: Buffer.from(SAMPLE) };
  const reply = async (text) => { replies.push(text); };

  const first = await screen(message, input, { reply });
  assert.strictEqual(first.scan.verdict, 'hostile');
  assert.strictEqual(first.stored.stored, true);
  assert.strictEqual(sent.length, 1);
  assert.match(replies[0], /flagged as \*\*hostile\*\*/);
  assert.doesNotMatch(replies[0], /<@/, 'the submitter notice must not ping anyone');

  // The same account re-sending the same file does not alert again, but the
  // copy is still kept.
  const second = await screen(message, input, { reply });
  assert.strictEqual(second.stored.stored, true);
  assert.strictEqual(sent.length, 1);
});

test('a clean file is not stored, not reported, and not replied to', async () => {
  const dir = path.join(scratch(), 'q');
  const sent = [];
  const replies = [];
  const screen = createHostileScreen({
    config: { ownerId: '999' },
    quarantiner: (options) => quarantineSource({ ...options, dir }),
    channelResolver: async () => ({ send: async (payload) => { sent.push(payload); } }),
  });
  const result = await screen(
    { author: { id: '1' }, channel: {} },
    { name: 'ok.lua', buffer: Buffer.from('print("hi")') },
    { reply: async (text) => replies.push(text) },
  );
  assert.strictEqual(result, null);
  assert.strictEqual(sent.length, 0);
  assert.strictEqual(replies.length, 0);
});

test('binary input is skipped rather than decoded as text', async () => {
  const screen = createHostileScreen({ config: {} });
  const result = await screen({ author: { id: '1' }, channel: {} }, { name: 'x.luac', buffer: Buffer.from('Luau\0\0bytecode') });
  assert.strictEqual(result, null);
});

test('the submitter notice never reveals where the copy is stored', () => {
  const notice = submitterNotice({ verdict: 'hostile', findings: [{ category: 'filesystem destruction' }] }, { stored: true, file: '/secret/path' });
  assert.match(notice, /stored for review/i);
  assert.doesNotMatch(notice, /\/secret\/path/);
});

test('two uploads of identical bytes in the same millisecond are both kept', () => {
  const dir = path.join(scratch(), 'q');
  const scan = scanHostileSource(SAMPLE);
  const at = new Date('2026-01-01T00:00:00.000Z');
  const first = quarantineSource({ source: SAMPLE, name: 'a.lua', scan, dir, now: at });
  const second = quarantineSource({ source: SAMPLE, name: 'a.lua', scan, dir, now: at });
  assert.strictEqual(first.stored, true);
  assert.strictEqual(second.stored, true, 'the second copy must not be dropped');
  assert.notStrictEqual(first.id, second.id);
  assert.strictEqual(fs.readFileSync(second.file, 'utf8'), SAMPLE);
  // Both manifests survive, so neither record overwrites the other.
  const manifests = fs.readdirSync(dir).filter((name) => name.endsWith('.json'));
  assert.strictEqual(manifests.length, 2);
});

test('HOSTILE_SCREEN=report stores and alerts but lets the job continue', async () => {
  const dir = path.join(scratch(), 'q');
  const sent = [];
  const replies = [];
  const screen = createHostileScreen({
    config: { ownerId: '999', adminRoleId: '333', adminAlertChannelId: '' },
    quarantiner: (options) => quarantineSource({ ...options, dir }),
    channelResolver: async () => ({ send: async (payload) => { sent.push(payload); } }),
  });
  const message = { author: { id: '111', username: 'kid' }, guildId: 'g', channelId: 'c', id: 'm', channel: {} };
  const input = { name: 'delall.luau', buffer: Buffer.from(SAMPLE) };
  const previous = process.env.HOSTILE_SCREEN;
  process.env.HOSTILE_SCREEN = 'report';
  try {
    const result = await screen(message, input, { reply: async (text) => { replies.push(text); } });
    // The finding is still found, the copy is still kept and the operator is still
    // told — but nothing is refused, and the submitter is not told their job died.
    assert.strictEqual(result.scan.verdict, 'hostile');
    assert.strictEqual(result.scan.blocking, false);
    assert.strictEqual(result.scan.reportOnly, true);
    assert.strictEqual(result.stored.stored, true);
    assert.strictEqual(sent.length, 1);
    const text = sent[0].components[0].components.map((c) => c.content).join('\n');
    assert.match(text, /reported, not refused/);
    assert.match(text, /HOSTILE_SCREEN=report/);
    assert.strictEqual(replies.length, 0);
    const { blocksJob } = require('../src/hostile-screen');
    assert.strictEqual(blocksJob(result.scan), false);
  } finally {
    if (previous === undefined) delete process.env.HOSTILE_SCREEN;
    else process.env.HOSTILE_SCREEN = previous;
  }
});

test('HOSTILE_SCREEN=off skips the screen entirely', async () => {
  const screen = createHostileScreen({ config: {} });
  const previous = process.env.HOSTILE_SCREEN;
  process.env.HOSTILE_SCREEN = 'off';
  try {
    const result = await screen({ author: { id: '1' }, channel: {} }, { name: 'x.lua', buffer: Buffer.from(SAMPLE) });
    assert.strictEqual(result, null);
  } finally {
    if (previous === undefined) delete process.env.HOSTILE_SCREEN;
    else process.env.HOSTILE_SCREEN = previous;
  }
});

