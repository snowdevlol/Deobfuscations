'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const dns = require('node:dns').promises;
const https = require('node:https');
const { fetchRobloxUrl, downloadFromUrl } = require('../src/download');

// Exercise the real downloader with simulated DNS and TLS. No network or Lua execution.
async function simulate(responses, run, dnsAnswers = [{ address: '8.8.8.8', family: 4 }]) {
  const oldLookup = dns.lookup, oldRequest = https.request, requests = [];
  dns.lookup = async host => host === 'private.example' ? [{ address: '127.0.0.1', family: 4 }] : dnsAnswers;
  https.request = (url, options, callback) => {
    const req = new EventEmitter();
    req.setTimeout = () => {}; req.destroy = error => req.emit('error', error);
    req.end = () => process.nextTick(() => {
      requests.push({ url: url.href, options });
      const item = responses.shift(); assert.ok(item, 'unexpected request');
      const res = new EventEmitter(); res.statusCode = item.status; res.headers = item.headers || {};
      // The downloader aborts the response on a redirect, a bad status, a MIME
      // mismatch or a declared oversize, so the fake response needs a destroy().
      res.resume = () => {}; res.destroy = () => { res.destroyed = true; };
      callback(res);
      if (item.body !== undefined) { res.emit('data', item.body); res.emit('end'); }
    });
    return req;
  };
  try { await run(requests); } finally { dns.lookup = oldLookup; https.request = oldRequest; }
}

test('raw bytes and HTTP status survive with Roblox-style headers, including binary and errors', async () => {
  const raw = Buffer.from([0, 255, 13, 10, 65]);
  await simulate([{ status: 403, headers: { 'content-type': 'application/octet-stream', 'content-encoding': 'gzip' }, body: raw }], async requests => {
    const result = await fetchRobloxUrl('https://example.org/a?secret=x', 100);
    assert.deepEqual(result.buffer, raw); assert.equal(result.status, 403); assert.equal(result.encoded, true);
    const { options } = requests[0];
    assert.equal(options.headers['user-agent'], 'Roblox/WinInet'); assert.equal(options.headers['accept-encoding'], 'identity');
    assert.equal(options.headers.cookie, undefined); assert.equal(options.headers.authorization, undefined);
    await new Promise(resolve => options.lookup('example.org', {}, (err, address) => { assert.ifError(err); assert.equal(address, '8.8.8.8'); resolve(); }));
  });
});

test('redirects revalidate public DNS; unsafe targets never get requested', async () => {
  await simulate([{ status: 302, headers: { location: 'https://private.example/secret' } }], async requests => {
    await assert.rejects(fetchRobloxUrl('https://example.org/a', 100), { code: 'GET_UNSAFE_URL' });
    assert.equal(requests.length, 1);
  });
  await simulate([{ status: 302, headers: { location: '/b' } }, { status: 200, body: Buffer.from('ok') }], async requests => {
    assert.equal((await fetchRobloxUrl('https://example.org/a', 100)).buffer.toString(), 'ok');
    assert.equal(requests[1].url, 'https://example.org/b');
  });
  await simulate(Array.from({ length: 4 }, () => ({ status: 302, headers: { location: '/again' } })), async () => {
    await assert.rejects(fetchRobloxUrl('https://example.org/a', 100), { code: 'GET_REDIRECTS' });
  });
});

test('limits declared and streamed sizes and rejects unsafe URLs', async () => {
  await simulate([{ status: 200, headers: { 'content-length': '101' } }], async () => assert.rejects(fetchRobloxUrl('https://example.org', 100), { code: 'GET_TOO_LARGE' }));
  await simulate([{ status: 200, body: Buffer.alloc(101) }], async () => assert.rejects(fetchRobloxUrl('https://example.org', 100), { code: 'GET_TOO_LARGE' }));
  for (const url of ['http://example.org', 'https://127.0.0.1', 'https://u:p@example.org', 'https://example.org:444']) await assert.rejects(fetchRobloxUrl(url, 100), { code: 'GET_UNSAFE_URL' });
  await simulate([], async () => assert.rejects(fetchRobloxUrl('https://example.org', 100), { code: 'GET_UNSAFE_URL' }), [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 }]);
});

test('existing engine downloads retain their text-only policy and headers', async () => {
  await simulate([{ status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from('<html>') }], async requests => {
    await assert.rejects(downloadFromUrl('https://example.org/a.lua', 100));
    assert.match(requests[0].options.headers['user-agent'], /DeobfuscationsDiscordBot/);
  });
});


test('HTML is an error by MIME type or an unmistakable unencoded prefix, without changing script data', async () => {
  for (const [headers, body, status] of [
    [{ 'content-type': 'text/html; charset=utf-8' }, Buffer.from('not necessarily markup'), 403],
    [{ 'content-type': 'application/xhtml+xml' }, Buffer.from('encoded'), 200],
    [{ 'content-type': 'text/plain' }, Buffer.from('\ufeff \n<!DOCTYPE html><html></html>'), 200],
    [{}, Buffer.from('  <HTML lang="en">challenge'), 503],
  ]) {
    await simulate([{ status, headers, body }], async () => {
      await assert.rejects(fetchRobloxUrl('https://example.org/a', 1000), error => error.code === 'GET_HTML' && error.httpStatus === status);
    });
  }
  for (const body of ['return "<html>"', '-- <html>\nreturn 1', 'local a = "<!DOCTYPE html>"']) {
    await simulate([{ status: 200, headers: { 'content-type': 'text/plain' }, body: Buffer.from(body) }], async () => {
      assert.equal((await fetchRobloxUrl('https://example.org/a', 1000)).buffer.toString(), body);
    });
  }
  // An encoded, non-HTML-labeled body is not decompressed or guessed.
  await simulate([{ status: 200, headers: { 'content-encoding': 'gzip' }, body: Buffer.from('<html>') }], async () => {
    assert.equal((await fetchRobloxUrl('https://example.org/a', 1000)).encoded, true);
  });
});

test('bytecode download is opt-in and retains SSRF, size and content-type protections', async () => {
  const raw = Buffer.from([0x1b,0x4c,0x75,0x61,0x51,0]);
  const response = () => ({status:200,headers:{'content-type':'application/octet-stream'},body:raw});
  await simulate([response()], async () => {
    const value = await downloadFromUrl('https://example.org/a.luac',100,{allowBytecode:true});
    assert.equal(value.name,'a.luac'); assert.deepEqual(value.buffer,raw);
  });
  await simulate([response()], async () => assert.rejects(downloadFromUrl('https://example.org/a.luac',100)));
  await simulate([{status:302,headers:{location:'https://private.example/a.luac'}}], async requests => {
    await assert.rejects(downloadFromUrl('https://example.org/a.luac',100,{allowBytecode:true}));
    assert.equal(requests.length,1);
  });
  await simulate([response()], async () => assert.rejects(downloadFromUrl('https://example.org/a.luac',3,{allowBytecode:true})));
  await simulate([{status:200,headers:{'content-type':'text/html'},body:Buffer.from('<html>')}], async () =>
    assert.rejects(downloadFromUrl('https://example.org/a.luac',100,{allowBytecode:true})));
});

test('Luau bytecode binary extension is opt-in and keeps redirect and MIME restrictions', async () => {
  const bytes = Buffer.from([14,3,0,1,0]);
  await simulate([{status:200,headers:{'content-type':'application/octet-stream'},body:bytes}], async () => {
    const result=await downloadFromUrl('https://example.org/a.luauc',100,{allowBytecode:true,allowLuauBytecode:true});
    assert.deepEqual(result.buffer,bytes);assert.equal(result.name,'a.luauc');
  });
  await simulate([{status:200,headers:{'content-type':'application/octet-stream'},body:bytes}], async () =>
    assert.rejects(downloadFromUrl('https://example.org/a.luauc',100,{allowBytecode:true})));
  await simulate([{status:302,headers:{location:'https://private.example/a.bin'}}], async requests => {
    await assert.rejects(downloadFromUrl('https://example.org/a.bin',100,{allowBytecode:true,allowLuauBytecode:true}));assert.equal(requests.length,1);
  });
  await simulate([{status:200,headers:{'content-type':'text/html'},body:Buffer.from('html')}], async () =>
    assert.rejects(downloadFromUrl('https://example.org/a.bin',100,{allowBytecode:true,allowLuauBytecode:true})));
});
