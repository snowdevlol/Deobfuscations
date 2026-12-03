'use strict';

// The startup report exists so an operator can check a deployment without pasting
// secrets anywhere. The first thing it must never do is print one.
const assert = require('node:assert');
const { test } = require('node:test');

const { describeEnv } = require('../src/env-report');

test('settings are described by presence, never by value', () => {
  const token = 'MTA-not-a-real-token-abcdefghijklmnop';
  const pastefyToken = 'pastefy-not-a-real-token';
  const lines = describeEnv({
    DISCORD_TOKEN: token, PASTEFY_TOKEN: pastefyToken, LOG_CHANNEL_ID: '123456789012345678',
    ADMIN_ALERT_CHANNEL_ID: '987654321098765432', PORT: '8080',
  }).join('\n');
  assert.equal(lines.includes(token), false);
  assert.equal(lines.includes(pastefyToken), false);
  assert.match(lines, /Discord token: set/);
  assert.match(lines, /Pastefy: on \(pastefy\.app, UNLISTED\)/);
  assert.match(lines, /Hostile alerts: go to ADMIN_ALERT_CHANNEL_ID/);
  assert.match(lines, /Message log channel: set/);
});

test('missing values are called out instead of silently defaulting', () => {
  const lines = describeEnv({}).join('\n');
  assert.match(lines, /Discord token: MISSING/);
  assert.match(lines, /Pastefy: off/);
  assert.match(lines, /Hostile alerts: go to the owner's DMs/);
  assert.match(lines, /Message log channel: not set/);
  assert.match(lines, /Health: no HTTP port set/);
  assert.match(lines, /audit\.jsonl/);
});

test('a self-hosted endpoint is shown as a host, not as a path to guess at', () => {
  const lines = describeEnv({ PASTEFY_TOKEN: 't', PASTEFY_URL: 'https://paste.example/team', PASTEFY_TAGS: 'lua,luau' }).join('\n');
  assert.match(lines, /on \(paste\.example, UNLISTED, tags: lua,luau\)/);
});
