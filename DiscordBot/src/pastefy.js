'use strict';

// Publish a finished result to Pastefy so it can be read in a browser without
// downloading the file.
//
// Two rules shape this module:
//
//   * the token is never in the repository. It is read from `PASTEFY_TOKEN` and
//     only ever sent in an `Authorization` header — not in a URL, not in a log,
//     not in an error message.
//   * publishing is opt-in and always secondary. Every failure is returned as a
//     status, never thrown at the caller: a result that could not be published is
//     still a result, and the attachment is still there.
//
// The API shape is checked against both references pastefy publishes: its OpenAPI
// document (`docs/openapi.json`) and the official client (`@interaapps/pastefy`
// 1.0.1, whose constructor is `super(`${baseURL}/api/v2`)` and whose createPaste is
// `(await this.post('/paste', paste)).data.paste`). So: one `POST
// {endpoint}/api/v2/paste` with a JSON body, a bearer token, and `{paste: {id, …}}`
// back. The body carries the same fields the official client sends — no `type`,
// which defaults to `PASTE` — because a field the reference client omits is a field
// that has never been exercised against their server. The browser view is
// `{endpoint}/{id}`.
const MAX_PASTE_BYTES = 400 * 1024;
const DEFAULT_ENDPOINT = 'https://pastefy.app';
const DEFAULT_TIMEOUT_MS = 8000;

function positiveInteger(value, fallback, max) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

/** `null` when publishing is not configured; otherwise the settings to use. */
function pastefyConfig(env = process.env) {
  const token = String(env.PASTEFY_TOKEN || '').trim();
  if (!token) return null;
  const endpoint = String(env.PASTEFY_URL || DEFAULT_ENDPOINT).trim().replace(/\/+$/, '') || DEFAULT_ENDPOINT;
  const visibility = /^(PUBLIC|UNLISTED|PRIVATE)$/.test(String(env.PASTEFY_VISIBILITY || '').trim().toUpperCase())
    ? String(env.PASTEFY_VISIBILITY).trim().toUpperCase()
    : 'UNLISTED';
  return {
    token,
    endpoint,
    visibility,
    expireHours: positiveInteger(env.PASTEFY_EXPIRE_HOURS, 0, 24 * 365),
    tags: String(env.PASTEFY_TAGS || '').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 5),
    maxBytes: positiveInteger(env.PASTEFY_MAX_BYTES, MAX_PASTE_BYTES, 4 * 1024 * 1024),
    timeoutMs: positiveInteger(env.PASTEFY_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 30000),
  };
}

function textReason(text) {
  if (typeof text !== 'string' || text.trim() === '') return 'empty';
  if (text.includes('\u0000')) return 'binary';
  return null;
}

/**
 * Create one paste. Throws `PASTEFY_*` errors for the caller that wants them; the
 * bot uses `publishIfConfigured`, which does not throw.
 */
async function createPaste({ title, content, config, fetchImpl = globalThis.fetch } = {}) {
  if (!config || !config.token) throw Object.assign(new Error('Pastefy is not configured'), { code: 'PASTEFY_DISABLED' });
  if (typeof fetchImpl !== 'function') throw Object.assign(new Error('no fetch available'), { code: 'PASTEFY_UNAVAILABLE' });
  const reason = textReason(content);
  if (reason) throw Object.assign(new Error(`refusing to publish ${reason} content`), { code: 'PASTEFY_REFUSED' });
  const bytes = Buffer.byteLength(content, 'utf8');
  if (bytes > config.maxBytes) {
    throw Object.assign(new Error('content is larger than the paste limit'), { code: 'PASTEFY_TOO_LARGE' });
  }
  // A credential in the output would otherwise leave the server's boundary and
  // land on a public URL. Refuse; the attachment still carries the scrubbed file.
  if (require('./credential-scrub').hasCredential(content)) {
    throw Object.assign(new Error('content carries a credential shape'), { code: 'PASTEFY_CREDENTIAL' });
  }
  // Shapes are not enough for the bot's own secrets: an exact match means the host's
  // environment reached the output, and publishing it would be the leak itself.
  if (require('./sensitive-output').containsConfiguredSecret(content)) {
    throw Object.assign(new Error('content carries a configured secret'), { code: 'PASTEFY_CREDENTIAL' });
  }

  const body = { content, visibility: config.visibility };
  if (title) body.title = String(title).slice(0, 120);
  if (Array.isArray(config.tags) && config.tags.length > 0) body.tags = config.tags;
  if (config.expireHours > 0) body.expireAt = new Date(Date.now() + config.expireHours * 3600_000).toISOString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  let response;
  try {
    response = await fetchImpl(`${config.endpoint}/api/v2/paste`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.token}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (cause) {
    const aborted = cause && (cause.name === 'AbortError' || cause.code === 'ABORT_ERR');
    throw Object.assign(new Error(aborted ? 'Pastefy did not answer in time' : 'Pastefy could not be reached'), {
      code: aborted ? 'PASTEFY_TIMEOUT' : 'PASTEFY_UNREACHABLE', cause,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    // The body may echo request details, so only the status is kept.
    throw Object.assign(new Error(`Pastefy answered ${response.status}`), {
      code: 'PASTEFY_REJECTED', status: response.status,
    });
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const id = payload && payload.paste && typeof payload.paste.id === 'string' ? payload.paste.id.trim() : '';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw Object.assign(new Error('Pastefy answered without a usable paste id'), { code: 'PASTEFY_MALFORMED' });
  const rawUrl = payload.paste && typeof payload.paste.raw_url === 'string' ? payload.paste.raw_url : null;
  return { id, url: `${config.endpoint}/${id}`, rawUrl, bytes, visibility: config.visibility };
}

/**
 * The bot's entry point: never throws, returns `{status, url?, bytes?}`.
 * `status` is `disabled`, `published`, or the failure code.
 */
async function publishIfConfigured({ text, title, config = pastefyConfig(), fetchImpl } = {}) {
  if (!config) return { status: 'disabled' };
  try {
    const paste = await createPaste({ title, content: text, config, fetchImpl });
    return { status: 'published', ...paste };
  } catch (error) {
    return { status: error.code || 'PASTEFY_FAILED', message: String(error.message || '').slice(0, 120) };
  }
}

/**
 * Wire a finished job to one paste: the primary output only, text only, and only
 * when the note can say where it went. Returns the status for the caller to log.
 */
async function attachResultPaste({ result, filePath, title, env = process.env, fetchImpl } = {}) {
  const config = pastefyConfig(env);
  if (!config || !filePath) return { status: 'disabled' };
  let text;
  try {
    const stat = await require('node:fs').promises.stat(filePath);
    if (stat.size > config.maxBytes) return { status: 'PASTEFY_TOO_LARGE' };
    text = await require('node:fs').promises.readFile(filePath, 'utf8');
  } catch {
    return { status: 'PASTEFY_UNREADABLE' };
  }
  const published = await publishIfConfigured({ text, title, config, fetchImpl });
  if (published.status !== 'published') return published;
  result.paste = { url: published.url, id: published.id, bytes: published.bytes, visibility: published.visibility };
  return published;
}

module.exports = {
  MAX_PASTE_BYTES, DEFAULT_ENDPOINT, pastefyConfig, createPaste, publishIfConfigured, attachResultPaste,
};
