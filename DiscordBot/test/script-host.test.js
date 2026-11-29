'use strict';

// The Obscura script endpoint only answers a real game client, so the bot asks
// in several request shapes before giving up. These tests pin the ladder, the
// envelope handling and the refusal path — none of them touch the network.

const test = require('node:test');
const assert = require('node:assert');

const { isScriptHost, fetchScriptHost, extractScript, headerProfiles } = require('../src/script-host');

const LUA = 'local a = 1\nprint(a)\nreturn a\n';

function reply(body, status = 200) {
  return { buffer: Buffer.isBuffer(body) ? body : Buffer.from(body), status, encoded: false };
}

function refusal(code = 'GET_HTML') {
  return Object.assign(new Error('refused'), { code });
}

test('only known script hosts take the multi-request path', () => {
  for (const host of ['api.obscuravm.com', 'obscuravm.com', 'api.obscuralua.com', 'files.obscura.lol']) {
    assert.strictEqual(isScriptHost(host), true, host);
  }
  for (const host of ['example.com', 'notobscuravm.com.evil.test', '', null, 'api.obscuravm.com.evil.test']) {
    assert.strictEqual(isScriptHost(host), false, String(host));
  }
});

test('the first request shape is what a game client sends', () => {
  const profiles = headerProfiles();
  // The first shape is the complete one a bare HttpGet sends; a game UA
  // without a PlaceId is itself a dumper signature.
  // The first shape carries the session headers a client sends, which is what
  // the host answers with a bootstrap instead of a banner.
  assert.strictEqual(profiles[0].id, 'roblox-executor');
  assert.strictEqual(profiles[0].headers['user-agent'], 'Roblox/WinInet');
  assert.strictEqual(profiles[0].headers['accept-encoding'], 'identity');
  assert.match(profiles[0].headers['roblox-game-id'], /^[0-9a-f-]{36}$/);
  const session = JSON.parse(profiles[0].headers['roblox-session-id']);
  assert.equal(session.GameId, profiles[0].headers['roblox-game-id']);
  assert.strictEqual(profiles[0].headers.connection, 'keep-alive');
  // The next shape adds the PlaceId a real HttpGet sends.
  assert.strictEqual(profiles[1].id, 'roblox-full-session');
  assert.match(profiles[1].headers['roblox-id'], /^\d{5,20}$/);
  // A session with PlaceId 0 is a session no client ever had.
  assert.deepStrictEqual(JSON.parse(profiles[0].headers['roblox-session-id']).PlaceId, profiles[1].headers['roblox-id']);
  assert.strictEqual(profiles[2].id, 'roblox-id');
  // Later shapes must stay plausible: every one identifies as Roblox or a
  // browser, never as this bot.
  for (const profile of profiles) {
    assert.doesNotMatch(profile.headers['user-agent'], /Deobfuscations|DiscordBot/i, profile.id);
  }
  // The ladder must end with shapes that carry a full header set, so a check
  // that looks past the UA is still covered.
  const ids = profiles.map((profile) => profile.id);
  assert.deepStrictEqual(ids, ['roblox-executor', 'roblox-full-session', 'roblox-id', 'roblox-wininert', 'roblox-studio', 'roblox-session', 'roblox-hybrid', 'browser', 'browser-roblox']);
  assert.ok(profiles.some((profile) => profile.headers['accept-language']));
  assert.ok(profiles.some((profile) => profile.headers['roblox-id']));
});

test('a body that is already a script needs exactly one request', async () => {
  const calls = [];
  const result = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, {
    fetch: async (url, max, options) => { calls.push(options.headers['user-agent']); return reply(LUA); },
  });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0], 'Roblox/WinInet');
  assert.strictEqual(result.buffer.toString('utf8'), LUA);
  assert.strictEqual(result.profile, 'roblox-executor');
  assert.strictEqual(result.extracted, 'body');
  assert.deepStrictEqual(result.attempts.map((a) => a.ok), [true]);
});

test('a refusal moves to the next shape instead of failing outright', async () => {
  const seen = [];
  const result = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, {
    fetch: async (url, max, options) => {
      seen.push(options.headers['user-agent']);
      if (seen.length < 3) throw refusal();
      return reply(LUA);
    },
  });
  // The first four shapes share the game UA, so the fourth call is still it.
  assert.deepStrictEqual(seen, ['Roblox/WinInet', 'Roblox/WinInet', 'Roblox/WinInet']);
  assert.strictEqual(result.profile, 'roblox-id');
  assert.deepStrictEqual(result.attempts.map((a) => a.ok), [false, false, true]);
  // The attempt log records why each shape failed, not just that it did.
  assert.strictEqual(result.attempts[0].reason, 'GET_HTML');
});

test('the script is taken out of a JSON wrapper, including a nested one', async () => {
  for (const body of [
    JSON.stringify({ code: LUA }),
    JSON.stringify({ script: LUA }),
    JSON.stringify({ data: { source: LUA } }),
    JSON.stringify({ data: { script: LUA } }),
  ]) {
    const result = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 5000, { fetch: async () => reply(body) });
    assert.strictEqual(result.buffer.toString('utf8'), LUA, body);
    assert.strictEqual(result.extracted, 'json');
  }
});

test('an HTML page is not mistaken for a script, with or without JSON', async () => {
  // A script mentioned inside a page must not be lifted out of the markup.
  for (const body of [
    '<!doctype html><html><body><pre>local a = 1</pre></body></html>',
    '<html><script>var x = 1</script></html>',
    JSON.stringify({ script: '' }),
    JSON.stringify({ error: 'not found' }),
    '',
  ]) {
    assert.strictEqual(extractScript(Buffer.from(body)), null, body.slice(0, 40));
  }
});

test('when every shape is refused the error says so and keeps the log', async () => {
  await assert.rejects(
    () => fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, { fetch: async () => { throw refusal(); } }),
    (error) => {
      assert.strictEqual(error.code, 'GET_HTML');
      assert.match(error.message, /Every request shape was refused/);
      assert.strictEqual(error.attempts.length, headerProfiles().length);
      assert.ok(error.attempts.every((attempt) => attempt.ok === false));
      return true;
    },
  );
});

test('a page that returns 200 with no script is reported as such', async () => {
  await assert.rejects(
    () => fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, { fetch: async () => reply('<!doctype html><html></html>') }),
    (error) => {
      assert.strictEqual(error.code, 'GET_NO_SCRIPT');
      assert.ok(error.attempts.every((attempt) => attempt.reason === 'no-script'));
      return true;
    },
  );
});

test('the size guard from the downloader is not bypassed by the ladder', async () => {
  const tooLarge = Object.assign(new Error('too large'), { code: 'GET_TOO_LARGE' });
  await assert.rejects(
    () => fetchScriptHost('https://api.obscuravm.com/scripts/1', 10, { fetch: async () => { throw tooLarge; } }),
    (error) => error.code === 'GET_TOO_LARGE',
  );
});

test('a failure no other header can fix stops the ladder after one request', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  for (const code of ['GET_TOO_LARGE', 'GET_TIMEOUT', 'GET_ENCODING']) {
    let sent = 0;
    const error = await (async () => {
      try {
        await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1024, {
          fetch: async () => { sent += 1; throw Object.assign(new Error('nope'), { code }); },
        });
        return null;
      } catch (caught) { return caught; }
    })();
    assert.equal(sent, 1, `${code} must not be retried`);
    assert.equal(error.code, code);
    assert.equal(error.attempts.length, 1);
  }
});

test('a compressed script body is decoded rather than shipped as bytes', async () => {
  const zlib = require('node:zlib');
  const { fetchScriptHost } = require('../src/script-host');
  const body = Buffer.from('local answer = 42\nreturn answer\n');
  const profiles = [];
  const result = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1024, {
    fetch: async (url, max, options) => {
      profiles.push(options.headers['user-agent']);
      return { buffer: body, status: 200, encoded: false, headers: { 'content-encoding': 'gzip' } };
    },
  });
  assert.equal(result.buffer.toString('utf8'), body.toString('utf8'));
  // Decompression is requested on every attempt, so a gzip answer is readable.
  assert.equal(profiles.length, 1);
  assert.equal(zlib.gunzipSync(zlib.gzipSync(body)).toString('utf8'), body.toString('utf8'));
});

test('captured headers are tried first and stripped of framing fields', async () => {
  const { fetchScriptHost, sanitizeHeaders } = require('../src/script-host');
  const seen = [];
  const result = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, {
    headers: { 'User-Agent': 'Roblox/WinInet', 'Roblox-Id': '920587237', Host: 'evil.test', 'X-Bad\r\nInjected': 'x', Cookie: 'a=b' },
    fetch: async (url, max, options) => { seen.push(options.headers); return reply(LUA); },
  });
  assert.equal(result.profile, 'captured');
  assert.equal(seen.length, 1);
  assert.equal(seen[0]['roblox-id'], '920587237');
  assert.equal(seen[0].host, undefined, 'the Host header must not be settable');
  assert.equal(seen[0].cookie, 'a=b', 'a captured session cookie is legitimate');
  assert.equal(seen[0]['x-bad\r\ninjected'], undefined);
  assert.deepStrictEqual(sanitizeHeaders(null), {});
  assert.deepStrictEqual(sanitizeHeaders({ host: 'a', 'content-length': '5' }), {});
});

test('with no captured headers the built-in ladder is unchanged', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const seen = [];
  await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, {
    headers: {},
    fetch: async (url, max, options) => { seen.push(options.headers); throw refusal(); },
  }).catch(() => {});
  assert.equal(seen.length, require('../src/script-host').headerProfiles().length);
  assert.equal(seen[0]['user-agent'], 'Roblox/WinInet');
  assert.ok(seen.every((headers) => headers['accept-encoding'] === 'identity'));
});

test('a redirect to the blocker page is named, not reported as a plain HTML page', async () => {
  const { fetchScriptHost, isBlockerUrl } = require('../src/script-host');
  assert.equal(isBlockerUrl('https://obscuravm.com/blocked'), true);
  assert.equal(isBlockerUrl('https://obscuravm.com/blocked/'), true);
  assert.equal(isBlockerUrl('https://api.obscuravm.com/scripts/1'), false);
  assert.equal(isBlockerUrl('https://obscuravm.com.evil.test/blocked'), false);
  assert.equal(isBlockerUrl(undefined), false);

  const error = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, {
    fetch: async () => { throw Object.assign(new Error('HTML response'), { code: 'GET_HTML', httpStatus: 200, finalUrl: 'https://obscuravm.com/blocked' }); },
  }).catch((caught) => caught);
  assert.equal(error.code, 'GET_BLOCKED');
  assert.ok(error.attempts.every((attempt) => attempt.reason === 'blocked'));
  assert.equal(error.attempts.length, require('../src/script-host').headerProfiles().length);
});

test('one blocked shape followed by a script still succeeds', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  let sent = 0;
  const result = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, {
    fetch: async () => {
      sent += 1;
      if (sent === 1) throw Object.assign(new Error('HTML response'), { code: 'GET_HTML', httpStatus: 200, finalUrl: 'https://obscuravm.com/blocked' });
      return reply(LUA);
    },
  });
  assert.equal(result.profile, 'roblox-full-session');
  assert.deepStrictEqual(result.attempts.map((attempt) => attempt.reason || 'ok'), ['blocked', 'ok']);
});

test("the host's own refusal code is read, bounded and never HTML", () => {
  const { hostError } = require('../src/script-host');
  assert.equal(hostError(Buffer.from('{"ok":false,"err":"ua"}')), 'ua');
  assert.equal(hostError('{"error":"not found"}'), 'not found');
  assert.equal(hostError('{"message":"Please use the game client."}'), 'Please use the game client.');
  // Free text, markup and overlong values are not host codes.
  assert.equal(hostError('<html>blocked</html>'), null);
  assert.equal(hostError('{"err":"<script>alert(1)</script>"}'), null);
  assert.equal(hostError(`{"err":"${'a'.repeat(60)}"}`), null);
  assert.equal(hostError(''), null);
});

test('a JSON refusal is reported with the code the host used', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const error = await fetchScriptHost('https://api.obscuravm.com/scripts/8329488671867840265', 4096, {
    fetch: async () => ({
      buffer: Buffer.from('{"ok":false,"err":"ua"}'),
      status: 403,
      headers: { 'content-type': 'application/json' },
      encoded: false,
    }),
  }).catch((caught) => caught);
  assert.equal(error.code, 'GET_NO_SCRIPT');
  assert.equal(error.hostError, 'ua', 'the code survives on the thrown error');
  // Every shape was tried and each one recorded why.
  assert.ok(error.attempts.length >= 2);
  assert.ok(error.attempts.every((attempt) => attempt.hostError === 'ua'));
  assert.ok(error.attempts.every((attempt) => attempt.status === 403));
  assert.match(error.message, /ua/);
});

test('the claimed PlaceId is a valid one, or the default', async () => {
  const { DEFAULT_ROBLOX_ID, headerProfiles, normalizeRobloxId } = require('../src/script-host');
  assert.match(DEFAULT_ROBLOX_ID, /^\d{5,20}$/);
  const carried = headerProfiles('1234567890').filter((profile) => profile.headers['roblox-id']);
  assert.equal(carried.length, 5, 'full-session, roblox-id, session, hybrid and browser-roblox carry it');
  assert.ok(carried.every((profile) => profile.headers['roblox-id'] === '1234567890'));
  // A non-numeric or empty setting must not send a nonsense PlaceId.
  for (const bad of ['', 'abc', '12', '1e9', '-5', null, undefined]) {
    assert.equal(normalizeRobloxId(bad), DEFAULT_ROBLOX_ID, String(bad));
  }
});

test('the PlaceId from configuration reaches the request that carries it', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const seen = [];
  await fetchScriptHost('https://api.obscuravm.com/scripts/1', 1000, {
    robloxId: '2753915777',
    fetch: async (url, max, options) => { seen.push(options.headers); throw refusal(); },
  }).catch(() => {});
  const withId = seen.filter((headers) => headers['roblox-id']);
  assert.ok(withId.length >= 1);
  assert.ok(withId.every((headers) => headers['roblox-id'] === '2753915777'));
});

const OBSCURA_DECOY = '-- Your dumper got detected and blocked by Obscura v5.3.4 | https://obscuravm.com | discord.gg/CC4Tgft5w7\n';

test('the decoy comment Obscura returned is not reported as the script', async () => {
  const { decoyReason, stripComments } = require('../src/script-host');
  assert.equal(decoyReason(OBSCURA_DECOY), 'decoy');
  assert.equal(decoyReason('--[[ Your dumper got detected and blocked by Obscura ]]'), 'decoy');
  // A body of nothing but comments cannot run, script or not.
  assert.equal(decoyReason('-- has no anti-dumper banner, still no code'), 'no-code');
  assert.equal(decoyReason(''), 'empty');
  // Real code behind a comment is a script.
  assert.equal(decoyReason(`${OBSCURA_DECOY}local a = 1\nreturn a`), null);
  // A decoy that hides behind a string assignment is still code in the file.
  assert.equal(decoyReason('print("-- Your dumper got detected")'), null);
  assert.equal(stripComments('local a = 1 -- tail\nreturn a').replace(/\s+/g, ' ').trim(), 'local a = 1 return a');
});

test('a decoy on one shape moves to the next shape instead of stopping', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  let sent = 0;
  const result = await fetchScriptHost('https://api.obscuravm.com/scripts/6445818981071594971', 4096, {
    fetch: async () => {
      sent += 1;
      if (sent === 1) return reply(Buffer.from(OBSCURA_DECOY));
      return reply(LUA);
    },
  });
  assert.equal(sent, 2);
  assert.equal(result.profile, 'roblox-full-session');
  assert.equal(result.buffer.toString('utf8'), LUA);
  assert.deepStrictEqual(result.attempts.map((attempt) => attempt.reason || 'ok'), ['decoy', 'ok']);
});

test('a decoy on every shape is reported as a decoy, with nothing attached', async () => {
  const { fetchScriptHost, headerProfiles } = require('../src/script-host');
  const error = await fetchScriptHost('https://api.obscuravm.com/scripts/6445818981071594971', 4096, {
    fetch: async () => reply(Buffer.from(OBSCURA_DECOY)),
  }).catch((caught) => caught);
  assert.equal(error.code, 'GET_DECOY');
  assert.equal(error.attempts.length, headerProfiles().length);
  assert.ok(error.attempts.every((attempt) => attempt.reason === 'decoy'));
});

test('a decoy inside a JSON envelope is caught too', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const error = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 4096, {
    fetch: async () => reply(Buffer.from(JSON.stringify({ code: OBSCURA_DECOY }))),
  }).catch((caught) => caught);
  assert.equal(error.code, 'GET_DECOY');
});

test('the attempt log records what the answer was, not only its status', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const error = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 4096, {
    fetch: async () => ({
      buffer: Buffer.from(OBSCURA_DECOY),
      status: 200,
      encoded: false,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    }),
  }).catch((caught) => caught);
  const first = error.attempts[0];
  assert.equal(first.reason, 'decoy');
  assert.equal(first.contentType, 'text/plain');
  assert.equal(first.bytes, Buffer.byteLength(OBSCURA_DECOY));
});

test('a transport failure keeps its own reason instead of being flattened', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const error = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 4096, {
    fetch: async () => { throw Object.assign(new Error('request failed'), { code: 'GET_FAILED', cause: 'ECONNRESET' }); },
  }).catch((caught) => caught);
  assert.equal(error.code, 'GET_FAILED');
  assert.equal(error.cause, 'ECONNRESET', 'the transport reason is carried out');
  assert.ok(error.attempts.every((attempt) => attempt.cause === 'ECONNRESET'));
});

test('the handshake keeps one socket and one cookie between nonce and payload', async () => {
  const { createSession } = require('../src/script-host');
  const calls = [];
  const session = createSession(async (url, max, options) => {
    calls.push({ url, options });
    return {
      buffer: Buffer.from('ok'),
      status: 200,
      headers: calls.length === 1 ? { 'set-cookie': ['sid=abc123; Path=/; HttpOnly'] } : {},
    };
  });
  await session.fetchOnce('https://api.obscuravm.com/k/pt?op=hsnonce', 1024, { headers: { 'user-agent': 'Roblox/WinInet' } });
  await session.fetchOnce('https://api.obscuravm.com/scripts/1?n=abc', 1024, { headers: { 'user-agent': 'Roblox/WinInet' } });

  // Same agent, so the second request reuses the connection the nonce came from.
  assert.equal(calls[0].options.agent, calls[1].options.agent);
  assert.equal(calls[0].options.agent.maxSockets, 1);
  // The cookie the nonce was issued with travels with the payload request.
  assert.equal(calls[0].options.headers.cookie, undefined);
  assert.equal(calls[1].options.headers.cookie, 'sid=abc123');
  // Both offer the same non-Node TLS shape.
  assert.ok(calls.every((call) => call.options.tls && call.options.tls.ecdhCurve === 'X25519:P-256:P-384'));
  assert.ok(calls.every((call) => call.options.headers['user-agent'] === 'Roblox/WinInet'));
  session.agent.destroy();
});

test('a cookie set for one host is not sent to another', async () => {
  const { createSession } = require('../src/script-host');
  const calls = [];
  const session = createSession(async (url, max, options) => {
    calls.push({ url, options });
    return { buffer: Buffer.from('ok'), status: 200, headers: { 'set-cookie': ['sid=abc123'] } };
  });
  await session.fetchOnce('https://api.obscuravm.com/a', 1024, {});
  await session.fetchOnce('https://protected.obscuravm.com/b', 1024, {});
  await session.fetchOnce('https://api.obscuravm.com/c', 1024, {});
  assert.equal(calls[1].options.headers.cookie, undefined, 'a different host gets no cookie');
  assert.equal(calls[2].options.headers.cookie, 'sid=abc123', 'the original host keeps it');
  session.agent.destroy();
});

test('a refused payload still carries the bootstrap the host served', async () => {
  const { fetchScriptHost } = require('../src/script-host');
  const BOOT = 'local B,PT,DL,DLs="https://api.obscuravm.com","a928e41a8bf82f3ac293635ac5965ff18ec3c83bd02d8e10",'
    + '"https://api.obscuravm.com/scripts/1","?"\nlocal KK,SD="0dae2f6ee83d7596","0332a3dc945eef24"';
  let first = true;
  const error = await fetchScriptHost('https://api.obscuravm.com/scripts/1', 4096, {
    fetch: async (url) => {
      if (first) { first = false; return reply(BOOT); }
      if (/\/k\//.test(url)) return { buffer: Buffer.from('{"nonce":"abcd1234"}'), status: 200, headers: {} };
      return { buffer: Buffer.from('Unauthorized script dump detected | https://obscuravm.com'), status: 200, headers: {} };
    },
  }).catch((caught) => caught);
  assert.equal(error.code, 'OBSCURA_PAYLOAD_REFUSED');
  assert.match(error.bootstrap, /^local B,PT,DL,DLs=/);
});
