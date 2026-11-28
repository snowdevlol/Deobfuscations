'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const handshake = require('../src/obscura-handshake');

// A real bootstrap served by Obscura v4.5.4 for a script. It is public sample
// data, and it is the only evidence available for the wire format.
const STUB = '-- Detected and blocked by Obscura v4.5.4 | https://obscuravm.com | discord.gg/obscuravm\n'
  + 'local B,PT,DL,DLs="https://protected.obscuravm.com","38505a3160e05e080e2949187c5ba6c18aba68324cfb2e0e",'
  + '"https://protected.obscuravm.com/f84c420b04735ec18b72f35489ae5d01/38505a3160e05e080e2949187c5ba6c18aba68324cfb2e0e/download","?" '
  + 'local KK,SD="78a2c2a4477b965f","4a0047b68da16696"';

const PAYLOAD = Buffer.from(`-- protected payload\n${'local chunk = 1\n'.repeat(120)}`, 'utf8');

function jsonReply(value, status = 200) {
  const buffer = Buffer.from(JSON.stringify(value), 'utf8');
  return { buffer, status, encoded: false, headers: { 'content-type': 'application/json' } };
}

test('the bootstrap constants are read, and the hash matches its own hr()', () => {
  const stub = handshake.parseStub(STUB);
  assert.ok(stub, 'the v4.5.4 stub must parse');
  assert.equal(stub.base, 'https://protected.obscuravm.com');
  assert.equal(stub.project, '38505a3160e05e080e2949187c5ba6c18aba68324cfb2e0e');
  assert.equal(stub.key, '78a2c2a4477b965f');
  assert.equal(stub.seed, '4a0047b68da16696');
  // Same arithmetic as the stub: h = (h*31 + byte) % 16777213, six hex digits.
  let expected = 0;
  for (const char of stub.key + stub.seed) expected = (expected * 31 + char.charCodeAt(0)) % 16777213;
  assert.equal(handshake.hashNonce(stub.key + stub.seed), expected.toString(16).padStart(6, '0'));
  assert.match(handshake.hashNonce(stub.key + stub.seed), /^[0-9a-f]{6}$/);
});

test('the nonce and payload URLs are what the bootstrap would request', () => {
  const stub = handshake.parseStub(STUB);
  const nonce = new URL(handshake.nonceUrl(stub));
  assert.equal(nonce.origin + nonce.pathname, `https://protected.obscuravm.com/k/${stub.project}`);
  assert.equal(nonce.searchParams.get('op'), 'hsnonce');
  assert.equal(nonce.searchParams.get('c'), stub.seed);
  assert.equal(nonce.searchParams.get('r'), handshake.hashNonce(stub.key + stub.seed));
  assert.equal(nonce.searchParams.get('rx'), '1');

  const payload = new URL(handshake.payloadUrl(stub, 'abc123'));
  assert.equal(payload.pathname, new URL(stub.download).pathname);
  assert.equal(payload.searchParams.get('n'), 'abc123');
  assert.equal(payload.searchParams.get('exec'), 'Potassium');
});

test('a bootstrap that points away from obscuravm is not followed', () => {
  const foreign = STUB.replaceAll('protected.obscuravm.com', 'evil.test');
  assert.equal(handshake.parseStub(foreign), null);
  // An unrelated script that merely mentions a URL is not a bootstrap either.
  assert.equal(handshake.parseStub('local a = 1\nprint("https://example.org/download")'), null);
  assert.equal(handshake.parseStub(''), null);
});

test('the handshake fetches the nonce, then the payload, and returns the payload', async () => {
  const calls = [];
  const result = await handshake.fetchPayload(
    async (url, maxBytes, options) => {
      calls.push({ url, headers: options.headers, timeoutMs: options.timeoutMs });
      if (url.includes('hsnonce')) return jsonReply({ nonce: 'deadbeef' });
      assert.match(url, /n=deadbeef/);
      return { buffer: PAYLOAD, status: 200, encoded: false, headers: {} };
    },
    STUB,
    { maxBytes: 4096, headers: { 'user-agent': 'Roblox/WinInet' } },
  );
  assert.equal(calls.length, 2);
  assert.ok(calls.every((call) => call.headers['user-agent'] === 'Roblox/WinInet'));
  assert.ok(calls.every((call) => Number.isFinite(call.timeoutMs)));
  assert.equal(result.buffer.toString('utf8'), PAYLOAD.toString('utf8'));
  assert.deepEqual(result.stages.map((stage) => stage.ok), [true, true]);
});

test('a nonce that never arrives, or a refused payload, is an error with stages', async () => {
  const noNonce = await handshake.fetchPayload(async () => jsonReply({ error: 'nope' }), STUB,
    { maxBytes: 4096, headers: {} }).catch((error) => error);
  assert.equal(noNonce.code, 'OBSCURA_NO_NONCE');
  assert.deepEqual(noNonce.stages.map((stage) => stage.stage), ['nonce']);

  const refused = await handshake.fetchPayload(async (url) => (url.includes('hsnonce')
    ? jsonReply({ nonce: 'abcd' })
    : { buffer: Buffer.from('-- Detected and blocked by Obscura v5.3.4'), status: 200, encoded: false, headers: {} }),
  STUB, { maxBytes: 4096, headers: {} }).catch((error) => error);
  assert.equal(refused.code, 'OBSCURA_PAYLOAD_REFUSED');

  const tiny = await handshake.fetchPayload(async (url) => (url.includes('hsnonce')
    ? jsonReply({ nonce: 'abcd' })
    : { buffer: Buffer.from('loadstring("x")()'), status: 200, encoded: false, headers: {} }),
  STUB, { maxBytes: 4096, headers: {} }).catch((error) => error);
  assert.equal(tiny.code, 'OBSCURA_PAYLOAD_REFUSED', 'a stub-sized body is not the payload');

  await assert.rejects(
    handshake.fetchPayload(async () => ({ buffer: Buffer.from('nope'), status: 200, encoded: false, headers: {} }), 'local a = 1', { maxBytes: 4096, headers: {} }),
    (error) => error.code === 'OBSCURA_NO_STUB',
  );
});

test('a bootstrap in the script-host ladder is followed instead of attached', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const seen = [];
  const result = await fetchScriptHost('https://api.obscuravm.com/scripts/6445818981071594971', 8192, {
    fetch: async (url) => {
      seen.push(url);
      if (url === 'https://api.obscuravm.com/scripts/6445818981071594971') {
        return { buffer: Buffer.from(STUB), status: 200, encoded: false, headers: { 'content-type': 'text/plain' } };
      }
      if (url.includes('hsnonce')) return jsonReply({ nonce: 'cafe' });
      return { buffer: PAYLOAD, status: 200, encoded: false, headers: {} };
    },
  });
  assert.equal(result.profile, 'roblox-executor');
  assert.equal(result.extracted, 'handshake');
  assert.equal(result.buffer.toString('utf8'), PAYLOAD.toString('utf8'));
  assert.equal(seen.length, 3);
  assert.ok(!result.buffer.toString('utf8').includes('local B,PT,DL'), 'the bootstrap is not the answer');
});
