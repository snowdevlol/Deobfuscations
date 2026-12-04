'use strict';

// Publish only the delivered primary result. Each provider succeeds or fails
// independently; failed or unconfigured providers never produce a fake link.
const fs = require('node:fs');
const { pastefyConfig, publishIfConfigured } = require('./pastefy');
const { rawLinkConfig, languageFor, publishRawLinkIfConfigured } = require('./rawlinks');

function off(value) {
  return ['off', '0', 'false', 'no'].includes(String(value ?? '').trim().toLowerCase());
}

function linksPlan(env = process.env) {
  if (off(env.RESULT_LINKS) || off(env.RESULT_LINK_SOURCE)) return null;
  if (env.NODE_TEST_CONTEXT && !['on', '1', 'true', 'yes'].includes(String(env.RESULT_LINKS || '').trim().toLowerCase())) return null;
  const requested = String(env.RESULT_LINK_PROVIDER || 'both').trim().toLowerCase();
  if (off(requested)) return null;
  const raw = requested !== 'pastefy' ? rawLinkConfig(env) : null;
  const pastefy = requested !== 'raw' ? pastefyConfig(env) : null;
  return { raw, pastefy };
}

async function publishFile(provider, config, file, fetchImpl) {
  let text;
  try {
    const stat = await fs.promises.stat(file.path);
    if (stat.size > config.maxBytes) return { status: 'TOO_LARGE' };
    const bytes = await fs.promises.readFile(file.path);
    if (bytes.length > config.maxBytes) return { status: 'TOO_LARGE' };
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch { return { status: 'UNREADABLE' }; }
  if (provider === 'pastefy') {
    const published = await publishIfConfigured({ text, title: 'Deobfuscated result', config, fetchImpl });
    if (published.status !== 'published') return { status: published.status };
    return { status: 'published', url: published.url, bytes: published.bytes };
  }
  const published = await publishRawLinkIfConfigured({ text, language: languageFor(file.name), config, fetchImpl });
  if (published.status !== 'published') return { status: published.status };
  return { status: 'published', url: published.rawUrl, bytes: published.bytes, expiration: published.expiration };
}

async function attachResultLinks({ result, files = [], env = process.env, fetchImpl } = {}) {
  try {
    const plan = linksPlan(env);
    const file = Array.isArray(files) && files[0];
    if (!plan || !result || !file?.path) return { status: 'disabled', links: [], failures: [] };
    const providers = [['pastefy', plan.pastefy], ['raw', plan.raw]];
    const outcomes = await Promise.all(providers.map(async ([provider, config]) => {
      if (!config) return { provider, status: 'disabled' };
      return { provider, ...(await publishFile(provider, config, file, fetchImpl)) };
    }));
    const links = outcomes.filter(item => item.status === 'published');
    const failures = outcomes.filter(item => item.status !== 'published' && item.status !== 'disabled');
    result.pastes = links;
    return { buttons: outcomes, status: links.length ? 'published' : failures.length ? 'failed' : 'disabled', links, failures };
  } catch {
    return { status: 'failed', links: [], failures: [{ provider: 'raw', status: 'LINK_FAILED' }] };
  }
}

module.exports = { linksPlan, attachResultLinks };
