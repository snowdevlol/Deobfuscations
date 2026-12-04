'use strict';

/**
 * Result links for a finished job: one entry point over two back ends.
 *
 *   - the partner raw-link service (`rawlinks.js`) by default: anonymous and expiring.
 *   - Pastefy, when explicitly selected and `PASTEFY_TOKEN` is set.
 *
 * A job publishes at most two things — the primary output and the report that explains
 * it — because a reply with five links is a reply nobody reads. `RESULT_LINKS=off`
 * disables the whole feature; `RESULT_LINK_SOURCE=off` publishes only the report (the
 * analysis, not the recovered code); `RESULT_LINK_PROVIDER=pastefy|raw` pins one back
 * end instead of picking the first that is configured.
 *
 * Nothing here throws. A link that could not be made leaves the attachment, the note
 * and the status of the result exactly as they were, and the reason is a status code
 * the caller may log.
 */

const fs = require('node:fs');
const path = require('node:path');

const { pastefyConfig, publishIfConfigured } = require('./pastefy');
const { rawLinkConfig, languageFor, publishRawLinkIfConfigured } = require('./rawlinks');

const MAX_LINKS = 2;

function off(value) {
  return ['off', '0', 'false', 'no'].includes(String(value ?? '').trim().toLowerCase());
}

/** `null` when result links are off; otherwise which back end to use and for what. */
function linksPlan(env = process.env) {
  if (off(env.RESULT_LINKS)) return null;
  if (env.NODE_TEST_CONTEXT && !['on', '1', 'true', 'yes'].includes(String(env.RESULT_LINKS || '').trim().toLowerCase())) return null;
  const requested = String(env.RESULT_LINK_PROVIDER || '').trim().toLowerCase();
  if (off(requested)) return null;
  const source = !off(env.RESULT_LINK_SOURCE);
  if (requested !== 'pastefy') {
    const raw = rawLinkConfig(env);
    if (raw) return { provider: 'raw', raw, source };
    if (requested === 'raw') return null;
  }
  const pastefy = pastefyConfig(env);
  if (pastefy) return { provider: 'pastefy', pastefy, source };
  return null;
}

async function publishFile(plan, file, { fetchImpl } = {}) {
  let text;
  try {
    const stat = await fs.promises.stat(file.path);
    const limit = plan.provider === 'raw' ? plan.raw.maxBytes : plan.pastefy.maxBytes;
    if (stat.size > limit) return { status: 'TOO_LARGE' };
    const bytes = await fs.promises.readFile(file.path);
    if (bytes.length > limit) return { status: 'TOO_LARGE' };
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return { status: 'UNREADABLE' };
  }
  const name = file.name || path.basename(file.path);
  const label = file.kind === 'report' ? 'Analysis report' : 'Deobfuscated result';
  if (plan.provider === 'pastefy') {
    const published = await publishIfConfigured({ text, title: label, config: plan.pastefy, fetchImpl });
    if (published.status !== 'published') return { status: published.status };
    return { status: 'published', url: published.url, rawUrl: published.rawUrl || null, bytes: published.bytes, expiration: null };
  }
  const published = await publishRawLinkIfConfigured({
    text, title: label, language: languageFor(name), config: plan.raw, fetchImpl,
  });
  if (published.status !== 'published') return { status: published.status };
  return { status: 'published', url: published.url, rawUrl: published.rawUrl, bytes: published.bytes, expiration: published.expiration };
}

/**
 * Publish the result and, when it exists, its report.
 *
 * @param {{result:object, files:Array<{path:string,name?:string}>, env?:object, fetchImpl?:Function}} options
 * @returns {Promise<{status:string, provider?:string, links?:Array<object>}>}
 */
async function attachResultLinksUnsafe({ result, files = [], env = process.env, fetchImpl } = {}) {
  const plan = linksPlan(env);
  if (!plan || !result) return { status: 'disabled' };
  const usable = (Array.isArray(files) ? files : []).filter((file) => file && file.path);
  if (!usable.length) return { status: 'disabled' };

  const ordered = [];
  if (plan.source) ordered.push({ ...usable[0], kind: 'source' });
  // The report is the first Markdown/text extra file: for `.gof14` that is the
  // `.goofy-v14.report.md` beside the recovered source.
  const report = usable.slice(1).find((file) => /\.(?:md|txt)$/i.test(String(file.name || file.path)));
  if (report) ordered.push({ ...report, kind: 'report' });
  if (!ordered.length) return { status: 'disabled' };

  const links = [];
  const failures = [];
  for (const file of ordered.slice(0, MAX_LINKS)) {
    const published = await publishFile(plan, file, { fetchImpl });
    if (published.status === 'published') {
      links.push({ provider: plan.provider, kind: file.kind, name: file.name || path.basename(file.path), ...published });
    } else {
      failures.push({ kind: file.kind, status: published.status });
    }
  }
  if (!links.length) return { status: failures[0]?.status || 'disabled', failures };
  result.pastes = links.map((link) => ({
    provider: link.provider, kind: link.kind, name: link.name,
    url: link.url, rawUrl: link.rawUrl, bytes: link.bytes, expiration: link.expiration,
  }));
  // One shape for the common case; the caller may read `pastes` for the rest.
  result.paste = result.pastes[0];
  return { status: 'published', provider: plan.provider, links: result.pastes, failures };
}

async function attachResultLinks(options = {}) {
  try { return await attachResultLinksUnsafe(options); } catch { return { status: 'LINK_FAILED' }; }
}

module.exports = { MAX_LINKS, linksPlan, attachResultLinks };
