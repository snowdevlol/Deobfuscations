'use strict';

// The Pastefy client, against a fake transport. Nothing here touches the network,
// and no test writes a token anywhere: the token below is a literal that exists
// only in this file and is asserted *absent* from what the module returns.
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const {
  pastefyConfig, createPaste, publishIfConfigured, attachResultPaste,
} = require('../src/pastefy');

const TOKEN = 'test-token-not-a-real-one-0123456789';

const ENV = { PASTEFY_TOKEN: TOKEN };
const CONFIG = pastefyConfig(ENV);

function fakeFetch({ status = 200, payload = { paste: { id: 'AbC123', raw_url: 'https://pastefy.app/api/v2/paste/AbC123/raw' } }, throws = null, record = [] } = {}) {
  return async (url, init) => {
    record.push({ url, init });
    if (throws) throw throws;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => payload,
    };
  };
}

test('no token means the feature is off, not broken', () => {
  assert.equal(pastefyConfig({}), null);
  assert.equal(pastefyConfig({ PASTEFY_TOKEN: '   ' }), null);
  assert.equal(CONFIG.endpoint, 'https://pastefy.app');
  assert.equal(CONFIG.visibility, 'UNLISTED', 'unlisted by default: a link works, a listing does not');
});

test('the endpoint and visibility can be overridden, and are not trusted blindly', () => {
  const custom = pastefyConfig({ PASTEFY_TOKEN: TOKEN, PASTEFY_URL: 'https://paste.example/team/', PASTEFY_VISIBILITY: 'public' });
  assert.equal(custom.endpoint, 'https://paste.example/team');
  assert.equal(custom.visibility, 'PUBLIC');
  const nonsense = pastefyConfig({ PASTEFY_TOKEN: TOKEN, PASTEFY_VISIBILITY: 'EVERYONE' });
  assert.equal(nonsense.visibility, 'UNLISTED');
});

test('a paste is one POST with the content and a bearer header', async () => {
  const record = [];
  const result = await createPaste({ title: 'demo', content: 'local a = 1\n', config: CONFIG, fetchImpl: fakeFetch({ record }) });
  assert.equal(record.length, 1);
  const { url, init } = record[0];
  assert.equal(url, 'https://pastefy.app/api/v2/paste');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.authorization, `Bearer ${TOKEN}`);
  const body = JSON.parse(init.body);
  assert.equal(body.content, 'local a = 1\n');
  assert.equal(body.title, 'demo');
  assert.equal(body.visibility, 'UNLISTED');
  assert.equal(body.type, 'PASTE');
  assert.equal(body.expireAt, undefined, 'no expiry unless asked for');
  assert.equal(result.id, 'AbC123');
  assert.equal(result.url, 'https://pastefy.app/AbC123');
  assert.equal(result.bytes, 12);
  // The token authenticates the request; it is not part of the answer.
  assert.equal(JSON.stringify(result).includes(TOKEN), false);
});

test('an expiry is sent as ISO when it is configured', async () => {
  const config = pastefyConfig({ PASTEFY_TOKEN: TOKEN, PASTEFY_EXPIRE_HOURS: '3' });
  const record = [];
  await createPaste({ content: 'x', config, fetchImpl: fakeFetch({ record }) });
  const body = JSON.parse(record[0].init.body);
  const when = Date.parse(body.expireAt);
  assert.ok(when > Date.now() + 2 * 3600_000 && when < Date.now() + 4 * 3600_000);
});

test('binary, empty and oversized content is refused before any request', async () => {
  const record = [];
  const fetchImpl = fakeFetch({ record });
  await assert.rejects(() => createPaste({ content: '', config: CONFIG, fetchImpl }), e => e.code === 'PASTEFY_REFUSED');
  await assert.rejects(() => createPaste({ content: 'abc\u0000def', config: CONFIG, fetchImpl }), e => e.code === 'PASTEFY_REFUSED');
  await assert.rejects(
    () => createPaste({ content: 'x'.repeat(CONFIG.maxBytes + 1), config: CONFIG, fetchImpl }),
    e => e.code === 'PASTEFY_TOO_LARGE',
  );
  assert.equal(record.length, 0, 'nothing left the process');
});

test('a credential in the result is refused instead of published', async () => {
  const record = [];
  const withWebhook = 'hook = "https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz012345"';
  await assert.rejects(
    () => createPaste({ content: withWebhook, config: CONFIG, fetchImpl: fakeFetch({ record }) }),
    e => e.code === 'PASTEFY_CREDENTIAL',
  );
  assert.equal(record.length, 0);
});

test('a rejected request reports the status and not the response body', async () => {
  const fetchImpl = fakeFetch({ status: 401, payload: { message: `bad token ${TOKEN}` } });
  await assert.rejects(
    () => createPaste({ content: 'local a = 1\n', config: CONFIG, fetchImpl }),
    error => error.code === 'PASTEFY_REJECTED' && error.status === 401
      && !String(error.message).includes(TOKEN) && String(error.message).includes('401'),
  );
});

test('a slow or unreachable server is a timeout, not a hang', async () => {
  const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
  await assert.rejects(
    () => createPaste({ content: 'local a = 1\n', config: CONFIG, fetchImpl: fakeFetch({ throws: abort }) }),
    e => e.code === 'PASTEFY_TIMEOUT',
  );
  await assert.rejects(
    () => createPaste({ content: 'local a = 1\n', config: CONFIG, fetchImpl: fakeFetch({ throws: new Error('ENOTFOUND') }) }),
    e => e.code === 'PASTEFY_UNREACHABLE',
  );
});

test('an answer without an id is malformed, not a link to nowhere', async () => {
  await assert.rejects(
    () => createPaste({ content: 'local a = 1\n', config: CONFIG, fetchImpl: fakeFetch({ payload: { paste: {} } }) }),
    e => e.code === 'PASTEFY_MALFORMED',
  );
});

test('the forgiving entry point never throws', async () => {
  assert.deepEqual(await publishIfConfigured({ text: 'x', config: null }), { status: 'disabled' });
  const failed = await publishIfConfigured({ text: 'x', config: CONFIG, fetchImpl: fakeFetch({ status: 500 }) });
  assert.equal(failed.status, 'PASTEFY_REJECTED');
  assert.equal(failed.message.includes(TOKEN), false);
  const ok = await publishIfConfigured({ text: 'local a = 1\n', config: CONFIG, fetchImpl: fakeFetch() });
  assert.equal(ok.status, 'published');
  assert.equal(ok.url, 'https://pastefy.app/AbC123');
});

test('a finished job gets the paste on its result, and a failure leaves it alone', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pastefy-'));
  const file = path.join(dir, 'out.lua');
  fs.writeFileSync(file, 'local decoded = true\n');

  const result = { note: 'unverified candidate' };
  const status = await attachResultPaste({ result, filePath: file, title: 'demo', env: ENV, fetchImpl: fakeFetch() });
  assert.equal(status.status, 'published');
  assert.equal(result.paste.url, 'https://pastefy.app/AbC123');
  assert.equal(result.paste.bytes, Buffer.byteLength('local decoded = true\n', 'utf8'));
  assert.equal(result.note, 'unverified candidate', 'the caller decides how the link is worded');

  const untouched = {};
  const failed = await attachResultPaste({ result: untouched, filePath: file, env: ENV, fetchImpl: fakeFetch({ status: 503 }) });
  assert.equal(failed.status, 'PASTEFY_REJECTED');
  assert.equal(untouched.paste, undefined);

  const disabled = await attachResultPaste({ result: {}, filePath: file, env: {} });
  assert.equal(disabled.status, 'disabled');

  const missing = await attachResultPaste({ result: {}, filePath: path.join(dir, 'nope.lua'), env: ENV, fetchImpl: fakeFetch() });
  assert.equal(missing.status, 'PASTEFY_UNREADABLE');

  fs.rmSync(dir, { recursive: true, force: true });
});
