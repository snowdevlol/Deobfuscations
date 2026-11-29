'use strict';

/**
 * Reading a response out of a HAR capture.
 *
 * Some hosts answer a bot with their own garbage whatever the request looks
 * like — a gate that wants the browser or the game client, not a fetch. The
 * user's own browser (or client) can make that request legitimately; DevTools
 * saves the whole exchange as a HAR, and this reads the body back out of it.
 *
 * The capture is data: nothing here executes it, and only the body of an entry
 * whose URL matches is returned.
 */

const MAX_ENTRIES = 5000;

function asText(value) {
  return typeof value === 'string' ? value : '';
}

/** The parts of a URL that identify the same request in a capture. */
function keys(value) {
  try {
    const url = new URL(String(value));
    return {
      full: url.href,
      path: url.pathname.replace(/\/+$/, ''),
      pathQuery: `${url.pathname.replace(/\/+$/, '')}${url.search}`,
    };
  } catch {
    return null;
  }
}

function matches(wanted, candidate) {
  if (!wanted || !candidate) return false;
  if (wanted.full === candidate.full) return true;
  // A capture often stores the request under a slightly different query: the
  // nonce or a cache-buster changes, the endpoint does not.
  if (wanted.path && wanted.path === candidate.path) return true;
  return Boolean(wanted.pathQuery && wanted.pathQuery === candidate.pathQuery);
}

/** A body may be stored base64-encoded; anything else is taken as utf-8 text. */
function bodyOf(response) {
  const content = response?.content || {};
  const text = asText(content.text);
  if (!text) return null;
  if (String(content.encoding || '').toLowerCase() === 'base64') {
    try { return Buffer.from(text, 'base64'); } catch { return null; }
  }
  return Buffer.from(text, 'utf8');
}

/**
 * The response in `har` for `url`, or null when the capture holds none.
 *
 * @param {string} har the capture file's text
 * @param {string} url the URL the user asked for
 * @returns {{buffer: Buffer, status: number, contentType: string, entryUrl: string, entries: number}|null}
 */
function extractFromHar(har, url) {
  let parsed;
  try { parsed = JSON.parse(String(har ?? '')); } catch { return null; }
  const entries = parsed?.log?.entries;
  if (!Array.isArray(entries) || !entries.length || entries.length > MAX_ENTRIES) return null;
  const wanted = keys(url);
  if (!wanted) return null;

  let best = null;
  for (const entry of entries) {
    const entryUrl = asText(entry?.request?.url);
    const candidate = keys(entryUrl);
    if (!matches(wanted, candidate)) continue;
    const buffer = bodyOf(entry?.response);
    if (!buffer || !buffer.length) continue;
    const status = Number(entry?.response?.status) || 0;
    const contentType = asText(entry?.response?.content?.mimeType).split(';')[0].trim().toLowerCase();
    // A capture of a page usually holds more than one response for the same
    // path (an HTML shell, then the script it fetches): the largest body that is
    // not obviously a page is the payload.
    const rank = (contentType.includes('html') ? 0 : 1) * 1e9 + buffer.length;
    if (!best || rank > best.rank) best = { rank, buffer, status, contentType, entryUrl };
  }
  if (!best) return null;
  return { buffer: best.buffer, status: best.status, contentType: best.contentType, entryUrl: best.entryUrl, entries: entries.length };
}

/** The URLs a capture does hold, reduced to host + path, so a miss is diagnosable. */
function listUrls(har, limit = 8) {
  let parsed;
  try { parsed = JSON.parse(String(har ?? '')); } catch { return []; }
  const entries = parsed?.log?.entries;
  if (!Array.isArray(entries)) return [];
  const out = [];
  for (const entry of entries) {
    try {
      const url = new URL(asText(entry?.request?.url));
      if (!/^https?:$/.test(url.protocol)) continue;
      const item = `${url.hostname}${url.pathname}`.slice(0, 90);
      if (!out.includes(item)) out.push(item);
    } catch { /* not a URL */ }
    if (out.length >= limit) break;
  }
  return out;
}

module.exports = { extractFromHar, listUrls };
