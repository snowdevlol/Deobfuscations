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

// The v5.3.4 bootstrap actually served for a script: a banner comment, then the
// same handshake with different constants. The payload URL is the script URL
// itself and the project token is a standalone literal, not a path segment.
const STUB_V5 = '-- Your dumper got detected and blocked by Obscura v5.3.4 | https://obscuravm.com | discord.gg/CC4Tgft5w7\n'
  + 'local _HG=game.HttpGet local function _get(u) if _HG then return _HG(game,u) else return game:HttpGet(u) end end '
  + 'local B,PT,DL,DLs="https://api.obscuravm.com","7740f176483105e1727a5d72ca024e7ba689f410d4d1aa03",'
  + '"https://api.obscuravm.com/scripts/6445818981071594971","?" '
  + 'local KK,SD="4d1fbbe8a43cce30","fa549a1bd25d7cc3" local function hr(x) '
  + 'local h=0 for i=1,#x do h=(h*31+x:byte(i))%16777213 end return string.format("%06x",h) end local R=hr(KK..SD)';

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
  // The minimal shape is exactly what the bootstrap builds; the executor extras
  // are the fallback, not the default.
  assert.equal(payload.searchParams.get('exec'), null);
  assert.equal(nonce.searchParams.get('uid'), null);
  // The full shape is the one that says who is asking: a player, the place, the
  // user id and a hardware id. The player is generated, never "Player" forever.
  const identity = handshake.makeIdentity({ placeId: '1234567890', random: () => 0.42 });
  const fullPayload = new URL(handshake.payloadUrl(stub, 'abc123', 'full', identity));
  assert.equal(fullPayload.searchParams.get('exec'), identity.executor);
  assert.equal(fullPayload.searchParams.get('plr'), identity.username);
  assert.equal(fullPayload.searchParams.get('pid'), '1234567890');
  assert.equal(fullPayload.searchParams.get('uid'), identity.userId);
  assert.match(fullPayload.searchParams.get('hwid'), /^[0-9a-f]{32}$/);
  const fullNonce = new URL(handshake.nonceUrl(stub, 'full', identity));
  assert.equal(fullNonce.searchParams.get('uid'), identity.userId);
  assert.equal(fullNonce.searchParams.get('plr'), identity.username);
  assert.equal(fullNonce.searchParams.get('pid'), '1234567890');
});

test('the v5.3.4 bootstrap parses, including its script URL and literal token', () => {
  const stub = handshake.parseStub(STUB_V5);
  assert.ok(stub, 'the v5.3.4 bootstrap must parse');
  assert.equal(stub.base, 'https://api.obscuravm.com');
  assert.equal(stub.download, 'https://api.obscuravm.com/scripts/6445818981071594971');
  assert.equal(stub.project, '7740f176483105e1727a5d72ca024e7ba689f410d4d1aa03');
  assert.equal(stub.key, '4d1fbbe8a43cce30');
  assert.equal(stub.seed, 'fa549a1bd25d7cc3');
  // These must be exactly the requests the bootstrap itself would build.
  assert.equal(handshake.nonceUrl(stub, 'plain'),
    'https://api.obscuravm.com/k/7740f176483105e1727a5d72ca024e7ba689f410d4d1aa03'
    + '?rx=1&op=hsnonce&c=fa549a1bd25d7cc3&r=' + handshake.hashNonce(stub.key + stub.seed));
  assert.equal(handshake.payloadUrl(stub, 'abc', 'plain'),
    'https://api.obscuravm.com/scripts/6445818981071594971?n=abc');
  // The banner in front of the code is not mistaken for a decoy body.
  const { decoyReason } = require('../src/script-host');
  assert.equal(decoyReason(STUB_V5), null);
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
  assert.equal(result.variant, 'plain');
});

test('a refused minimal shape is retried once with the executor parameters', async () => {
  const calls = [];
  const result = await handshake.fetchPayload(
    async (url, maxBytes, options) => {
      calls.push(url);
      const full = url.includes('plr=');
      if (url.includes('hsnonce')) return jsonReply(full ? { nonce: 'beef' } : { error: 'nope' });
      return { buffer: PAYLOAD, status: 200, encoded: false, headers: {} };
    },
    STUB_V5,
    { maxBytes: 4096, headers: {} },
  );
  assert.equal(result.variant, 'full');
  assert.equal(result.buffer.toString('utf8'), PAYLOAD.toString('utf8'));
  assert.equal(calls.length, 3, 'minimal nonce, then the full nonce and payload');
});

test('a nonce that never arrives, or a refused payload, is an error with stages', async () => {
  const noNonce = await handshake.fetchPayload(async () => jsonReply({ error: 'nope' }), STUB,
    { maxBytes: 4096, headers: {} }).catch((error) => error);
  assert.equal(noNonce.code, 'OBSCURA_NO_NONCE');
  // Both shapes are attempted before the handshake is called off.
  assert.deepEqual(noNonce.stages.map((stage) => stage.stage), ['nonce', 'nonce']);
  assert.ok(noNonce.stages.every((stage) => stage.ok === false));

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

test('the refusal code the host returns is carried out, not flattened', async () => {
  const { refusalFrom } = require('../src/obscura-handshake');
  assert.equal(refusalFrom('{"ok":false,"err":"ua"}'), 'ua');
  assert.equal(refusalFrom('{"ok":true,"nonce":"ab"}'), null);
  assert.equal(refusalFrom('{"ok":false,"err":"<script>"}'), null);
  assert.equal(refusalFrom('not json'), null);

  // This is the real answer the nonce endpoint gives a non-client client.
  const error = await handshake.fetchPayload(
    async () => jsonReply({ ok: false, err: 'ua' }),
    STUB_V5,
    { maxBytes: 4096, headers: {} },
  ).catch((caught) => caught);
  assert.equal(error.code, 'OBSCURA_ERR_UA');
  assert.equal(error.stages[0].err, 'ua');
  assert.match(error.message, /err=ua/);
});

test('a dumper banner is retried with a different player, not the same one', async () => {
  assert.ok(handshake.parseStub(STUB));
  const seen = [];
  const players = new Set();
  let blockedPlayer = null;
  let nonces = 0;
  const fetchOnce = async (url) => {
    seen.push(url);
    if (/\/k\//.test(url)) return jsonReply({ nonce: `a1b2c3d4${++nonces}` });
    const player = new URL(url).searchParams.get('plr');
    // A gate that banners a request with no player, blacklists the first player
    // that gets detected, and keeps refusing that same player afterwards.
    if (!player || blockedPlayer === null || player === blockedPlayer) {
      if (player && blockedPlayer === null) blockedPlayer = player;
      return { buffer: Buffer.from('-- Dumper Detect | blocked by Obscura v5.3.4\n'), status: 200, headers: {} };
    }
    players.add(player);
    return { buffer: PAYLOAD, status: 200, headers: {} };
  };
  const result = await handshake.fetchPayload(fetchOnce, STUB, { maxBytes: 1e6, headers: {} });
  assert.equal(result.variant, 'full');
  assert.equal(result.buffer.toString('utf8'), PAYLOAD.toString('utf8'));
  // The second identity is a different player, so the gate let it through.
  const sent = seen.filter((url) => /plr=/.test(url) && !/\/k\//.test(url)).map((url) => new URL(url).searchParams.get('plr'));
  assert.equal(sent.length, 2);
  assert.notEqual(sent[0], sent[1]);
  assert.ok(result.stages.some((stage) => stage.stage === 'payload' && stage.banner));
});

test('a nonce refusal stops instead of retrying every identity against the client gate', async () => {
  let requests = 0;
  const fetchOnce = async () => { requests += 1; return jsonReply({ ok: false, err: 'ua' }, 403); };
  await assert.rejects(() => handshake.fetchPayload(fetchOnce, STUB, { maxBytes: 1e6, headers: {} }),
    (error) => {
      assert.equal(error.code, 'OBSCURA_ERR_UA');
      // Two shapes for one identity: plain and full, then a stop.
      assert.equal(requests, 2);
      return true;
    });
});

test('every identity is disposable and plausible, and the ladder ends on an anonymous one', () => {
  const ladder = handshake.identityLadder({ placeId: '1234567890' });
  assert.equal(ladder.length, 3);
  for (const identity of ladder) {
    assert.match(identity.username, /^[A-Za-z0-9_]{3,20}$/);
    assert.match(identity.userId, /^\d{1,15}$/);
    assert.equal(identity.placeId, '1234567890');
    assert.match(identity.hwid, /^[0-9a-f]{32}$/);
    assert.match(identity.gameId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    assert.ok(handshake.EXECUTOR_NAMES.includes(identity.executor));
  }
  assert.equal(ladder[1].username, 'Guest');
});

test('the anti-dump banner stops the handshake instead of repeating it', async () => {
  const DUMP = 'Unauthorized script dump detected | https://obscuravm.com | discord.gg/CC4Tgft5w7';
  const calls = [];
  const fetchOnce = async (url) => {
    calls.push(url);
    if (/\/k\//.test(url)) return jsonReply({ nonce: 'abcd1234' });
    return { buffer: Buffer.from(DUMP), status: 200, headers: {} };
  };
  const error = await handshake.fetchPayload(fetchOnce, STUB, { maxBytes: 1e6, headers: {} }).catch((caught) => caught);
  assert.equal(error.code, 'OBSCURA_PAYLOAD_REFUSED');
  assert.equal(error.banner, DUMP);
  // One nonce, one payload: the banner is the gate's verdict on the client, so
  // the remaining identities and shapes are not spent on it.
  assert.equal(calls.length, 2);
  assert.deepEqual(error.stages.map((stage) => stage.stage), ['nonce', 'payload']);
  assert.equal(calls.filter((url) => !/\/k\//.test(url)).length, 1);
});
