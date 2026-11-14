'use strict';

const luaparse = require('luaparse');
const { renameRegistersSemantically } = require('./semantic-renamer');
const { validateLuau } = require('./lua-formatter');

const DEFAULT_MODEL = 'gemini-3.8-flash';
const LEGACY_MODEL = 'gemini-2.5-flash';
const MAX_PROMPT_SOURCE_BYTES = 4 * 1024 * 1024;
const GOOGLE_GEMINI_HOST = 'generativelanguage.googleapis.com';
const SECRET_ASSIGNMENT = /(?:^|\b)[A-Za-z0-9_]*(?:api[_-]?key|access[_-]?token|auth[_-]?token|token|secret|password|credential|authorization)[A-Za-z0-9_]*\s*[:=]\s*(['"])([^'"\r\n]{12,})\1/im;
const KNOWN_SECRET_FORMAT = /(?:AIza[0-9A-Za-z_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.)/;

function getGeminiConfig(options = {}) {
  return {
    apiKey: options.geminiApiKey ?? process.env.GEMINI_API_KEY ?? '',
    model: options.geminiModel ?? process.env.GEMINI_MODEL ?? DEFAULT_MODEL,
    endpoint: options.geminiEndpoint ?? process.env.GEMINI_ENDPOINT
      ?? `https://${GOOGLE_GEMINI_HOST}/v1beta/models`,
  };
}

function buildGeminiUrl(endpointValue, modelValue) {
  const endpoint = new URL(String(endpointValue));
  if (endpoint.protocol !== 'https:' || endpoint.hostname !== GOOGLE_GEMINI_HOST
    || endpoint.username || endpoint.password || endpoint.search || endpoint.hash
    || !/\/models\/?$/.test(endpoint.pathname)) {
    throw new Error(`GEMINI_ENDPOINT must be an HTTPS Google Gemini models endpoint on ${GOOGLE_GEMINI_HOST}.`);
  }
  const model = String(modelValue || '').trim().replace(/^models\//, '');
  if (!/^[A-Za-z0-9._-]+$/.test(model)) throw new Error('GEMINI_MODEL must be a single model name.');
  endpoint.pathname = `${endpoint.pathname.replace(/\/+$/, '')}/${encodeURIComponent(model)}:generateContent`;
  return endpoint;
}

async function validateLua(source, options = {}) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Gemini returned empty Lua source.');
  await validateLuau(source, options);
  return source;
}

function validateRenameOnly(originalSource, candidateSource) {
  const parse = (source) => luaparse.parse(source, { luaVersion: '5.1', scope: true, comments: true });
  const original = parse(originalSource);
  const candidate = parse(candidateSource);
  const oldToNew = new Map();
  const newToOld = new Map();

  function normalize(value) {
    if (Array.isArray(value)) return value.map(normalize);
    if (!value || typeof value !== 'object') return value;
    const normalized = {};
    for (const key of Object.keys(value).sort()) {
      if (key === 'loc' || key === 'range') continue;
      let child = value[key];
      if (value.type === 'Identifier' && value.isLocal === true && key === 'name') child = '<local>';
      normalized[key] = normalize(child);
    }
    return normalized;
  }

  const originalLocals = [];
  const candidateLocals = [];
  function collectLocals(node, output) {
    if (Array.isArray(node)) return node.forEach((child) => collectLocals(child, output));
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Identifier' && node.isLocal === true) output.push(node);
    for (const [key, value] of Object.entries(node)) {
      if (key !== 'loc' && key !== 'range') collectLocals(value, output);
    }
  }
  collectLocals(original, originalLocals);
  collectLocals(candidate, candidateLocals);
  if (originalLocals.length !== candidateLocals.length) throw new Error('Gemini changed the number of local identifier references.');
  for (let index = 0; index < originalLocals.length; index++) {
    const previous = originalLocals[index].name;
    const replacement = candidateLocals[index].name;
    if (oldToNew.has(previous) && oldToNew.get(previous) !== replacement) {
      throw new Error('Gemini renamed references to the same local inconsistently.');
    }
    if (newToOld.has(replacement) && newToOld.get(replacement) !== previous) {
      throw new Error('Gemini introduced a local-name collision.');
    }
    oldToNew.set(previous, replacement);
    newToOld.set(replacement, previous);
  }

  if (JSON.stringify(normalize(original)) !== JSON.stringify(normalize(candidate))) {
    throw new Error('Gemini changed program structure, non-local identifiers, literals, or comments; only local renames are accepted.');
  }
  return true;
}

function stripMarkdownFence(source) {
  const trimmed = String(source || '').trim();
  const fenced = trimmed.match(/^```(?:lua|luau)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function buildPrompt(source) {
  return [
    'You are a conservative Lua/Luau semantic renaming engine.',
    'Rename only local variables, local function bindings, and parameters when confidence is high.',
    'Preserve program behavior, lexical scopes, shadowing, closures, globals, Roblox API names, methods, properties, table keys, strings, comments, control-flow order, and side effects.',
    'Do not simplify, delete, reorder, or invent code. Do not rename identifiers when evidence is weak.',
    'Return only the complete Lua/Luau source, with no Markdown fences and no explanation.',
    '',
    'SOURCE:',
    source,
  ].join('\n');
}

function safeErrorDetail(error, apiKey) {
  let detail = String(error?.message || error || 'unknown error');
  if (apiKey) detail = detail.split(apiKey).join('[redacted]');
  return detail.replace(/[\r\n]+/g, ' ').slice(0, 240);
}

async function responseError(response, apiKey) {
  let detail = '';
  try {
    const payload = await response.json();
    detail = payload?.error?.message || payload?.error?.status || '';
  } catch {}
  if (detail && apiKey) detail = String(detail).split(apiKey).join('[redacted]');
  const suffix = detail ? `: ${String(detail).replace(/[\r\n]+/g, ' ').slice(0, 180)}` : '';
  const error = new Error(`Gemini returned HTTP ${response.status}${suffix}.`);
  error.status = response.status;
  error.detail = String(detail || '');
  return error;
}

async function renameWithGemini(source, options = {}) {
  const localSource = renameRegistersSemantically(source);
  const config = getGeminiConfig(options);
  try { luaparse.parse(source, { luaVersion: '5.1', scope: true }); }
  catch {
    return { source: localSource, used: false, provider: 'local', reason: 'luau-local-only' };
  }
  if (!config.apiKey) return { source: localSource, used: false, provider: 'local', reason: 'missing-api-key' };
  if (SECRET_ASSIGNMENT.test(source) || KNOWN_SECRET_FORMAT.test(source)) {
    return { source: localSource, used: false, provider: 'local', reason: 'secret-like-source', warning: 'Gemini skipped because the source appears to contain a credential.' };
  }
  if (Buffer.byteLength(source, 'utf8') > MAX_PROMPT_SOURCE_BYTES) {
    return { source: localSource, used: false, provider: 'local', reason: 'input-too-large', warning: 'Gemini input exceeded the configured prompt limit.' };
  }
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') return { source: localSource, used: false, provider: 'local', reason: 'fetch-unavailable' };
  const timeoutMs = Math.max(1000, Math.floor(options.timeoutMs || 30000));
  try {
    const body = JSON.stringify({
      contents: [{ parts: [{ text: buildPrompt(source) }] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'text/plain' },
    });
    const requestModel = async (model) => fetchImpl(buildGeminiUrl(config.endpoint, model), {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'x-goog-api-key': config.apiKey,
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    let model = config.model;
    let response = await requestModel(model);
    if (!response.ok) {
      const error = await responseError(response, config.apiKey);
      const requestedModel = String(model || '').trim().replace(/^models\//, '');
      const restrictedLegacyModel = response.status === 404
        && requestedModel === LEGACY_MODEL
        && /no longer available|not available to new users|update your code to use models\/gemini-3\.8-flash/i.test(error.detail);
      if (!restrictedLegacyModel) throw error;
      model = DEFAULT_MODEL;
      response = await requestModel(model);
    }
    if (!response.ok) throw await responseError(response, config.apiKey);
    const payload = await response.json();
    if (payload?.promptFeedback?.blockReason) throw new Error('Gemini blocked the prompt.');
    const candidates = payload?.candidates;
    if (!Array.isArray(candidates) || !candidates.length) throw new Error('Gemini response contained no candidate.');
    const candidate = candidates[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
    const generated = await validateLua(stripMarkdownFence(candidate), options);
    validateRenameOnly(source, generated);
    return { source: generated, used: true, provider: 'gemini', model };
  } catch (error) {
    const warning = `Gemini rename unavailable; local conservative rename kept. ${safeErrorDetail(error, config.apiKey)}`;
    if (typeof options.onWarning === 'function') options.onWarning(warning);
    return { source: localSource, used: false, provider: 'local', warning, reason: error?.code || 'request-failed' };
  }
}

module.exports = { buildGeminiUrl, buildPrompt, getGeminiConfig, renameWithGemini, validateLua, validateRenameOnly };
