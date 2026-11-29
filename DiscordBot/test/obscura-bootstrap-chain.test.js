'use strict';

const test = require('node:test');
const assert = require('node:assert');
const scriptHost = require('../src/script-host');

// The shape a build hands out: two URL literals, the project token in the
// download path, and the key/seed pair the nonce hash is built from.
const BOOTSTRAP = [
  'local B, PT, DL = "https://api.obscuravm.com",',
  '  "a928e41a8bf82f3ac293635ac5965ff18ec3c83bd02d8e10",',
  '  "https://api.obscuravm.com/b6cd239369cc2127adf0d6a2/a928e41a8bf82f3ac293635ac5965ff18ec3c83bd02d8e10/download"',
  'local KK, SD = "0dae2f6ee83d7596", "0332a3dc945eef24"',
  'return loadstring(DL .. "?n=" .. n)()',
].join('\n');

/**
 * A newer build does not hand out its bootstrap as text: it hands out this
 * rotating-XOR wrapper, which decodes to the bootstrap and calls loadstring.
 * Built here from a bootstrap of that shape, so the fixture is derivable.
 */
function wrap(text) {
  let key = 233;
  const encoded = [...Buffer.from(text, 'utf8')].map((byte) => {
    key = (key * 157 + 251) % 256;
    return (byte + key) % 256;
  });
  return `local d = {${encoded.join(',')}}\nlocal k = 233\nlocal t = {}\nfor i = 1, #d do\n  k = (k * 157 + 251) % 256\n  t[i] = string.char((d[i] - k) % 256)\nend\nloadstring(table.concat(t))()\n`;
}

test('a plain bootstrap is read without unwrapping', () => {
  const resolved = scriptHost.resolveStub(BOOTSTRAP);
  assert.equal(resolved.layers, 0);
  assert.equal(resolved.stub.project, 'a928e41a8bf82f3ac293635ac5965ff18ec3c83bd02d8e10');
  assert.equal(resolved.stub.seed, '0332a3dc945eef24');
});

test('a wrapped bootstrap is unwrapped before its constants are read', () => {
  const resolved = scriptHost.resolveStub(wrap(BOOTSTRAP));
  assert.equal(resolved.layers, 1);
  assert.equal(resolved.stub.project, 'a928e41a8bf82f3ac293635ac5965ff18ec3c83bd02d8e10');
  assert.equal(resolved.stub.key, '0dae2f6ee83d7596');
  assert.match(resolved.stub.download, /\/b6cd239369cc2127adf0d6a2\/a928e41a/);
});

test('a script with no handshake stays untouched', () => {
  assert.equal(scriptHost.resolveStub('local x = 1\nprint(x)\n'), null);
});

test('the fetch runs the handshake and returns the payload, not the wrapper', async () => {
  const payload = Buffer.from(`-- payload\n${'x'.repeat(4096)}`, 'utf8');
  const seen = [];
  const wrapped = wrap(BOOTSTRAP);
  const fetchOnce = async (url) => {
    if (/\/scripts\//.test(url)) {
      return { buffer: Buffer.from(wrapped, 'utf8'), status: 200, headers: { 'content-type': 'text/plain' } };
    }
    seen.push(url);
    if (/op=hsnonce/.test(url)) return { buffer: Buffer.from('{"ok":true,"nonce":"a1b2c3d4"}'), status: 200, headers: {} };
    if (/\/download\?n=/.test(url)) return { buffer: payload, status: 200, headers: {} };
    throw new Error(`unexpected request: ${url}`);
  };
  const result = await scriptHost.fetchScriptHost('https://api.obscuravm.com/scripts/8325884935516334300', 5 * 1024 * 1024, {
    fetch: fetchOnce,
    headers: { 'user-agent': 'Roblox/WinInet' },
  });
  assert.equal(result.extracted, 'handshake');
  assert.equal(result.stubLayers, 1);
  assert.equal(result.buffer.length, payload.length);
  assert.equal(result.buffer.toString('utf8'), payload.toString('utf8'));
  assert.ok(seen.some((url) => /\/k\/a928e41a/.test(url)), 'the nonce request uses the unwrapped project token');
  assert.ok(seen.some((url) => /\/download\?n=a1b2c3d4/.test(url)), 'the payload request carries the nonce');
});

test('a host refusal keeps the code the host gave', async () => {
  const handshake = require('../src/obscura-handshake');
  const fetchOnce = async () => ({ buffer: Buffer.from('{"ok":false,"err":"ua"}'), status: 403, headers: {} });
  await assert.rejects(
    () => handshake.fetchPayload(fetchOnce, BOOTSTRAP, { maxBytes: 1024 * 1024, headers: {} }),
    (error) => {
      assert.equal(error.code, 'OBSCURA_ERR_UA');
      // Two shapes for one identity, then a stop: the refusal is about the
      // client, so another identity cannot change it.
      assert.deepEqual(error.stages.map((stage) => stage.err), ['ua', 'ua']);
      return true;
    },
  );
  // The code is what the user is shown; it is a fixed token, not host text.
  const { t } = require('../src/i18n');
  assert.match(t('err_get_host_refused', 'en', { code: 'ua' }), /err=ua/);
});
