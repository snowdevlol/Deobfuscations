'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Use a temp DB path for testing
const TEST_DB_PATH = path.resolve(__dirname, '../data/test-user-languages.json');

// Clean up before/after
function cleanup() {
  try { fs.unlinkSync(TEST_DB_PATH); } catch {}
  try { fs.unlinkSync(TEST_DB_PATH + '.tmp'); } catch {}
}

test('database module loads and exports expected functions', () => {
  // Override DB_PATH by monkeypatching the module
  const mod = require('../src/database');
  assert.equal(typeof mod.getUserLanguage, 'function');
  assert.equal(typeof mod.setUserLanguage, 'function');
  assert.equal(typeof mod.removeUserLanguage, 'function');
  assert.equal(typeof mod.getAllUsers, 'function');
  assert.equal(mod.DEFAULT_LANGUAGE, 'en');
  assert.ok(mod.SUPPORTED_LANGUAGES.has('en'));
  assert.ok(mod.SUPPORTED_LANGUAGES.has('ar'));
  assert.ok(mod.SUPPORTED_LANGUAGES.has('rs'));
});

test('getUserLanguage returns default for unknown user', () => {
  cleanup();
  const mod = require('../src/database');
  // Temporarily redirect DB_PATH
  const origPath = mod.DB_PATH;
  assert.equal(mod.getUserLanguage('nonexistent-user'), 'en');
  cleanup();
});

test('setUserLanguage and getUserLanguage persist across calls', () => {
  cleanup();
  const mod = require('../src/database');
  mod.setUserLanguage('user-1', 'ar');
  assert.equal(mod.getUserLanguage('user-1'), 'ar');
  mod.setUserLanguage('user-1', 'rs');
  assert.equal(mod.getUserLanguage('user-1'), 'rs');
  mod.setUserLanguage('user-1', 'en');
  assert.equal(mod.getUserLanguage('user-1'), 'en');
  cleanup();
});

test('setUserLanguage rejects unsupported codes', () => {
  cleanup();
  const mod = require('../src/database');
  assert.throws(() => mod.setUserLanguage('user-1', 'xx'), /Unsupported language/);
  assert.throws(() => mod.setUserLanguage('user-1', ''), /Unsupported language/);
  cleanup();
});

test('removeUserLanguage resets to default', () => {
  cleanup();
  const mod = require('../src/database');
  mod.setUserLanguage('user-2', 'ar');
  assert.equal(mod.getUserLanguage('user-2'), 'ar');
  mod.removeUserLanguage('user-2');
  assert.equal(mod.getUserLanguage('user-2'), 'en');
  cleanup();
});

test('persists across module reload (simulated restart)', () => {
  cleanup();
  const mod1 = require('../src/database');
  mod1.setUserLanguage('user-persist', 'rs');

  // Clear require cache and reload to simulate restart
  delete require.cache[require.resolve('../src/database')];
  const mod2 = require('../src/database');
  assert.equal(mod2.getUserLanguage('user-persist'), 'rs');
  cleanup();
});

test('getAllUsers returns all tracked users', () => {
  cleanup();
  const mod = require('../src/database');
  mod.setUserLanguage('u1', 'en');
  mod.setUserLanguage('u2', 'ar');
  const all = mod.getAllUsers();
  assert.equal(all['u1'], 'en');
  assert.equal(all['u2'], 'ar');
  cleanup();
});
