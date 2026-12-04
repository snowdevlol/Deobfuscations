'use strict';

/**
 * Result links through the partner raw-link service.
 *
 * The deployment is partnered with an anonymous paste host, so a finished result can
 * be read in a browser without downloading the attachment. The API is one POST:
 *
 *   POST {base}/api  {"content","title","language","expiration"}
 *     -> {"success":true,"id","url","expires_at","expiration_type"}
 *   GET  {base}/raw/{id}   plain text, for curl and for scripts
 *
 * Four rules shape this module, and each of them is enforced here rather than left to
 * a caller:
 *
 *   1. nothing leaves that still carries a credential or a configured secret. A public
 *      URL is the worst place for one, so the check is repeated after scrubbing;
 *   2. the answer is only trusted for its id. The URL echoed into Discord is built from
 *      the configured origin, never from the server's own `url` field, so a hostile or
 *      compromised endpoint cannot put an arbitrary link in this bot's reply;
 *   3. publishing is secondary: every failure is a status code, never an exception that
 *      could take the attachment or the note down with it;
 *   4. it does not run during `node --test` unless asked for explicitly. A test suite
 *      that quietly publishes its fixtures to a public paste service is a leak, not a
 *      test.
 */

const MAX_CONTENT_BYTES = 300 * 1024;
const DEFAULT_ENDPOINT = 'https://huseyinboyraz.com.tr/paste';
const DEFAULT_EXPIRATION = '1d';
const DEFAULT_TIMEOUT_MS = 6000;

// The values the service documents. Anything else would be a silent default, so an
// unknown value falls back to the documented default instead of being sent.
const EXPIRATIONS = new Set(['10m', '30m', '1h', '6h', '12h', '1d', '7d', '1M', '1y', 'never']);

// Prism names, so the paste renders as code. The service accepts a `text` fallback.
const LANGUAGE_BY_EXTENSION = new Map([
  ['.lua', 'lua'], ['.luau', 'lua'], ['.md', 'markdown'], ['.txt', 'text'], ['.json', 'json'],
]);

function positiveInteger(value, fallback, max) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

function off(value) {
  return ['off', '0', 'false', 'no'].includes(String(value ?? '').trim().toLowerCase());
}

/**
 * The origin to post to. Only `http:`/`https:`, no credentials in the URL, no query:
 * an operator typo must not turn into a `file:` read or a request to a host the reply
 * would then link to.
 */
function readEndpoint(value) {
  const text = String(value || '').trim();
  if (!text) return DEFAULT_ENDPOINT;
  let parsed;
  try { parsed = new URL(text); } catch { return DEFAULT_ENDPOINT; }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return DEFAULT_ENDPOINT;
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return DEFAULT_ENDPOINT;
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '') || DEFAULT_ENDPOINT;
}

/** Language for a filename; the service highlights by it and ignores an unknown one. */
function languageFor(name) {
  const extension = String(name || '').toLowerCase().match(/\.[a-z0-9]+$/);
  return (extension && LANGUAGE_BY_EXTENSION.get(extension[0])) || 'text';
}

/**
 * `null` when result links are off; otherwise the settings to use.
 *
 * Off by default inside the test runner: `node --test` sets `NODE_TEST_CONTEXT`, and a
 * suite that publishes its own fixtures would be leaking them.
 */
function rawLinkConfig(env = process.env) {
  if (off(env.RESULT_LINKS)) return null;
  const underTest = Boolean(env.NODE_TEST_CONTEXT) && !['on', '1', 'true', 'yes'].includes(String(env.RESULT_LINKS || '').trim().toLowerCase());
  if (underTest) return null;
  const expiration = String(env.RESULT_LINK_EXPIRES || '').trim();
  return {
    endpoint: readEndpoint(env.RESULT_LINK_URL),
    expiration: EXPIRATIONS.has(expiration) ? expiration : DEFAULT_EXPIRATION,
    maxBytes: positiveInteger(env.RESULT_LINK_MAX_BYTES, MAX_CONTENT_BYTES, 4 * 1024 * 1024),
    timeoutMs: positiveInteger(env.RESULT_LINK_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 30000),
  };
}

function textReason(text) {
  if (typeof text !== 'string' || text.trim() === '') return 'empty';
  if (text.includes('\u0000')) return 'binary';
  return null;
}

/**
 * Create one link. Throws `RAW_LINK_*` errors for a caller that wants them; the bot
 * uses `publishRawLinkIfConfigured`, which does not throw.
 */
async function createRawLink({ title, content, language = 'text', config, fetchImpl = globalThis.fetch } = {}) {
  if (!config) throw Object.assign(new Error('result links are off'), { code: 'RAW_LINK_DISABLED' });
  if (typeof fetchImpl !== 'function') throw Object.assign(new Error('no fetch available'), { code: 'RAW_LINK_UNAVAILABLE' });
  const reason = textReason(content);
  if (reason) throw Object.assign(new Error(`refusing to publish ${reason} content`), { code: 'RAW_LINK_REFUSED' });
  const bytes = Buffer.byteLength(content, 'utf8');
  if (bytes > config.maxBytes) throw Object.assign(new Error('content is larger than the link limit'), { code: 'RAW_LINK_TOO_LARGE' });
  // A credential in the output would leave the host and land on a public URL. Refuse;
  // the attachment still carries the scrubbed file.
  if (require('./credential-scrub').hasCredential(content)) {
    throw Object.assign(new Error('content carries a credential shape'), { code: 'RAW_LINK_CREDENTIAL' });
  }
  if (require('./sensitive-output').containsConfiguredSecret(content)) {
    throw Object.assign(new Error('content carries a configured secret'), { code: 'RAW_LINK_CREDENTIAL' });
  }

  const body = {
    content,
    title: 'Deobfuscated result',
    language: String(language || 'text').trim().toLowerCase().slice(0, 20) || 'text',
    expiration: config.expiration,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  let response;
  try {
    response = await fetchImpl(`${config.endpoint}/api`, {
      method: 'POST',
      redirect: 'error',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (cause) {
    clearTimeout(timer);
    const aborted = cause && (cause.name === 'AbortError' || cause.code === 'ABORT_ERR');
    throw Object.assign(new Error(aborted ? 'the link service did not answer in time' : 'the link service could not be reached'), {
      code: aborted ? 'RAW_LINK_TIMEOUT' : 'RAW_LINK_UNREACHABLE', cause,
    });
  }

  if (!response.ok) {
    clearTimeout(timer);
    // The body may echo request details, so only the status is kept.
    throw Object.assign(new Error(`the link service answered ${response.status}`), {
      code: 'RAW_LINK_REJECTED', status: response.status,
    });
  }
  let payload = null;
  try { payload = await response.json(); } catch { payload = null; } finally { clearTimeout(timer); }
  const id = payload && payload.success === true && typeof payload.id === 'string' ? payload.id.trim() : '';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    throw Object.assign(new Error('the link service answered without a usable id'), { code: 'RAW_LINK_MALFORMED' });
  }
  // Built from the configured origin, not from `payload.url`: the reply only ever
  // carries a link this deployment chose to trust.
  return {
    id,
    url: `${config.endpoint}/${id}`,
    rawUrl: `${config.endpoint}/raw/${id}`,
    expiration: typeof payload.expiration_type === 'string' && EXPIRATIONS.has(payload.expiration_type)
      ? payload.expiration_type
      : config.expiration,
    expiresAt: Number.isFinite(payload.expires_at) ? payload.expires_at : null,
    bytes,
  };
}

/**
 * The bot's entry point: never throws, returns `{status, url?, rawUrl?, bytes?}`.
 * `status` is `disabled`, `published`, or the failure code.
 */
async function publishRawLinkIfConfigured({ text, title, language, config, fetchImpl } = {}) {
  if (!config) return { status: 'disabled' };
  try {
    const link = await createRawLink({ title, content: text, language, config, fetchImpl });
    return { status: 'published', ...link };
  } catch (error) {
    return { status: error.code || 'RAW_LINK_FAILED', message: String(error.message || '').slice(0, 120) };
  }
}

module.exports = {
  MAX_CONTENT_BYTES, DEFAULT_ENDPOINT, DEFAULT_EXPIRATION, EXPIRATIONS,
  rawLinkConfig, languageFor, createRawLink, publishRawLinkIfConfigured,
};
