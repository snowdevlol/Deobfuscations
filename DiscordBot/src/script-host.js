'use strict';

/**
 * Fetching a script from a host that does not want to be fetched.
 *
 * Obscura's script endpoint refuses plain HTTP clients: it answers only inside
 * the game, so a bot asking politely gets a refusal, an HTML page or an empty
 * body. The rest of this file is the client side of that check — the same
 * request ladder a Roblox client would produce, tried in order, stopping at the
 * first response that actually contains a script.
 *
 * Every attempt goes through `fetchRobloxUrl`, so the SSRF guards stay in place:
 * public HTTPS only, DNS pinned per request, redirects revalidated, size capped.
 * This adds request shapes, not reach.
 */

/** Hosts known to serve scripts through an API that filters its callers. */
const SCRIPT_HOSTS = [
  /(^|\.)obscuravm\.com$/i,
  /(^|\.)obscuralua\.com$/i,
  /(^|\.)obscura\.lol$/i,
];

const MAX_ATTEMPTS = 8;

/**
 * Per-attempt deadline. The ladder can make six requests, so a host that hangs
 * must not be able to hold the bot for six times the single-request timeout.
 */
const ATTEMPT_TIMEOUT_MS = 8000;

/**
 * Failures a different request shape cannot fix: the answer never arrived, it
 * was too big, or the body could not be decoded. Retrying those would only
 * multiply the timeout by four and hammer a host we cannot read anyway.
 */
/**
 * The blocker an anti-HTTP gate redirects to. Seeing this is a stronger signal
 * than a generic HTML refusal: the host answered, and said why.
 */
const BLOCKER_PATH = /(^|\.)obscura(vm|lua)?\.(com|lol)$/i;

function isBlockerUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return BLOCKER_PATH.test(url.hostname) && /\/blocked\/?$/i.test(url.pathname);
  } catch {
    return false;
  }
}

const TERMINAL_CODES = ['GET_TOO_LARGE', 'GET_TIMEOUT', 'GET_UNSAFE_URL', 'GET_REDIRECTS', 'GET_ENCODING'];

/**
 * The `roblox-id` a client sends is the PlaceId of the running game. A value
 * that is not a plausible PlaceId would fail any check that reads it, so the
 * fallback is a long-running public place and `SCRIPT_HOST_ROBLOX_ID` can point
 * at the game a deployment actually serves.
 */
const DEFAULT_ROBLOX_ID = '920587237';

function normalizeRobloxId(value) {
  const text = String(value ?? '').trim();
  return /^\d{5,20}$/.test(text) ? text : DEFAULT_ROBLOX_ID;
}

/**
 * Header sets in the order a real client would emit them. The first is what the
 * game sends; later entries add the identity headers a browser or Studio build
 * would carry, in case the check looks at more than the user agent.
 */
function headerProfiles(robloxId = DEFAULT_ROBLOX_ID) {
  const id = normalizeRobloxId(robloxId);
  return [
    {
      id: 'roblox-wininert',
      headers: {
        'user-agent': 'Roblox/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
      },
    },
    {
      id: 'roblox-studio',
      headers: {
        'user-agent': 'RobloxStudio/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
      },
    },
    {
      id: 'roblox-id',
      headers: {
        // What `game:HttpGet` actually puts on the wire from inside a game: the
        // game client UA plus the PlaceId, and nothing a browser would add.
        'user-agent': 'Roblox/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
        'roblox-id': id,
      },
    },
    {
      id: 'roblox-session',
      headers: {
        // The same plus a referer and origin. A real client does not send these
        // for a bare HttpGet, so they come after the faithful shape.
        'user-agent': 'Roblox/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
        'roblox-id': id,
        referer: 'https://www.roblox.com/',
        origin: 'https://www.roblox.com',
      },
    },
    {
      id: 'roblox-hybrid',
      headers: {
        // A game client UA with the header set a browser would also send. Some
        // checks look for the full set rather than the UA alone, and a script
        // endpoint sees plenty of real browser traffic.
        'user-agent': 'Roblox/WinInet',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'accept-encoding': 'identity',
        'roblox-id': id,
        referer: 'https://www.roblox.com/',
        origin: 'https://www.roblox.com',
      },
    },
    {
      id: 'browser',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'accept-encoding': 'identity',
      },
    },
    {
      id: 'browser-roblox',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'accept-encoding': 'identity',
        'roblox-id': id,
        referer: 'https://www.roblox.com/',
      },
    },
  ];
}

/**
 * Headers that describe the connection itself. A captured set may contain them,
 * but letting a caller set them would let one header override framing.
 */
const FORBIDDEN_HEADERS = new Set(['host', 'content-length', 'connection', 'transfer-encoding', 'upgrade', 'te', 'expect', 'keep-alive', 'trailer']);

/** Drop unsafe names, and anything that could split the request line. */
function sanitizeHeaders(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [name, rawValue] of Object.entries(input)) {
    const key = String(name).trim().toLowerCase();
    if (!key || FORBIDDEN_HEADERS.has(key)) continue;
    if (!/^[a-z0-9!#$%&'*+.^_`|~-]+$/.test(key)) continue;
    const value = String(rawValue).replace(/[\r\n\u0000]+/g, ' ').trim();
    if (!value || value.length > 1024) continue;
    out[key] = value;
  }
  return out;
}

/**
 * A profile built from headers the operator captured from a real client. It is
 * tried first, because a captured shape is better evidence than a guess.
 */
function customProfile(headers) {
  const safe = sanitizeHeaders(headers);
  if (!Object.keys(safe).length) return null;
  return { id: 'captured', headers: safe };
}

function isScriptHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase();
  if (!host) return false;
  return SCRIPT_HOSTS.some((pattern) => pattern.test(host));
}

/** The keys a JSON wrapper is known to put the payload under. */
const ENVELOPE_KEYS = ['code', 'script', 'source', 'luau', 'lua', 'content', 'data', 'body', 'result'];

function looksLikeLua(text) {
  return /(^|\n)\s*(?:local|return|function|--|for|while|if)\b/.test(text) || /\bend\b/.test(text);
}

function textFrom(value, depth = 0) {
  if (depth > 3 || value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value !== 'object') return null;
  for (const key of ENVELOPE_KEYS) {
    if (typeof value[key] === 'string' && value[key].trim()) return value[key];
    if (value[key] && typeof value[key] === 'object') {
      const nested = textFrom(value[key], depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

/**
 * Pull the script out of whatever the endpoint answered with.
 *
 * @returns {{text:string, from:'body'|'json'}|null}
 */
function extractScript(buffer) {
  if (!buffer || !buffer.length) return null;
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const trimmed = text.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed = null;
    try { parsed = JSON.parse(trimmed); }
    catch { parsed = null; }
    if (parsed !== null) {
      // It parsed as JSON, so the body is an envelope. If no field holds a
      // script, this is an error or status document — returning it as though it
      // were the script would deliver `{"error":"not found"}` to the user.
      const inner = textFrom(parsed);
      return inner && inner.trim() ? { text: inner, from: 'json' } : null;
    }
  }
  if (!trimmed) return null;
  // An HTML page is not the script, even when it contains one in a tag.
  if (/^<(!doctype|html)/i.test(trimmed)) return null;
  return { text, from: 'body' };
}

/**
 * Try each profile until one returns something that is actually a script.
 *
 * @param {string} url
 * @param {number} maxBytes
 * @param {{fetch:Function, headers:object, robloxId:string}} [deps]
 * @returns {Promise<{buffer:Buffer, status:number, profile:string, extracted:string, attempts:Array}>}
 */
async function fetchScriptHost(url, maxBytes, deps = {}) {
  const fetchOnce = deps.fetch || require('./download').fetchRobloxUrl;
  const captured = customProfile(deps.headers);
  const ladder = (captured ? [captured] : []).concat(headerProfiles(deps.robloxId)).slice(0, MAX_ATTEMPTS);
  const attempts = [];
  let lastError = null;
  for (const profile of ladder) {
    try {
      const response = await fetchOnce(url, maxBytes, { headers: profile.headers, decompress: true, timeoutMs: ATTEMPT_TIMEOUT_MS });
      const script = extractScript(response.buffer);
      if (script) {
        attempts.push({ profile: profile.id, status: response.status, ok: true, from: script.from });
        return {
          buffer: Buffer.from(script.text, 'utf8'),
          status: response.status,
          profile: profile.id,
          extracted: script.from,
          attempts,
        };
      }
      attempts.push({ profile: profile.id, status: response.status, ok: false, reason: script ? 'empty' : 'no-script' });
      lastError = Object.assign(new Error('The host answered without a script.'), { code: 'GET_NO_SCRIPT' });
    } catch (error) {
      const blocked = error.code === 'GET_HTML' && isBlockerUrl(error.finalUrl);
      attempts.push({ profile: profile.id, status: error.httpStatus ?? null, ok: false, reason: blocked ? 'blocked' : (error.code || 'error') });
      lastError = error;
      if (TERMINAL_CODES.includes(error.code)) break;
    }
  }
  // Every shape reached the blocker page: the gate is not about the request
  // shape at all, so say that instead of reporting another HTML page.
  const blockedOnly = attempts.length > 0 && attempts.every((attempt) => attempt.reason === 'blocked');
  const failure = Object.assign(
    new Error(blockedOnly
      ? 'The host redirected every shape to its blocking page.'
      : 'Every request shape was refused; the host did not return a script.'),
    { code: blockedOnly ? 'GET_BLOCKED' : (lastError?.code || 'GET_REFUSED'), attempts },
  );
  throw failure;
}

module.exports = { DEFAULT_ROBLOX_ID, MAX_ATTEMPTS, SCRIPT_HOSTS, extractScript, fetchScriptHost, headerProfiles, isBlockerUrl, isScriptHost, normalizeRobloxId, sanitizeHeaders };
