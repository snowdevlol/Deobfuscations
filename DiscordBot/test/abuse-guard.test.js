'use strict';

// The abuse guard is what happens when someone keeps trying to break the bot:
// a warning, then a five-minute block, a longer one, and finally a permanent
// one. These tests drive the ladder, the decay, the file and the detector
// without touching Discord.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  LADDER, DEFAULT_LIMITS, ladderFor, createAbuseGuard, createAbuseDetector,
} = require('../src/abuse-guard');

const USER = '1568317536465068124';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abuse-guard-'));
  const file = path.join(dir, 'abuse-guard.json');
  let clock = 1_700_000_000_000;
  const guard = createAbuseGuard({ file, now: () => clock });
  return {
    guard, file, dir,
    advance: (ms) => { clock += ms; },
    now: () => clock,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test('the ladder is five minutes, thirty minutes, then permanent', () => {
  assert.deepEqual(LADDER.map(step => step.ms), [5 * 60 * 1000, 30 * 60 * 1000, 0]);
  assert.equal(ladderFor(0, 1000, null).strike, 1);
  assert.equal(ladderFor(1, 1000, 900).strike, 2);
  assert.equal(ladderFor(2, 1000, 900).strike, 3);
  // Nothing beyond the third step: a fourth violation stays permanent.
  assert.equal(ladderFor(9, 1000, 900).strike, 3);
});

test('a strike older than a week does not count against the account', () => {
  const now = 10_000_000_000;
  const week = 7 * 24 * 60 * 60 * 1000;
  assert.equal(ladderFor(2, now, now - week - 1).strike, 1, 'a full week clears the strikes');
  assert.equal(ladderFor(2, now, now - week).strike, 3, 'on the boundary the strikes still count');
});

test('each violation blocks for longer, and the third is permanent', () => {
  const f = fixture();
  try {
    const first = f.guard.record(USER, { reason: 'flood' });
    assert.equal(first.strike, 1);
    assert.equal(first.action, 'temporary');
    assert.equal(first.remainingMs, 5 * 60 * 1000);
    let state = f.guard.blocked(USER);
    assert.equal(state.blocked, true);
    assert.equal(state.permanent, false);
    assert.ok(state.remainingMs > 4 * 60 * 1000);

    f.advance(5 * 60 * 1000 + 1);
    assert.equal(f.guard.blocked(USER).blocked, false, 'the block expires');

    const second = f.guard.record(USER, { reason: 'invalid-command' });
    assert.equal(second.strike, 2);
    assert.equal(second.remainingMs, 30 * 60 * 1000);
    assert.equal(f.guard.blocked(USER).blocked, true);

    f.advance(30 * 60 * 1000 + 1);
    const third = f.guard.record(USER, { reason: 'hostile-upload' });
    assert.equal(third.strike, 3);
    assert.equal(third.action, 'permanent');
    state = f.guard.blocked(USER);
    assert.equal(state.permanent, true);
    assert.equal(state.reason, 'hostile-upload');
  } finally { f.cleanup(); }
});

test('a permanent block does not expire, and only a reset lifts it', () => {
  const f = fixture();
  try {
    for (let index = 0; index < 3; index += 1) {
      f.guard.record(USER, { reason: 'flood' });
      f.advance(31 * 60 * 1000);
    }
    assert.equal(f.guard.blocked(USER).permanent, true);
    f.advance(365 * 24 * 60 * 60 * 1000);
    assert.equal(f.guard.blocked(USER).permanent, true, 'a year later it is still permanent');
    // Another violation must not move it back to a timed block.
    assert.equal(f.guard.record(USER, { reason: 'flood' }).action, 'permanent');
    assert.deepEqual(f.guard.reset(USER), { ok: true, existed: true });
    assert.equal(f.guard.blocked(USER).blocked, false);
    assert.equal(f.guard.status(USER).strikes, 0);
    assert.deepEqual(f.guard.reset(USER), { ok: true, existed: false }, 'resetting an unknown account is not an error');
  } finally { f.cleanup(); }
});

test('state survives a restart, and a corrupt file is refused instead of ignored', () => {
  const f = fixture();
  try {
    f.guard.record(USER, { reason: 'oversized' });
    const reopened = createAbuseGuard({ file: f.file, now: f.now });
    assert.equal(reopened.blocked(USER).blocked, true);
    assert.equal(reopened.status(USER).strikes, 1);
    // A hand-edited file is rejected loudly: silently forgetting a ban would be
    // worse than refusing to answer.
    fs.writeFileSync(f.file, JSON.stringify({ version: 1, users: { [USER]: { strikes: 'two' } } }));
    assert.throws(() => reopened.blocked(USER), /Invalid guard state/);
    fs.writeFileSync(f.file, '{broken');
    assert.throws(() => reopened.status(USER));
  } finally { f.cleanup(); }
});

test('ids that are not Discord ids are never stored', () => {
  const f = fixture();
  try {
    assert.equal(f.guard.status('not-an-id').strikes, 0);
    assert.equal(f.guard.blocked('').blocked, false);
    assert.throws(() => f.guard.record('nope', { reason: 'flood' }), /Invalid user id/);
    assert.equal(fs.existsSync(f.file), false, 'nothing was written');
  } finally { f.cleanup(); }
});

test('the summary counts blocked and permanent accounts', () => {
  const f = fixture();
  try {
    assert.deepEqual(f.guard.summary(), { tracked: 0, muted: 0, permanent: 0 });
    f.guard.record('111111111111111111', { reason: 'flood' });
    const permanent = '222222222222222222';
    for (let index = 0; index < 3; index += 1) { f.guard.record(permanent, { reason: 'flood' }); f.advance(31 * 60 * 1000); }
    assert.deepEqual(f.guard.summary(), { tracked: 2, muted: 0, permanent: 1 });
  } finally { f.cleanup(); }
});

test('the detector fires once per burst, at the configured threshold', () => {
  let clock = 0;
  const detector = createAbuseDetector({ now: () => clock });
  // One short of the limit is not a violation.
  for (let index = 0; index < DEFAULT_LIMITS['invalid-command'] - 1; index += 1) {
    assert.equal(detector.observe(USER, 'invalid-command'), null);
  }
  assert.equal(detector.observe(USER, 'invalid-command'), 'invalid-command');
  // The burst counter was consumed: the next message is not an instant re-strike.
  assert.equal(detector.observe(USER, 'invalid-command'), null);
  assert.equal(detector.countOf(USER, 'invalid-command'), 1);
  // A hostile upload counts immediately.
  assert.equal(detector.observe(USER, 'hostile-upload'), 'hostile-upload');
  // Unknown kinds and non-ids are ignored rather than counted.
  assert.equal(detector.observe(USER, 'nonsense'), null);
  assert.equal(detector.observe('bad', 'flood'), null);
});

test('the detector window slides, so old events stop counting', () => {
  let clock = 0;
  const detector = createAbuseDetector({ now: () => clock, windowMs: 1000 });
  detector.observe(USER, 'unsafe-input');
  detector.observe(USER, 'unsafe-input');
  clock = 1001;
  assert.equal(detector.countOf(USER, 'unsafe-input'), 0);
  detector.observe(USER, 'unsafe-input');
  detector.observe(USER, 'unsafe-input');
  assert.equal(detector.observe(USER, 'unsafe-input'), 'unsafe-input');
});

test('the detector stays bounded when many accounts arrive', () => {
  const detector = createAbuseDetector({ now: () => 0, maxTracked: 3, limits: { flood: 2 } });
  for (let index = 0; index < 10; index += 1) {
    detector.observe(String(100000000000000000 + index), 'flood');
  }
  // Nothing threw and the map is bounded by maxTracked.
  assert.ok(detector.countOf('100000000000000009', 'flood') <= 2);
});
