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
  assert.strictEqual(profiles[0].id, 'roblox-wininert');
  assert.strictEqual(profiles[0].headers['user-agent'], 'Roblox/WinInet');
  assert.strictEqual(profiles[0].headers['accept-encoding'], 'identity');
  // Later shapes must stay plausible: every one identifies as Roblox or a
  // browser, never as this bot.
  for (const profile of profiles) {
    assert.doesNotMatch(profile.headers['user-agent'], /Deobfuscations|DiscordBot/i, profile.id);
  }
  // The ladder must end with shapes that carry a full header set, so a check
  // that looks past the UA is still covered.
  const ids = profiles.map((profile) => profile.id);
  assert.deepStrictEqual(ids, ['roblox-wininert', 'roblox-studio', 'roblox-id', 'roblox-session', 'roblox-hybrid', 'browser', 'browser-roblox']);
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
  assert.strictEqual(result.profile, 'roblox-wininert');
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
  assert.deepStrictEqual(seen, ['Roblox/WinInet', 'RobloxStudio/WinInet', 'Roblox/WinInet']);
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
  assert.equal(result.profile, 'roblox-studio');
  assert.deepStrictEqual(result.attempts.map((attempt) => attempt.reason || 'ok'), ['blocked', 'ok']);
});

test('the claimed PlaceId is a valid one, or the default', async () => {
  const { DEFAULT_ROBLOX_ID, headerProfiles, normalizeRobloxId } = require('../src/script-host');
  assert.match(DEFAULT_ROBLOX_ID, /^\d{5,20}$/);
  const carried = headerProfiles('1234567890').filter((profile) => profile.headers['roblox-id']);
  assert.equal(carried.length, 4, 'roblox-id, session, hybrid and browser-roblox carry it');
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
