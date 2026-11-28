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
 * Two request shapes: the minimal one the bootstrap itself builds, and the one a
 * full executor session adds. The minimal shape is tried first.
 */
function nonceUrl(stub, variant = 'plain') {
  const url = new URL(`/k/${stub.project}`, stub.base);
  url.searchParams.set('rx', '1');
  url.searchParams.set('op', 'hsnonce');
  url.searchParams.set('c', stub.seed);
  url.searchParams.set('r', hashNonce(stub.key + stub.seed));
  if (variant === 'full') {
    url.searchParams.set('uid', '1');
    url.searchParams.set('pid', '0');
  }
  return url.href;
}

function payloadUrl(stub, nonce, variant = 'plain') {
  const url = new URL(stub.download);
  url.searchParams.set('n', nonce);
  if (variant === 'full') {
    url.searchParams.set('plr', 'Player');
    url.searchParams.set('pid', '0');
    url.searchParams.set('exec', 'Potassium');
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
  return /detected and blocked|protected by obscura|no longer supported|out of date/.test(head);
}

/**
 * Run the handshake a bootstrap describes and return the payload.
 *
 * @param {(url:string, maxBytes:number, options:object)=>Promise<{buffer:Buffer,status:number,headers?:object}>} fetchOnce
 * @param {string} stubText the bootstrap body
 * @param {{maxBytes:number, headers:object}} options
 * @returns {Promise<{buffer:Buffer, status:number, nonceStatus:number, stages:Array}>}
 */
async function fetchPayload(fetchOnce, stubText, { maxBytes, headers }) {
  const stub = parseStub(stubText);
  if (!stub) throw Object.assign(new Error('The bootstrap carried no usable constants.'), { code: 'OBSCURA_NO_STUB' });

  const stages = [];
  let lastError = null;
  // The minimal shape the bootstrap builds, then the fuller executor shape.
  // Both are cheap; a host that rejects one may accept the other.
  for (const variant of ['plain', 'full']) {
    let nonceResponse;
    try {
      nonceResponse = await fetchOnce(nonceUrl(stub, variant), 64 * 1024,
        { headers, decompress: true, timeoutMs: 10000 });
    } catch (error) {
      stages.push({ stage: 'nonce', variant, ok: false, reason: error.code || 'error' });
      lastError = Object.assign(new Error('The nonce request failed.'), { code: error.code || 'OBSCURA_NONCE' });
      continue;
    }
    const nonceBody = nonceResponse.buffer.toString('utf8');
    const nonce = nonceFrom(nonceBody);
    const refusal = nonce ? null : refusalFrom(nonceBody);
    stages.push({ stage: 'nonce', variant, ok: Boolean(nonce), status: nonceResponse.status, ...(refusal ? { err: refusal } : {}) });
    if (!nonce) {
      lastError = Object.assign(
        new Error(refusal ? `The host refused the nonce request (err=${refusal}).` : 'The host did not return a nonce.'),
        { code: refusal ? `OBSCURA_ERR_${refusal.toUpperCase()}` : 'OBSCURA_NO_NONCE' },
      );
      continue;
    }

    let payloadResponse;
    try {
      payloadResponse = await fetchOnce(payloadUrl(stub, nonce, variant), maxBytes,
        { headers, decompress: true, timeoutMs: 20000 });
    } catch (error) {
      stages.push({ stage: 'payload', variant, ok: false, reason: error.code || 'error' });
      lastError = Object.assign(new Error('The payload request failed.'), { code: error.code || 'OBSCURA_PAYLOAD' });
      continue;
    }
    const buffer = payloadResponse.buffer;
    const usable = buffer.length >= MIN_PAYLOAD_BYTES && !isRefusal(buffer);
    const payloadRefusal = usable ? null : refusalFrom(buffer.toString('utf8'));
    stages.push({ stage: 'payload', variant, ok: usable, status: payloadResponse.status, bytes: buffer.length, ...(payloadRefusal ? { err: payloadRefusal } : {}) });
    if (!usable) {
      lastError = Object.assign(
        new Error(payloadRefusal ? `The host refused the payload (err=${payloadRefusal}).` : 'The payload request was refused or answered with a stub.'),
        { code: payloadRefusal ? `OBSCURA_ERR_${payloadRefusal.toUpperCase()}` : 'OBSCURA_PAYLOAD_REFUSED' },
      );
      continue;
    }
    return { buffer, status: payloadResponse.status, nonceStatus: nonceResponse.status, variant, stages };
  }
  throw Object.assign(lastError || new Error('The handshake failed.'), { stages });
}

module.exports = {
  ALLOWED_HOST,
  MIN_PAYLOAD_BYTES,
  fetchPayload,
  hashNonce,
  nonceFrom,
  nonceUrl,
  parseStub,
  payloadUrl,
  refusalFrom,
};
