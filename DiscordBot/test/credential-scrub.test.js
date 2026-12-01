'use strict';

/**
 * One list of credential shapes, two questions. The scanner asks it about a
 * submitted file ("does this carry a secret?"), the logger asks it about its own
 * trace ("did one get into the text I am about to deliver?"). Both answers have
 * to be right in both directions: a miss delivers or runs a credential, a false
 * positive refuses an ordinary script.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const scrub = require('../src/credential-scrub');

// Assembled, not written out: this file should not itself carry a token-shaped
// literal for a future scan of the repository to find.
const TOKEN = ['MTIzNDU2Nzg5MDEyMzQ1Njc4', 'GaBcDe', 'abcdEFGHijklMNOPqrstuvwxyz0123456789'].join('.');
const WEBHOOK = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUV';

test('a token, a webhook, an mfa token and both header forms are recognised', () => {
  for (const [label, text] of [
    ['discord token', `local t = "${TOKEN}"`],
    ['webhook', `local hook = "${WEBHOOK}"`],
    ['mfa', `mfa.${'a'.repeat(84)}`],
    ['bearer', `Authorization = "Bearer ${TOKEN}"`],
    ['bot', `Authorization = "Bot ${TOKEN}"`],
  ]) {
    assert.equal(scrub.hasCredential(text), true, `${label} is found`);
  }
});

test('ordinary code is not a credential', () => {
  for (const text of [
    'local tokenCount = 3\nprint(tokenCount)',
    'for _, token in ipairs(list) do print(token) end',
    'local header = { Authorization = "Bearer " .. apiKey }',
    'print("no secret here")',
  ]) {
    assert.equal(scrub.hasCredential(text), false, text);
  }
});

test('scrubbing removes every shape, names it, and is idempotent', () => {
  const text = [
    `print("${TOKEN}")`,
    `local hook = "${WEBHOOK}"`,
    `headers = { ["Authorization"] = "Bot ${TOKEN}" }`,
    'print("kept")',
  ].join('\n');
  const out = scrub.scrubCredentials(text);
  assert.ok(!out.includes(TOKEN));
  assert.ok(!out.includes(WEBHOOK));
  assert.match(out, /print\("kept"\)/, 'the rest of the text is untouched');
  assert.equal(out.match(/\[credential removed\]/g).length, 3);
  assert.equal(scrub.scrubCredentials(out), out, 'a second pass changes nothing');
});

test('a finding is a line number, never the secret', () => {
  const text = `local a = 1\nlocal b = 2\nlocal t = "${TOKEN}"`;
  const found = scrub.credentialLines(text);
  assert.equal(found.length, 1);
  assert.equal(found[0].line, 3);
  assert.equal(found[0].name, 'discord token');
  assert.ok(!JSON.stringify(found).includes(TOKEN), 'the evidence does not quote it');
});

test('a token checker is recognised from the shape of the script, not one word', () => {
  assert.equal(scrub.looksLikeGrabber('Http.get("https://discord.com/api/v10/users/@me", {Authorization = candidate})'), true);
  assert.equal(scrub.looksLikeGrabber('-- token checker\nprint("ready")'), true);
  // Ordinary HTTP with an auth header is not a grabber: one shape is never enough.
  assert.equal(scrub.looksLikeGrabber('local h = {Authorization = apiKey}\nHttp.get(url, h)'), false);
  assert.equal(scrub.looksLikeGrabber('local endpoint = "https://example.test/data"\nHttp.get(endpoint)'), false);
});
