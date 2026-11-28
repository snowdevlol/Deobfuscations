'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isPublicIp, parseSafeUrl, validateFilename } = require('../src/download');

test('rejects local, private, link-local, documentation, and multicast IPs', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.2', '169.254.169.254', '100.64.0.1', '198.51.100.2', '203.0.113.9', '224.0.0.1', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1', 'ff02::1', '2001:db8::1']) {
    assert.equal(isPublicIp(ip), false, `${ip} should not be considered public`);
  }
});

test('accepts public IPv4 and globally routable IPv6 addresses', () => {
  assert.equal(isPublicIp('1.1.1.1'), true);
  assert.equal(isPublicIp('8.8.8.8'), true);
  assert.equal(isPublicIp('2606:4700:4700::1111'), true);
});

test('only allows HTTPS with the standard port and no embedded credentials', () => {
  assert.equal(parseSafeUrl('https://example.org/a.lua').hostname, 'example.org');
  for (const url of ['http://example.org/a.lua', 'https://127.0.0.1/a.lua', 'https://user:pass@example.org/a.lua', 'https://example.org:8443/a.lua', 'https://localhost/a.lua']) {
    assert.throws(() => parseSafeUrl(url));
  }
});

test('accepts only Lua and text file extensions', () => {
  assert.equal(validateFilename('Script.LUA'), 'Script.LUA');
  assert.equal(validateFilename('payload.luau'), 'payload.luau');
  assert.equal(validateFilename('dump.txt'), 'dump.txt');
  for (const name of ['script.exe', 'image.png', 'archive.zip']) assert.throws(() => validateFilename(name), /Supported extensions/);
});

test('download input DNS resolution has a bounded deadline', async () => {
  const dns = require('node:dns').promises;
  const original = dns.lookup;
  dns.lookup = () => new Promise(() => {});
  try {
    const {downloadFromUrl} = require('../src/download');
    await assert.rejects(downloadFromUrl('https://stalled.example/test.lua',1024,{timeoutMs:40}),/download timed out/i);
  } finally { dns.lookup=original; }
});

test('compressed bodies decode for gzip and deflate and are refused otherwise', () => {
  const zlib = require('node:zlib');
  const { decompressBody } = require('../src/download');
  const text = 'local a = 1\nreturn a\n';
  assert.equal(decompressBody(zlib.gzipSync(text), 'gzip').toString('utf8'), text);
  assert.equal(decompressBody(zlib.gzipSync(text), 'x-gzip').toString('utf8'), text);
  assert.equal(decompressBody(zlib.deflateSync(text), 'Deflate').toString('utf8'), text);
  // Brotli is never requested and never guessed at.
  assert.throws(() => decompressBody(zlib.brotliCompressSync(text), 'br'), (error) => error.code === 'GET_ENCODING');
  assert.throws(() => decompressBody(zlib.gzipSync(text), ''), (error) => error.code === 'GET_ENCODING');
});
