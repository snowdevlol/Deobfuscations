'use strict';

const handshake = require('./obscura-handshake');
const unwrap = require('./lua-unwrap');
const { randomUUID } = require('node:crypto');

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

const MAX_ATTEMPTS = 9;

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
 * Header sets in the order a real client would emit them. The first is the
 * complete shape a bare `game:HttpGet` puts on the wire: a game client that
 * sends its User-Agent but no `roblox-id` is itself a dumper signature, so the
 * partial shapes come after the faithful one.
 */
function headerProfiles(robloxId = DEFAULT_ROBLOX_ID, gameId = randomUUID()) {
  const id = normalizeRobloxId(robloxId);
  return [
    {
      id: 'roblox-executor',
      headers: {
        // What an executor's HttpGet puts on the wire: the game user agent plus
        // the two headers the client uses to identify the session. Without
        // them the host answers with its block banner.
        'user-agent': 'Roblox/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
        connection: 'keep-alive',
        'roblox-game-id': gameId,
        // A session whose PlaceId is 0 is a session no client ever had; a gate
        // that reads the pair rejects it as an unknown client.
        'roblox-session-id': JSON.stringify({ GameId: gameId, PlaceId: id }),
      },
    },
    {
      id: 'roblox-full-session',
      headers: {
        // The complete set an executor's HttpGet carries when the place is known:
        // both ids plus the session, which is what a "who is asking" check reads.
        'user-agent': 'Roblox/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
        connection: 'keep-alive',
        'roblox-id': id,
        'roblox-game-id': gameId,
        'roblox-session-id': JSON.stringify({ GameId: gameId, PlaceId: id, UserId: '0' }),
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
        connection: 'keep-alive',
        'roblox-id': id,
      },
    },
    {
      id: 'roblox-wininert',
      headers: {
        'user-agent': 'Roblox/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
        connection: 'keep-alive',
      },
    },
    {
      id: 'roblox-studio',
      headers: {
        'user-agent': 'RobloxStudio/WinInet',
        accept: '*/*',
        'accept-encoding': 'identity',
        connection: 'keep-alive',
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
        connection: 'keep-alive',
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
        connection: 'keep-alive',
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
        connection: 'keep-alive',
      },
    },
    {
      id: 'browser-roblox',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
        'accept-encoding': 'identity',
        connection: 'keep-alive',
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
/**
 * Strip comments so a body can be judged on what it would actually run.
 * Handles `--` to end of line and `--[[ ... ]]` blocks, including the `--[==[`
 * long-bracket forms; a comment marker inside a string is left alone because a
 * real script that ships code still has code outside its comments.
 */
function stripComments(text) {
  let out = '';
  let index = 0;
  let quote = null;
  while (index < text.length) {
    const char = text[index];
    if (quote) {
      out += char;
      if (char === '\\') { out += text[index + 1] || ''; index += 2; continue; }
      if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") { quote = char; out += char; index += 1; continue; }
    if (char === '-' && text[index + 1] === '-') {
      const opener = /^--\[(=*)\[/.exec(text.slice(index));
      if (opener) {
        const closer = `]${opener[1]}]`;
        const end = text.indexOf(closer, index + opener[0].length);
        index = end === -1 ? text.length : end + closer.length;
        out += '\n';
        continue;
      }
      const newline = text.indexOf('\n', index);
      index = newline === -1 ? text.length : newline;
      continue;
    }
    out += char;
    index += 1;
  }
  return out;
}

/**
 * A body that only says it detected a dumper. Obscura answers an automated
 * request with a decoy comment instead of the script, so treating it as the
 * fetched file would hand the user a fake.
 */
const DECOY_BANNER = /(dumper|deobfuscator|debugger|sandbox|spy)\b[^\n]{0,40}\b(detected|blocked)/i;
const DECOY_HOST = /obscura(vm|lua)?\.(com|lol)|discord\.gg\/CC4Tgft5w7/i;

function decoyReason(text) {
  const body = String(text || '');
  if (!body.trim()) return 'empty';
  if (stripComments(body).trim()) return null;
  // Nothing but comments: it cannot run, so it is not the script.
  return DECOY_BANNER.test(body) || DECOY_HOST.test(body) ? 'decoy' : 'no-code';
}

/**
 * A newer build wraps its bootstrap in a rotating-XOR layer, so the constants
 * the handshake needs are not in the body at all: `parseStub` reads nothing and
 * the caller would attach the wrapper as though it were the script. Unwrap the
 * layer the same way the tool does and look for the constants underneath.
 *
 * The unwrapper is a bounded interpreter with no I/O, so this stays static; it
 * runs only for a body that already failed `parseStub` and still looks like a wrapper.
 *
 * @returns {{text:string, stub:object, layers:number}|null}
 */
function resolveStub(text) {
  const direct = handshake.parseStub(text);
  if (direct) return { text, stub: direct, layers: 0 };
  // Cheap precondition: a wrapper always names the host or calls loadstring.
  if (!/obscura|loadstring/i.test(String(text).slice(0, 200000))) return null;
  let layers = [];
  try {
    layers = unwrap.unwrapLayers(text, { maxLayers: 3 }).layers || [];
  } catch {
    return null;
  }
  // Deepest layer first: the innermost text is the one the host wrapped last.
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const stub = handshake.parseStub(layers[index]);
    if (stub) return { text: layers[index], stub, layers: layers.length };
  }
  return null;
}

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

/** The keys an error document is known to put its reason under. */
const ERROR_KEYS = ['err', 'error', 'reason', 'message', 'code'];

/**
 * The host's own word for why it refused.
 *
 * A refusal like `{"ok":false,"err":"ua"}` is the most useful thing in the
 * response: it says the gate rejected the client shape, which no amount of
 * retrying changes. It is reported as a short fixed token (never as free text,
 * never as HTML), so it can be shown to the user and logged.
 *
 * @param {Buffer|string} body
 * @returns {string|null}
 */
function hostError(body) {
  const text = Buffer.isBuffer(body) ? body.subarray(0, 2048).toString('utf8') : String(body ?? '');
  const trimmed = text.trim();
  if (!trimmed.startsWith('{')) return null;
  let parsed = null;
  try { parsed = JSON.parse(trimmed); } catch { return null; }
  if (!parsed || typeof parsed !== 'object') return null;
  for (const key of ERROR_KEYS) {
    const value = parsed[key];
    if (typeof value === 'string' && /^[A-Za-z0-9_.: -]{1,40}$/.test(value.trim())) return value.trim();
  }
  return null;
}

/**
 * Try each profile until one returns something that is actually a script.
 *
 * @param {string} url
 * @param {number} maxBytes
 * @param {{fetch:Function, headers:object, robloxId:string}} [deps]
 * @returns {Promise<{buffer:Buffer, status:number, profile:string, extracted:string, attempts:Array}>}
 */
/**
 * A TLS hello that is not a script's. The gate behind these hosts answers a
 * stock Node handshake with its dumper banner whatever the headers say, so the
 * payload path offers the suite list and curve order a browser offers, over the
 * same HTTP/1.1 the rest of the bot speaks.
 */
const BROWSER_TLS = Object.freeze({
  ciphers: [
    'ECDHE-ECDSA-AES128-GCM-SHA256', 'ECDHE-RSA-AES128-GCM-SHA256',
    'ECDHE-ECDSA-AES256-GCM-SHA384', 'ECDHE-RSA-AES256-GCM-SHA384',
    'ECDHE-ECDSA-CHACHA20-POLY1305', 'ECDHE-RSA-CHACHA20-POLY1305',
    'ECDHE-RSA-AES128-SHA', 'ECDHE-RSA-AES256-SHA',
    'AES128-GCM-SHA256', 'AES256-GCM-SHA384', 'AES128-SHA', 'AES256-SHA',
  ].join(':'),
  ecdhCurve: 'X25519:P-256:P-384',
  sigalgs: 'ECDSA+SHA256:RSA-PSS+SHA256:RSA+SHA256:ECDSA+SHA384:RSA-PSS+SHA384:RSA+SHA384',
  minVersion: 'TLSv1.2',
});

/**
 * One session for one fetch.
 *
 * `game:HttpGet` in a game keeps the connection and the cookies it was given,
 * so the nonce and the payload it authorises leave the client the same way:
 * same socket, same cookie. Sending them from two fresh connections is what a
 * downloader looks like, and the gate answers exactly that with its banner.
 */
function createSession(fetchBase) {
  const agent = require('./download').createHttpAgent();
  const cookies = new Map();
  const fetchOnce = async (target, max, options = {}) => {
    const host = (() => { try { return new URL(target).hostname.toLowerCase(); } catch { return ''; } })();
    const headers = { ...(options.headers || {}) };
    if (cookies.has(host)) headers.cookie = cookies.get(host);
    const response = await fetchBase(target, max, { ...options, headers, agent, tls: BROWSER_TLS });
    const setCookie = response?.headers?.['set-cookie'];
    if (setCookie && host) {
      const pairs = (Array.isArray(setCookie) ? setCookie : [setCookie])
        .map((value) => String(value).split(';')[0].trim())
        .filter((value) => value && value.length <= 300);
      if (pairs.length) cookies.set(host, pairs.join('; ').slice(0, 1000));
    }
    return response;
  };
  return { agent, fetchOnce, cookies };
}

async function fetchScriptHost(url, maxBytes, deps = {}) {
  const baseFetch = deps.fetch || require('./download').fetchRobloxUrl;
  // A test double owns its own transport and must not be wrapped in a session.
  const session = deps.fetch ? { agent: null, fetchOnce: deps.fetch } : createSession(baseFetch);
  const fetchOnce = session.fetchOnce;
  try {
    return await runLadder(url, maxBytes, deps, fetchOnce);
  } finally {
    if (session.agent) session.agent.destroy();
  }
}

async function runLadder(url, maxBytes, deps, fetchOnce) {
  const captured = customProfile(deps.headers);
  const ladder = (captured ? [captured] : []).concat(headerProfiles(deps.robloxId)).slice(0, MAX_ATTEMPTS);
  const attempts = [];
  let lastError = null;
  for (const profile of ladder) {
    try {
      const response = await fetchOnce(url, maxBytes, { headers: profile.headers, decompress: true, timeoutMs: ATTEMPT_TIMEOUT_MS });
      const script = extractScript(response.buffer);
      const decoy = script ? decoyReason(script.text) : null;
      const stub = script && !decoy ? resolveStub(script.text) : null;
      if (stub) {
        // A bootstrap: the script is behind the host's nonce handshake, so run
        // it the way the bootstrap would instead of attaching the stub.
        try {
          const payload = await handshake.fetchPayload(fetchOnce, stub.text, {
            maxBytes,
            headers: profile.headers,
            placeId: normalizeRobloxId(deps.robloxId),
            ...(deps.random ? { random: deps.random } : {}),
            ...(deps.identities ? { identities: deps.identities } : {}),
          });
          attempts.push({ profile: profile.id, status: response.status, ok: true, from: 'handshake', stages: payload.stages });
          return {
            buffer: payload.buffer,
            status: payload.status,
            profile: profile.id,
            extracted: 'handshake',
            stages: payload.stages,
            stubLayers: stub.layers,
            attempts,
          };
        } catch (error) {
          attempts.push({
            profile: profile.id,
            status: response.status,
            ok: false,
            reason: error.code || 'handshake',
            stages: error.stages || [],
            ...(error.banner ? { banner: error.banner } : {}),
          });
          lastError = error;
          // The bootstrap is the one part of the answer the host does hand out,
          // and it is only reachable through this shape: keep it so the caller
          // can pass on what was actually obtained.
          if (stub?.text && stub.text.length <= 262144) lastError.bootstrap = stub.text;
          // A stub is proof this shape is accepted: the refusal came from the
          // handshake or the payload gate, so another header set cannot change
          // the answer and would only multiply the requests.
          if (error.code !== 'OBSCURA_NO_STUB') break;
          continue;
        }
      }
      if (script && !decoy) {
        attempts.push({ profile: profile.id, status: response.status, ok: true, from: script.from });
        return {
          buffer: Buffer.from(script.text, 'utf8'),
          status: response.status,
          profile: profile.id,
          extracted: script.from,
          attempts,
        };
      }
      const refusal = script ? null : hostError(response.buffer);
      const reason = decoy || (script ? 'no-code' : 'no-script');
      attempts.push({
        profile: profile.id,
        status: response.status,
        ok: false,
        reason,
        hostError: refusal,
        // The shape and status alone cannot separate a decoy from a JSON
        // status page, so record what the answer actually was.
        contentType: String(response.headers?.['content-type'] || '').split(';')[0].trim().toLowerCase() || null,
        bytes: response.buffer?.length ?? null,
      });
      // A decoy is the host saying it does not believe the client: another
      // shape may still be believed, so the ladder keeps going.
      lastError = Object.assign(
        new Error(decoy
          ? 'The host answered with a decoy instead of the script.'
          : refusal ? `The host refused with its own code: ${refusal}.` : 'The host answered without a script.'),
        { code: decoy === 'decoy' ? 'GET_DECOY' : 'GET_NO_SCRIPT', hostError: refusal },
      );
    } catch (error) {
      const blocked = error.code === 'GET_HTML' && isBlockerUrl(error.finalUrl);
      attempts.push({
        profile: profile.id,
        status: error.httpStatus ?? null,
        ok: false,
        reason: blocked ? 'blocked' : (error.code || 'error'),
        ...(error.cause ? { cause: error.cause } : {}),
      });
      lastError = error;
      if (TERMINAL_CODES.includes(error.code)) break;
    }
  }
  // Every shape reached the blocker page: the gate is not about the request
  // shape at all, so say that instead of reporting another HTML page.
  const blockedOnly = attempts.length > 0 && attempts.every((attempt) => attempt.reason === 'blocked');
  const decoyOnly = attempts.length > 0 && attempts.every((attempt) => attempt.reason === 'decoy');
  const failure = Object.assign(
    new Error(blockedOnly
      ? 'The host redirected every shape to its blocking page.'
      : decoyOnly
        ? 'Every shape was answered with a decoy comment instead of the script.'
        : lastError?.hostError
          ? `Every request shape was refused; the host's own code is ${lastError.hostError}.`
          : 'Every request shape was refused; the host did not return a script.'),
    {
      code: blockedOnly ? 'GET_BLOCKED' : decoyOnly ? 'GET_DECOY' : (lastError?.code || 'GET_REFUSED'),
      attempts,
      hostError: lastError?.hostError || null,
      cause: lastError?.cause || null,
      bootstrap: lastError?.bootstrap || null,
      banner: lastError?.banner || null,
      stages: lastError?.stages || [],
    },
  );
  throw failure;
}

module.exports = { BROWSER_TLS, DEFAULT_ROBLOX_ID, createSession, hostError, resolveStub, MAX_ATTEMPTS, SCRIPT_HOSTS, decoyReason, extractScript, fetchScriptHost, headerProfiles, isBlockerUrl, isScriptHost, normalizeRobloxId, sanitizeHeaders, stripComments };
