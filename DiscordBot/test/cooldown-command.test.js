'use strict';

// `.cd <seconds>` lets the owner change the cooldown every other account is held
// to, without a redeploy. The store is tested directly because the handler only
// formats its replies.

const test = require('node:test');
const assert = require('node:assert');

const { createCooldownStore } = require('../src/cooldown');

test('the configured default is used until someone changes it', () => {
  const store = createCooldownStore({ defaultMs: 120000 });
  assert.strictEqual(store.ms(), 120000);
  assert.strictEqual(store.isOverridden(), false);
  assert.strictEqual(store.describe(), '120s');
});

test('seconds are applied exactly, and zero disables the wait', () => {
  const store = createCooldownStore({ defaultMs: 120000 });
  assert.deepStrictEqual(store.setSeconds('30'), { ok: true, ms: 30000, seconds: 30 });
  assert.strictEqual(store.ms(), 30000);
  assert.strictEqual(store.isOverridden(), true);
  assert.strictEqual(store.describe(), '30s');
  assert.deepStrictEqual(store.setSeconds('0'), { ok: true, ms: 0, seconds: 0 });
  assert.strictEqual(store.describe(), 'off');
});

test('off, none and disable all mean zero', () => {
  for (const word of ['off', 'OFF', 'none', 'disable']) {
    const store = createCooldownStore({ defaultMs: 5000 });
    assert.strictEqual(store.setSeconds(word).ms, 0, word);
  }
});

test('nonsense and out-of-range values are rejected without changing anything', () => {
  const store = createCooldownStore({ defaultMs: 120000 });
  store.setSeconds('45');
  for (const bad of ['abc', '-1', '1.5', '3601', '', ' ', '1e9', 'NaN', 'Infinity']) {
    assert.strictEqual(store.setSeconds(bad).ok, false, JSON.stringify(bad));
    assert.strictEqual(store.ms(), 45000, 'a rejected value must not change the setting');
  }
  // The boundary is allowed.
  assert.strictEqual(store.setSeconds('3600').ok, true);
});

test('remaining respects the current setting and exempts the owner', () => {
  let clock = 1_000_000;
  const store = createCooldownStore({ defaultMs: 10000, now: () => clock });
  assert.strictEqual(store.remaining(clock - 4000), 6000);
  assert.strictEqual(store.remaining(clock - 4000, { exempt: true }), 0, 'the owner is never throttled');
  assert.strictEqual(store.remaining(undefined), 0);
  store.setSeconds('3');
  assert.strictEqual(store.remaining(clock - 1000), 2000);
  clock += 5000;
  assert.strictEqual(store.remaining(clock - 6000), 0);
  store.setSeconds('off');
  assert.strictEqual(store.remaining(clock), 0);
});

test('reset returns to the configured default', () => {
  const store = createCooldownStore({ defaultMs: 90000 });
  store.setSeconds('5');
  store.reset();
  assert.strictEqual(store.ms(), 90000);
  assert.strictEqual(store.isOverridden(), false);
});
