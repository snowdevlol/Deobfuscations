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

  const urls = [...body.matchAll(/https?:\/\/[^\s"'()<>\\]+/g)].map((match) => match[0]);
  const download = urls.find((url) => /\/download(?:[?#]|$)/i.test(url) && hostAllowed(url)) || null;
  if (!download) return null;

  let parsedDownload;
  try { parsedDownload = new URL(download); } catch { return null; }
  if (!hostAllowed(download)) return null;

  const base = urls.find((url) => {
    try {
      const candidate = new URL(url);
      return candidate.origin === parsedDownload.origin && candidate.pathname === '/' && candidate.search === '';
    } catch { return false; }
  }) || parsedDownload.origin;

  // The project token is the segment the download path puts before /download.
  const segments = parsedDownload.pathname.split('/').filter(Boolean);
  const project = segments.length >= 2 ? segments[segments.length - 2] : null;
  if (!project || !/^[0-9a-f]{8,128}$/i.test(project)) return null;

  // `local KK,SD="…","…"` in the known builds; otherwise the two hex literals
  // that are not part of a URL.
  const named = /local\s+KK\s*,\s*SD\s*=\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']/.exec(body);
  let key = named ? named[1] : null;
  let seed = named ? named[2] : null;
  if (!key || !seed) {
    const literals = [...body.matchAll(/["']([0-9a-f]{8,64})["']/gi)]
      .map((match) => match[1])
      .filter((value) => !urls.some((url) => url.includes(value)));
    if (literals.length >= 2) [key, seed] = literals;
  }
  if (!key || !seed) return null;

  return { base, download, project, key, seed };
}

function nonceUrl(stub) {
  const url = new URL(`/k/${stub.project}`, stub.base);
  url.searchParams.set('rx', '1');
  url.searchParams.set('op', 'hsnonce');
  url.searchParams.set('c', stub.seed);
  url.searchParams.set('r', hashNonce(stub.key + stub.seed));
  url.searchParams.set('uid', '1');
  url.searchParams.set('pid', '0');
  return url.href;
}

function payloadUrl(stub, nonce) {
  const url = new URL(stub.download);
  url.searchParams.set('n', nonce);
  url.searchParams.set('plr', 'Player');
  url.searchParams.set('pid', '0');
  url.searchParams.set('exec', 'Potassium');
  return url.href;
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
  const askNonce = nonceUrl(stub);
  let nonceResponse;
  try {
    nonceResponse = await fetchOnce(askNonce, 64 * 1024, { headers, decompress: true, timeoutMs: 10000 });
  } catch (error) {
    stages.push({ stage: 'nonce', ok: false, reason: error.code || 'error' });
    throw Object.assign(new Error('The nonce request failed.'), { code: error.code || 'OBSCURA_NONCE', stages });
  }
  const nonce = nonceFrom(nonceResponse.buffer.toString('utf8'));
  stages.push({ stage: 'nonce', ok: Boolean(nonce), status: nonceResponse.status });
  if (!nonce) throw Object.assign(new Error('The host did not return a nonce.'), { code: 'OBSCURA_NO_NONCE', stages });

  const askPayload = payloadUrl(stub, nonce);
  let payloadResponse;
  try {
    payloadResponse = await fetchOnce(askPayload, maxBytes, { headers, decompress: true, timeoutMs: 20000 });
  } catch (error) {
    stages.push({ stage: 'payload', ok: false, reason: error.code || 'error' });
    throw Object.assign(new Error('The payload request failed.'), { code: error.code || 'OBSCURA_PAYLOAD', stages });
  }
  const buffer = payloadResponse.buffer;
  const usable = buffer.length >= MIN_PAYLOAD_BYTES && !isRefusal(buffer);
  stages.push({ stage: 'payload', ok: usable, status: payloadResponse.status, bytes: buffer.length });
  if (!usable) {
    throw Object.assign(new Error('The payload request was refused or answered with a stub.'), { code: 'OBSCURA_PAYLOAD_REFUSED', stages });
  }
  return { buffer, status: payloadResponse.status, nonceStatus: nonceResponse.status, stages };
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
};
