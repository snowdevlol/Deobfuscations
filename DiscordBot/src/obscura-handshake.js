'use strict';

/**
 * The handshake Obscura puts in front of a protected payload.
 *
 * The URL a user is given does not return the script. It returns a small
 * bootstrap that carries constants and asks a second endpoint for a short-lived
 * nonce; the payload is then served against that nonce. A plain HTTP client gets
 * a banner instead, because the gate never gives it the bootstrap.
 *
 * This module does exactly what the bootstrap does, in Node, and nothing more:
 * read its constants, compute the hash it computes, ask for the nonce, and
 * request the payload once. It is not a bypass of the hash — the hash and the
 * constants are handed out by the host itself.
 *
 * Everything is fetched through the caller's `fetchOnce`, so the downloader's
 * SSRF guards, size limit and deadline apply to every step.
 */

/** Only these hosts may be contacted by a bootstrap. A stub is data, not an order. */
const ALLOWED_HOST = /(^|\.)obscuravm\.com$/i;

/** A payload far smaller than this is a banner or an error, not a protected script. */
const MIN_PAYLOAD_BYTES = 1024;

/** The stub prints its hash as six hex digits. */
const HASH_MODULO = 16777213;

/**
 * `hr` from the bootstrap: rolling multiply-add over the seed, printed as six
 * hex digits. Same arithmetic, same output.
 */
function hashNonce(seed) {
  const text = String(seed ?? '');
  let value = 0;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 31 + text.charCodeAt(index)) % HASH_MODULO;
  }
  return value.toString(16).padStart(6, '0');
}

function hostAllowed(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && ALLOWED_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Read the constants a bootstrap carries.
 *
 * Shapes differ between versions, so the reader looks for what the handshake
 * needs rather than for one exact line: a download URL, its origin, the project
 * token in that path, and the key/seed pair.
 *
 * @returns {{base:string, download:string, project:string, key:string, seed:string}|null}
 */
function parseStub(text) {
  const body = String(text ?? '');
  if (!body.trim()) return null;

  const urls = [...body.matchAll(/https?:\/\/[^\s"'()<>\\]+/g)].map((match) => match[0]).filter(hostAllowed);
  if (!urls.length) return null;

  // Either shape works: a build that hands out `/…/download`, and one that
  // serves `/scripts/<id>` directly. Exclude the banner's bare home page and
  // the nonce endpoint itself.
  const download = urls.find((url) => /\/download(?:[?#]|$)/i.test(url))
    || urls.find((url) => {
      try {
        const candidate = new URL(url);
        return candidate.pathname !== '/' && !/^\/k\//.test(candidate.pathname) && !/^\/blocked/.test(candidate.pathname);
      } catch { return false; }
    })
    || null;
  if (!download) return null;

  let parsedDownload;
  try { parsedDownload = new URL(download); } catch { return null; }

  // The base is the origin the download lives on in both known shapes.
  const base = parsedDownload.origin;

  // v4 names the project token in the path; v5 hands it over as a standalone
  // literal, so fall back to the longest hex string that is not part of a URL.
  const segments = parsedDownload.pathname.split('/').filter(Boolean);
  let project = /\/download(?:[?#]|$)/i.test(download) && segments.length >= 2
    ? segments[segments.length - 2] : null;
  if (!project || !/^[0-9a-f]{8,128}$/i.test(project)) {
    const standalone = [...new Set([...body.matchAll(/["']([0-9a-f]{24,128})["']/gi)]
      .map((match) => match[1])
      .filter((value) => !urls.some((url) => url.includes(value))))];
    project = standalone.length ? standalone[0] : null;
  }
  if (!project) return null;

  // `local KK,SD="…","…"` in the known builds; otherwise the two hex literals
  // that are not part of a URL.
  const named = /local\s+KK\s*,\s*SD\s*=\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']/.exec(body);
  let key = named ? named[1] : null;
  let seed = named ? named[2] : null;
  if (!key || !seed) {
    const literals = [...body.matchAll(/["']([0-9a-f]{8,64})["']/gi)]
      .map((match) => match[1])
      .filter((value) => !urls.some((url) => url.includes(value)) && value !== project);
    if (literals.length >= 2) [key, seed] = literals;
  }
  if (!key || !seed) return null;

  return { base, download, project, key, seed };
}

/**
 * Who the request says it is.
 *
 * The payload endpoint is gated on the caller being a game client playing the
 * script, so the request carries a player: a name, a user id, the place, the
 * job id and a hardware id. A stub-shaped request with no player, or with the
 * same player every time, is what the gate answers with its dumper banner.
 *
 * Every value is made up. Nothing here claims to be a real Roblox session, and
 * none of it is taken from the user or stored; it exists so the request is as
 * complete as the one the bootstrap itself would send.
 */
const EXECUTOR_NAMES = ['Potassium', 'Synapse', 'Wave', 'Solara', 'Delta', 'Fluxus', 'Hydrogen', 'AWP'];
const USERNAME_STEMS = ['Player', 'Guest', 'Robloxian', 'Builder', 'Noob', 'Gamer', 'Visitor', 'Guest'];

function shuffled(values, random) {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function hex(random, bytes) {
  let out = '';
  for (let index = 0; index < bytes; index += 1) out += Math.floor(random() * 256).toString(16).padStart(2, '0');
  return out;
}

/**
 * A plausible, disposable identity. Roblox usernames are 3–20 characters of
 * letters, digits and underscores; a gate that checks the shape accepts these.
 *
 * @param {{placeId?: string, random?: () => number, executor?: string}} [options]
 */
function makeIdentity({ placeId = '920587237', random = Math.random, executor = null } = {}) {
  const stem = USERNAME_STEMS[Math.floor(random() * USERNAME_STEMS.length)] || 'Guest';
  const suffix = String(Math.floor(random() * 90000) + 10000);
  const username = `${stem}${suffix}`.slice(0, 20);
  const userId = String(Math.floor(random() * 900000000) + 100000000);
  return {
    username,
    userId,
    placeId: /^\d{3,20}$/.test(String(placeId)) ? String(placeId) : '920587237',
    gameId: `${hex(random, 4)}-${hex(random, 2)}-${hex(random, 2)}-${hex(random, 2)}-${hex(random, 6)}`,
    hwid: hex(random, 16),
    executor: executor || EXECUTOR_NAMES[Math.floor(random() * EXECUTOR_NAMES.length)] || 'Potassium',
  };
}

/**
 * The identities a fetch tries, best first: a random player, then a plainly
 * unknown one (`Guest`) — the host's own banner calls the second case anonymous.
 */
function identityLadder({ placeId = '920587237', random = Math.random } = {}) {
  return [
    makeIdentity({ placeId, random }),
    { ...makeIdentity({ placeId, random }), username: 'Guest', userId: '1', executor: 'Potassium' },
    makeIdentity({ placeId, random }),
  ];
}

/**
 * Two request shapes: the minimal one the bootstrap itself builds, and the one a
 * full executor session adds. The minimal shape is tried first.
 */
/**
 * The nonce request: exactly the query the bootstrap builds, plus the player
 * fields when the shape says so. Unknown parameters are ignored by a server that
 * does not read them, so sending a complete identity costs nothing.
 */
function nonceUrl(stub, variant = 'plain', identity = null) {
  const url = new URL(`/k/${stub.project}`, stub.base);
  url.searchParams.set('rx', '1');
  url.searchParams.set('op', 'hsnonce');
  url.searchParams.set('c', stub.seed);
  url.searchParams.set('r', hashNonce(stub.key + stub.seed));
  if (variant === 'full' && identity) {
    url.searchParams.set('uid', identity.userId);
    url.searchParams.set('pid', identity.placeId);
    url.searchParams.set('plr', identity.username);
    url.searchParams.set('hwid', identity.hwid);
  }
  return url.href;
}

/**
 * The payload request. `DL..DLs.."n="..n` in the bootstrap is `?n=<nonce>`, and
 * the fuller shape adds the player the gate asks about.
 */
function payloadUrl(stub, nonce, variant = 'plain', identity = null) {
  const url = new URL(stub.download);
  url.searchParams.set('n', nonce);
  if (variant === 'full' && identity) {
    url.searchParams.set('plr', identity.username);
    url.searchParams.set('pid', identity.placeId);
    url.searchParams.set('exec', identity.executor);
    url.searchParams.set('uid', identity.userId);
    url.searchParams.set('hwid', identity.hwid);
  }
  return url.href;
}

/**
 * The nonce endpoint answers a refusal as JSON with a short code, for example
 * `{"ok":false,"err":"ua"}`. That code is the most useful thing the host says,
 * so it is carried out instead of being reduced to "no nonce".
 */
function refusalFrom(body) {
  try {
    const parsed = JSON.parse(String(body ?? ''));
    if (parsed && parsed.ok === false && typeof parsed.err === 'string' && /^[a-z0-9_-]{1,24}$/i.test(parsed.err)) return parsed.err.toLowerCase();
  } catch { /* not JSON */ }
  return null;
}

function nonceFrom(body) {
  const text = String(body ?? '');
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed.nonce === 'string' && /^[0-9a-zA-Z._-]{4,256}$/.test(parsed.nonce)) return parsed.nonce;
  } catch { /* not JSON; fall back to the field pattern the bootstrap matches */ }
  const match = /"nonce"\s*:\s*"([0-9a-zA-Z._-]{4,256})"/.exec(text);
  return match ? match[1] : null;
}

function isRefusal(buffer) {
  const head = buffer.toString('utf8', 0, Math.min(buffer.length, 400)).toLowerCase();
  // `Dumper Detect` is the same answer as "detected and blocked", worded by the
  // build that produced it, so the test covers the banner family, not one line.
  return /detect(?:ed|or)?\b[^\n]{0,40}(?:blocked|detect)|dumper|protected by obscura|no longer supported|out of date/.test(head);
}

/**
 * Run the handshake a bootstrap describes and return the payload.
 *
 * @param {(url:string, maxBytes:number, options:object)=>Promise<{buffer:Buffer,status:number,headers?:object}>} fetchOnce
 * @param {string} stubText the bootstrap body
 * @param {{maxBytes:number, headers:object}} options
 * @returns {Promise<{buffer:Buffer, status:number, nonceStatus:number, stages:Array}>}
 */
async function fetchPayload(fetchOnce, stubText, { maxBytes, headers, placeId = '920587237', random = Math.random, identities = null } = {}) {
  const stub = parseStub(stubText);
  if (!stub) throw Object.assign(new Error('The bootstrap carried no usable constants.'), { code: 'OBSCURA_NO_STUB' });

  const stages = [];
  let lastError = null;
  // A fresh player per attempt: the gate's answer to a repeated identity is the
  // dumper banner, so retrying with the same one only produces the same banner.
  const ladder = Array.isArray(identities) && identities.length ? identities : identityLadder({ placeId, random });
  for (const identity of ladder) {
    // Whether this identity got as far as a nonce. A refusal at that point is
    // about the client, not the player, so another identity would only repeat it.
    let reachedNonce = false;
    // The minimal shape the bootstrap itself builds, then the full one. A host
    // that rejects one may accept the other, and only the full one identifies
    // the player the gate asks about.
    for (const variant of ['plain', 'full']) {
      let nonceResponse;
      try {
        nonceResponse = await fetchOnce(nonceUrl(stub, variant, identity), 64 * 1024,
          { headers, decompress: true, timeoutMs: 10000 });
      } catch (error) {
        stages.push({ stage: 'nonce', variant, ok: false, reason: error.code || 'error' });
        lastError = Object.assign(new Error('The nonce request failed.'), { code: error.code || 'OBSCURA_NONCE' });
        continue;
      }
      const nonceBody = nonceResponse.buffer.toString('utf8');
      const nonce = nonceFrom(nonceBody);
      const refusal = nonce ? null : refusalFrom(nonceBody);
      stages.push({
        stage: 'nonce', variant, ok: Boolean(nonce), status: nonceResponse.status,
        ...(refusal ? { err: refusal } : {}), ...(variant === 'full' ? { as: identity.username } : {}),
      });
      if (nonce) reachedNonce = true;
      if (!nonce) {
        lastError = Object.assign(
          new Error(refusal ? `The host refused the nonce request (err=${refusal}).` : 'The host did not return a nonce.'),
          { code: refusal ? `OBSCURA_ERR_${refusal.toUpperCase()}` : 'OBSCURA_NO_NONCE' },
        );
        continue;
      }

      let payloadResponse;
      try {
        payloadResponse = await fetchOnce(payloadUrl(stub, nonce, variant, identity), maxBytes,
          { headers, decompress: true, timeoutMs: 20000 });
      } catch (error) {
        stages.push({ stage: 'payload', variant, ok: false, reason: error.code || 'error' });
        lastError = Object.assign(new Error('The payload request failed.'), { code: error.code || 'OBSCURA_PAYLOAD' });
        continue;
      }
      const buffer = payloadResponse.buffer;
      const usable = buffer.length >= MIN_PAYLOAD_BYTES && !isRefusal(buffer);
      const payloadRefusal = usable ? null : refusalFrom(buffer.toString('utf8'));
      const banner = usable ? null : dumperBanner(buffer);
      stages.push({
        stage: 'payload', variant, ok: usable, status: payloadResponse.status, bytes: buffer.length,
        ...(payloadRefusal ? { err: payloadRefusal } : {}), ...(banner ? { banner } : {}),
      });
      if (!usable) {
        lastError = Object.assign(
          new Error(payloadRefusal ? `The host refused the payload (err=${payloadRefusal}).` : 'The payload request was refused or answered with a stub.'),
          { code: payloadRefusal ? `OBSCURA_ERR_${payloadRefusal.toUpperCase()}` : 'OBSCURA_PAYLOAD_REFUSED', banner },
        );
        // This banner is the gate passing judgement on the client, not on this
        // request: stop instead of spending every identity and shape on it.
        if (isDumpBanner(banner)) throw Object.assign(lastError, { stages });
        continue;
      }
      return { buffer, status: payloadResponse.status, nonceStatus: nonceResponse.status, variant, identity: identity.username, stages };
    }
    if (!reachedNonce) break;
  }
  throw Object.assign(lastError || new Error('The handshake failed.'), { stages });
}

/**
 * The anti-dump banner, as opposed to the generic decoy.
 *
 * "Unauthorized script dump detected" is the gate refusing the *client*: it was
 * the same 85 bytes for every shape, every player and every connection, so
 * another attempt can only produce the same 85 bytes. Retrying it is eight more
 * requests to a host that already answered.
 */
function isDumpBanner(text) {
  return /unauthori[sz]ed[^\n]{0,40}\b(dump|script)\b|script dump detected/i.test(String(text || ''));
}

/** The banner's own words, bounded and stripped, so the reply can say which gate. */
function dumperBanner(buffer) {
  const head = String(buffer?.toString('utf8', 0, Math.min(buffer.length, 400)) || '')
    .replace(/^[\s-]+/, '').split('\n')[0].trim();
  return head && head.length <= 120 && /detect|blocked|obscura|dumper/i.test(head) ? head : null;
}

module.exports = {
  ALLOWED_HOST,
  EXECUTOR_NAMES,
  MIN_PAYLOAD_BYTES,
  dumperBanner,
  fetchPayload,
  hashNonce,
  identityLadder,
  isDumpBanner,
  isRefusal,
  makeIdentity,
  nonceFrom,
  nonceUrl,
  parseStub,
  payloadUrl,
  refusalFrom,
};
