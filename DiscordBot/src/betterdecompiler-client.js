'use strict';

const luaparse = require('luaparse');

function getCleanEndpoint(baseUrl) {
  const endpoint = new URL('/v1/clean', baseUrl);
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
    throw new Error('BETTERDECOMPILER_URL must be an HTTP(S) URL without embedded credentials.');
  }
  return endpoint;
}

async function renameWithBetterDecompiler(source, options = {}) {
  const configuredUrl = options.betterDecompilerUrl ?? process.env.BETTERDECOMPILER_URL;
  if (!configuredUrl) return { source, used: false };

  try {
    const endpoint = getCleanEndpoint(configuredUrl);
    const fetchImpl = options.fetch || globalThis.fetch;
    if (typeof fetchImpl !== 'function') throw new Error('Node.js fetch is unavailable.');

    const headers = { accept: 'application/json', 'content-type': 'application/json' };
    const token = options.betterDecompilerToken ?? process.env.BETTERDECOMPILER_TOKEN;
    if (token) headers.authorization = `Bearer ${token}`;

    const timeoutMs = Math.max(1, Math.floor(options.timeoutMs || 15000));
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ source, mode: 'rename', comments: 'none', header: false, no_cache: true }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`BetterDecompiler returned HTTP ${response.status}.`);

    const declaredLength = Number(response.headers?.get?.('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > (options.maxOutputBytes || 8 * 1024 * 1024)) {
      throw new Error('BetterDecompiler response exceeds the configured output limit.');
    }
    const responseText = await response.text();
    if (Buffer.byteLength(responseText) > (options.maxOutputBytes || 8 * 1024 * 1024)) {
      throw new Error('BetterDecompiler response exceeds the configured output limit.');
    }

    const payload = JSON.parse(responseText);
    if (typeof payload.source !== 'string' || !payload.source.trim()) {
      throw new Error('BetterDecompiler response does not contain cleaned source.');
    }
    luaparse.parse(payload.source, { luaVersion: '5.1' });
    return { source: payload.source, used: true, renamed: payload.renamed ?? null };
  } catch (error) {
    const message = String(error?.message || error).replace(/[\r\n]+/g, ' ').slice(0, 240);
    const warning = `[MoonSec] BetterDecompiler unavailable; keeping local AST result. ${message}`;
    if (typeof options.onBetterDecompilerWarning === 'function') options.onBetterDecompilerWarning(warning);
    else console.warn(warning);
    return { source, used: false, warning };
  }
}

module.exports = { renameWithBetterDecompiler };
