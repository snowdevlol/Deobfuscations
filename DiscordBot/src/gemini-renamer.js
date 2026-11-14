'use strict';

const luaparse = require('luaparse');
const { renameRegistersSemantically } = require('./semantic-renamer');

const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_PROMPT_SOURCE_BYTES = 4 * 1024 * 1024;

function getGeminiConfig(options = {}) {
  return {
    apiKey: options.geminiApiKey ?? process.env.GEMINI_API_KEY ?? '',
    model: options.geminiModel ?? process.env.GEMINI_MODEL ?? DEFAULT_MODEL,
    endpoint: options.geminiEndpoint ?? process.env.GEMINI_ENDPOINT
      ?? 'https://generativelanguage.googleapis.com/v1beta/models',
  };
}

function validateLua(source) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('Gemini returned empty Lua source.');
  luaparse.parse(source, { luaVersion: '5.1' });
  return source;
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

async function renameWithGemini(source, options = {}) {
  const localSource = renameRegistersSemantically(source);
  const config = getGeminiConfig(options);
  if (!config.apiKey) return { source: localSource, used: false, provider: 'local' };
  if (Buffer.byteLength(source, 'utf8') > MAX_PROMPT_SOURCE_BYTES) {
    return { source: localSource, used: false, provider: 'local', warning: 'Gemini input exceeded the configured prompt limit.' };
  }
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') return { source: localSource, used: false, provider: 'local' };
  const endpoint = `${String(config.endpoint).replace(/\/$/, '')}/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
  const timeoutMs = Math.max(1000, Math.floor(options.timeoutMs || 30000));
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(source) }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'text/plain' },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`Gemini returned HTTP ${response.status}.`);
    const payload = await response.json();
    const candidate = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
    const generated = validateLua(stripMarkdownFence(candidate));
    return { source: generated, used: true, provider: 'gemini' };
  } catch (error) {
    const warning = `Gemini rename unavailable; local conservative rename kept. ${String(error?.message || error).slice(0, 240)}`;
    if (typeof options.onWarning === 'function') options.onWarning(warning);
    return { source: localSource, used: false, provider: 'local', warning };
  }
}

module.exports = { buildPrompt, getGeminiConfig, renameWithGemini, validateLua };
