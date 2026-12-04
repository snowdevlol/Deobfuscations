'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rawLinkConfig, createRawLink } = require('../src/rawlinks');
const { linksPlan, attachResultLinks } = require('../src/result-links');
const config = rawLinkConfig({});
function fake(record, payload = { success: true, id: 'Abc123', url: 'https://evil.example', expiration_type: '1d' }) {
  return async (url, init) => { record.push({ url, init }); return { ok: true, json: async () => payload }; };
}
test('partner API receives anonymous text and returns constructed view and raw links', async () => {
  const record = [];
  const link = await createRawLink({ content: 'print(1)', title: 'private filename', config, fetchImpl: fake(record) });
  assert.equal(record[0].url, 'https://huseyinboyraz.com.tr/paste/api');
  assert.deepEqual(JSON.parse(record[0].init.body), { content: 'print(1)', title: 'Deobfuscated result', language: 'text', expiration: '1d' });
  assert.equal(record[0].init.headers.authorization, undefined);
  assert.equal(link.url, 'https://huseyinboyraz.com.tr/paste/Abc123');
  assert.equal(link.rawUrl, 'https://huseyinboyraz.com.tr/paste/raw/Abc123');
});
test('credentials, binary, empty and oversized data never leave', async () => {
  const calls = []; const fetchImpl = fake(calls);
  for (const content of ['', 'a\0b', 'x'.repeat(config.maxBytes + 1), 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz012345']) {
    await assert.rejects(createRawLink({ content, config, fetchImpl }));
  }
  process.env.TEST_SECRET = 'example-secret-value-123456';
  try { await assert.rejects(createRawLink({ content: process.env.TEST_SECRET, config, fetchImpl }), e => e.code === 'RAW_LINK_CREDENTIAL'); }
  finally { delete process.env.TEST_SECRET; }
  assert.equal(calls.length, 0);
});
test('malformed ids and failed requests do not produce links', async () => {
  await assert.rejects(createRawLink({ content: 'ok', config, fetchImpl: fake([], { success: true, id: '../bad' }) }), e => e.code === 'RAW_LINK_MALFORMED');
  await assert.rejects(createRawLink({ content: 'ok', config, fetchImpl: async () => ({ok:false,status:500}) }), e => e.code === 'RAW_LINK_REJECTED');
});
test('provider selection is explicit and tests never publish implicitly', () => {
  assert.equal(linksPlan({ NODE_TEST_CONTEXT: 'child-v8', PASTEFY_TOKEN: 'x' }), null);
  assert.equal(linksPlan({ PASTEFY_TOKEN: 'x' }).provider, 'raw');
  assert.equal(linksPlan({ PASTEFY_TOKEN: 'x', RESULT_LINK_PROVIDER:'pastefy' }).provider, 'pastefy');
  assert.equal(linksPlan({ RESULT_LINKS: 'off' }), null);
});
test('uses prepared attachments, preserves output on failure and rejects invalid UTF-8', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'links-'));
  try {
    const source = path.join(dir, 'result.lua'), report = path.join(dir, 'report.md');
    fs.writeFileSync(source, 'print(1)'); fs.writeFileSync(report, 'report');
    const result = {}; const calls = [];
    const response = await attachResultLinks({result, files: [{path:source,name:'result.lua'}, {path:report,name:'report.md'}], env: {}, fetchImpl: fake(calls)});
    assert.equal(response.links.length, 2); assert.equal(calls.length, 2);
    assert.equal(result.paste.rawUrl, 'https://huseyinboyraz.com.tr/paste/raw/Abc123');
    fs.writeFileSync(source, Buffer.from([0xff, 0xfe]));
    const fail = await attachResultLinks({result:{}, files:[{path:source}], env:{}, fetchImpl:fake(calls)});
    assert.notEqual(fail.status, 'published'); assert.equal(calls.length, 2);
    const failed = await attachResultLinks({result:{}, files:[{path:report}], env:{}, fetchImpl:async () => {throw Error('network')} });
    assert.notEqual(failed.status, 'published');
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});
test('smoke script posts to a local service and prints both links', async () => {
  const http = require('node:http');
  const { execFile } = require('node:child_process');
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', chunk => { body += chunk; });
    req.on('end', () => { requests.push({ url: req.url, body: JSON.parse(body) }); res.setHeader('content-type','application/json'); res.end(JSON.stringify({success:true,id:'abc123'})); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}/paste`;
    const output = await new Promise((resolve, reject) => execFile(process.execPath, [path.join(__dirname, '../scripts/rawlink-smoke.js'), '--text', 'hello', '--expires', '1h'], {env:{...process.env, RESULT_LINK_URL:base}}, (err, stdout) => err ? reject(err) : resolve(stdout)));
    assert.match(output, /\/paste\/raw\/abc123/);
    assert.equal(requests[0].url, '/paste/api');
    assert.equal(requests[0].body.expiration, '1h');
  } finally { server.close(); }
});
