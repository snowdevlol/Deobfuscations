'use strict';

// `.ping` and `.status` answer from the bot's own state: no engine runs, no file
// is downloaded, and a missing vendored engine has to show up as such.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const {
  CATALOG, buildStatusReport, formatStatusReport, resolveEntry,
  measurePing, formatPing, formatDuration,
} = require('../src/self-status');

const ROOT = path.resolve(__dirname, '../..');

test('this checkout reports every catalogue entry, with real paths', () => {
  const report = buildStatusReport();
  assert.ok(report.sections.length >= 3);
  const commands = report.sections.flatMap(section => section.entries.map(entry => entry.command));
  assert.equal(commands.length, CATALOG.length);
  assert.ok(commands.includes('.snv') && commands.includes('.dump') && commands.includes('.mnv'));
  const missing = report.sections.flatMap(section => section.entries).filter(entry => entry.missing);
  assert.deepEqual(missing, [], 'no catalogue entry points at a file this checkout lacks');
  const counts = report.counts;
  assert.equal(counts.working + counts.partial + counts.development, commands.length);
});

test('a missing engine downgrades its command instead of promising an answer', () => {
  const entry = { command: '.mnv', label: 'MoonVeil', state: 'partial', requires: 'MoonVeil' };
  const present = resolveEntry(entry, { root: ROOT, exists: () => true });
  assert.equal(present.state, 'partial');
  assert.equal(present.missing, null);
  const absent = resolveEntry(entry, { root: ROOT, exists: () => false });
  assert.equal(absent.state, 'development');
  assert.equal(absent.missing, 'MoonVeil');
  const text = formatStatusReport({ sections: [{ title: 'Dumpers', entries: [absent] }], counts: { working: 0, partial: 0, development: 1 } });
  assert.match(text, /needs MoonVeil/);
  assert.match(text, /in development/);
});

test('the status text names all three states and fits one message', () => {
  const text = formatStatusReport(buildStatusReport());
  assert.ok(text.length < 2000, `the reply is ${text.length} characters`);
  assert.match(text, /working/);
  assert.match(text, /partial/);
  assert.match(text, /in development/);
  assert.match(text, /\.snv/);
  assert.match(text, /not a promise about a specific file/);
});

test('an over-long report is truncated rather than rejected by Discord', () => {
  const entries = Array.from({ length: 200 }, (unused, index) => ({
    command: `.c${index}`, label: `Command number ${index} with a long label`, state: 'working', missing: null,
  }));
  const text = formatStatusReport({ sections: [{ title: 'Many', entries }], counts: { working: 200, partial: 0, development: 0 } }, { maxLength: 500 });
  assert.ok(text.length <= 500, `truncated text is ${text.length} characters`);
  assert.match(text, /list truncated/);
});

test('ping reports what can be measured and says n/a when it cannot', () => {
  const receivedAt = 1_000;
  const ping = measurePing({
    client: { ws: { ping: 41 }, uptime: 3 * 3600 * 1000 },
    receivedAt,
    now: () => receivedAt + 12,
    queue: { stats: () => ({ running: false, waiting: 2, maxWaiting: 20 }) },
    cooldownMs: 120000,
  });
  assert.equal(ping.gateway, 41);
  assert.equal(ping.roundTrip, 12);
  const text = formatPing(ping);
  assert.match(text, /Gateway 41 ms/);
  assert.match(text, /round trip 12 ms/);
  assert.match(text, /up 3h 0m/);
  assert.match(text, /worker idle, 2\/20 waiting/);
  assert.match(text, /cooldown 2m/);

  const bare = measurePing({ client: null, receivedAt: null });
  assert.equal(bare.gateway, null);
  assert.equal(bare.roundTrip, null);
  const bareText = formatPing(bare);
  assert.match(bareText, /Gateway n\/a/);
  assert.match(bareText, /round trip n\/a/);

  const busy = formatPing(measurePing({ client: { ws: { ping: 0 }, uptime: 0 }, receivedAt: 0, now: () => 0,
    queue: { stats: () => ({ running: true, waiting: 0, maxWaiting: 10 }) } }));
  assert.match(busy, /Gateway 0 ms/);
  assert.match(busy, /worker busy/);
});

test('durations read the way a person reads them', () => {
  assert.equal(formatDuration(0), '0s');
  assert.equal(formatDuration(59_000), '59s');
  assert.equal(formatDuration(5 * 60 * 1000), '5m');
  assert.equal(formatDuration(90 * 60 * 1000), '1h 30m');
  assert.equal(formatDuration(50 * 3600 * 1000), '2d 2h');
  assert.equal(formatDuration(-10), '0s');
});

test('a runtime probe says why a command cannot run here without changing its maturity', () => {
  const entry = { command: '.mnv', label: 'MoonVeil', state: 'partial' };
  const off = resolveEntry({ ...entry, probe: () => ({ available: false, note: 'needs luau' }) }, { exists: () => true });
  assert.equal(off.state, 'partial', 'the engine is still the same engine');
  assert.equal(off.missing, null);
  assert.equal(off.note, 'needs luau');
  const on = resolveEntry({ ...entry, probe: () => ({ available: true, note: null }) }, { exists: () => true });
  assert.equal(on.note, null);
  // The real probe answers from this deployment instead of throwing.
  const real = buildStatusReport().sections.flatMap(section => section.entries).find(item => item.command === '.mnv');
  assert.match(String(real.note || 'enabled'), /MOONVEIL_CS_ENABLED|built MoonVeil CLI|luau|enabled/);
});
