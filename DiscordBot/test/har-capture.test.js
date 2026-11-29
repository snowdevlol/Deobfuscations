'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractFromHar, listUrls } = require('../src/har-capture');

const LUA = 'local vm = {}\n' + 'local chunk = 1\n'.repeat(80);

function har(entries) {
  return JSON.stringify({ log: { version: '1.2', entries } });
}

function entry(url, body, { status = 200, mime = 'text/plain', encoding } = {}) {
  return {
    request: { url },
    response: { status, content: { mimeType: mime, size: body.length, text: body, ...(encoding ? { encoding } : {}) } },
  };
}

test('the body of the entry that matches the URL is returned', () => {
  const capture = har([
    entry('https://api.obscuravm.com/scripts/1', LUA),
    entry('https://api.obscuravm.com/other', 'nope'),
  ]);
  const found = extractFromHar(capture, 'https://api.obscuravm.com/scripts/1');
  assert.equal(found.buffer.toString('utf8'), LUA);
  assert.equal(found.status, 200);
  assert.equal(found.entryUrl, 'https://api.obscuravm.com/scripts/1');
});

test('a different query string still matches: the nonce is not the endpoint', () => {
  const capture = har([entry('https://api.obscuravm.com/scripts/1?n=deadbeef', LUA)]);
  const found = extractFromHar(capture, 'https://api.obscuravm.com/scripts/1');
  assert.ok(found);
  assert.equal(found.buffer.toString('utf8'), LUA);
});

test('a base64 body is decoded, and the script beats the page shell', () => {
  const page = entry('https://api.obscuravm.com/scripts/1', '<!doctype html><html>gate</html>', { mime: 'text/html' });
  const script = entry('https://api.obscuravm.com/scripts/1', Buffer.from(LUA).toString('base64'), { encoding: 'base64' });
  const found = extractFromHar(har([page, script]), 'https://api.obscuravm.com/scripts/1');
  assert.equal(found.buffer.toString('utf8'), LUA);
  assert.equal(found.contentType, 'text/plain');
});

test('a capture without that URL says what it does hold', () => {
  const capture = har([entry('https://example.org/a', 'x'), entry('https://example.org/b', 'y')]);
  assert.equal(extractFromHar(capture, 'https://api.obscuravm.com/scripts/1'), null);
  assert.deepEqual(listUrls(capture), ['example.org/a', 'example.org/b']);
});

test('a file that is not a HAR is refused instead of guessed at', () => {
  for (const body of ['', 'not json', '{}', '{"log":{}}', '{"log":{"entries":[]}}', Buffer.from([0, 1, 2]).toString()]) {
    assert.equal(extractFromHar(body, 'https://example.org/a'), null, body.slice(0, 20));
  }
  assert.deepEqual(listUrls('nope'), []);
});
