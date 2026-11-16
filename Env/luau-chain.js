'use strict';

/**
 * Multi-layer unwrapper on a REAL Luau VM.
 *
 * Why this exists: Clyde Maximum (and similar) never run their real payload at
 * the top level. Each layer decodes the next one into a source string and hands
 * it to loadstring(). The Luau layers:
 *
 *   - use Luau syntax (`16_683` digit separators, `0b1010`) that Lua 5.4
 *     rejects with "malformed number near '16_'", and
 *   - ask for `.GetService(...)` on `game`.
 *
 * So this module runs them on luau-web (a real Luau WASM VM), where the layer
 * compiles, and provides the loader itself from JS because this Luau build does
 * not expose `load`/`loadstring` to Lua code.
 *
 * It unwraps as many layers as remain purely data-driven. When a layer needs a
 * real game handle to continue, it stops and reports the layer it reached —
 * that source is still readable and runs, it just cannot self-decode without
 * Roblox.
 */

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_MAX_LAYERS = 12;
const MIN_LAYER_BYTES = 512;

function loadLuauState() {
  // luau-web is ESM-only, so it is pulled in lazily from CJS callers. It is
  // installed under DiscordBot/node_modules, and Env/ sits outside that tree, so
  // resolve the package path explicitly instead of relying on node's lookup.
  const candidates = ['luau-web'];
  try {
    const botModules = path.resolve(__dirname, '..', 'DiscordBot', 'node_modules', 'luau-web', 'src', 'index.js');
    if (fs.existsSync(botModules)) candidates.push(`file://${botModules}`);
  } catch {
    // fall through to the bare specifier
  }

  const attempt = (index) => {
    if (index >= candidates.length) {
      return Promise.reject(Object.assign(new Error('Luau runtime is not installed (luau-web).'), {
        code: 'DUMPER_UNAVAILABLE',
      }));
    }
    return import(candidates[index])
      .then((mod) => mod.LuauState)
      .catch(() => attempt(index + 1));
  };

  return attempt(0);
}

/**
 * A deliberately thin fake Roblox surface. It exists so a layer that merely
 * *touches* `game:GetService("Players")` while decoding keeps going; anything
 * that needs a real value (a key, an id, a checksum) returns a proxy instead and
 * the layer will fail — which is the honest outcome.
 */
function makeRobloxGlobals(ops) {
  // Identity must be stable: Lua code compares functions and tables, and a fresh
  // proxy on every access would make `game.GetService == game.GetService` false.
  const cache = new Map();
  const proxy = (label) => {
    if (cache.has(label)) return cache.get(label);
    const created = new Proxy(function () {}, {
      get(_, key) {
        if (typeof key !== 'string') return undefined;
        if (key === 'Name') return label.split('.').pop();
        if (key === 'ClassName') return 'Instance';
        if (key === 'then') return undefined; // never look like a thenable
        if (key === 'Parent') return proxy(label + '.Parent');
        return proxy(`${label}.${key}`);
      },
      set(_, key, value) {
        ops.push(`${label}.${key} = ${safeString(value)}`);
        return true;
      },
      apply() {
        return proxy(`${label}()`);
      },
    });
    cache.set(label, created);
    return created;
  };

  const game = proxy('game');
  return {
    game,
    workspace: proxy('workspace'),
    script: proxy('script'),
    shared: {},
    Enum: proxy('Enum'),
    Instance: { new: (cls) => proxy(`Instance.new("${safeString(cls)}")`) },
    Color3: { fromRGB: (r, g, b) => `Color3.fromRGB(${r},${g},${b})`, new: () => 'Color3' },
    Vector3: { new: (x, y, z) => `Vector3.new(${x},${y},${z})` },
    Vector2: { new: (x, y) => `Vector2.new(${x},${y})` },
    UDim2: { new: () => 'UDim2' },
    UDim: { new: () => 'UDim' },
    CFrame: { new: () => 'CFrame' },
    TweenInfo: { new: () => 'TweenInfo' },
    Ray: { new: () => 'Ray' },
    NumberRange: { new: () => 'NumberRange' },
    BrickColor: { new: () => 'BrickColor' },
    task: {
      wait: () => {},
      spawn: (fn, ...args) => { try { fn && fn(...args); } catch { /* layer-local */ } },
      defer: (fn, ...args) => { try { fn && fn(...args); } catch { /* layer-local */ } },
      delay: (_s, fn, ...args) => { try { fn && fn(...args); } catch { /* layer-local */ } },
    },
    wait: () => {},
    tick: () => 0,
    time: () => 0,
    elapsedTime: () => 0,
  };
}

const PRELUDE = `
  if not unpack then unpack = table.unpack end
  if not typeof then typeof = type end
  if not newproxy then newproxy = function() return setmetatable({}, {}) end end
  __chainCaptured = {}
`;

const HOOK = `
  local host, cap = __hostLoad, __chainCaptured
  load = function(src, name)
    if type(src) == "string" then cap[#cap + 1] = src end
    return host(src, name)
  end
  loadstring = load
`;

/**
 * Decides whether a blob is a finished program or just another decoder.
 *
 * A finished script is written in human terms: it calls Roblox APIs, names its
 * own variables, and spans many lines. A decoder is a handful of enormous lines
 * holding thousands of `\123` escapes. Shipping the latter as "the result" is
 * what made this whole chain feel broken, so every layer is graded.
 */
function assessReadability(text) {
  const source = String(text || '');
  const bytes = Buffer.byteLength(source);
  const lines = source ? source.split('\n').length : 0;
  const escapes = (source.match(/\\\d{2,3}/g) || []).length;
  const api = (source.match(/\bGetService\s*\(/g) || []).length + (source.match(/\bInstance\.new\s*\(/g) || []).length;
  const decodeHelpers = (source.match(/\bstring\.char\b|\bstring\.byte\b|\bloadstring\b|\bgetfenv\b/g) || []).length;
  const avgLine = lines ? bytes / lines : bytes;

  // A decoder concentrates thousands of escapes into very few, very long lines.
  const escapeDensity = bytes ? escapes / bytes : 0;
  const encoded = escapes > 200 && (avgLine > 4000 || escapeDensity > 0.02);
  const readable = !encoded && api > 0 && lines >= 20;

  const hints = [];
  if (encoded) hints.push(`${escapes} escaped bytes in ${lines} line(s)`);
  if (!api) hints.push('no Roblox API calls');
  if (decodeHelpers) hints.push(`${decodeHelpers} decode helper(s)`);

  return { readable, encoded, bytes, lines, esc: escapes, api, decodeHelpers, avgLine: Math.round(avgLine), hints };
}

/**
 * Picks the layer that is most likely the real program.
 *
 * Unwrapping is inside-out: layer 1 decodes layer 2, which decodes layer 3…
 * so a single run yields every layer at once. The readable program is the
 * largest layer that actually uses the Roblox API — decoders above it also
 * mention GetService, but only the program is written in terms of it.
 * Below it come tiny fragments ("return table", "return setmetatable").
 */
function pickSourceLayer(chunks, current) {
  const candidates = chunks
    .map((chunk) => String(chunk).trim())
    .filter((chunk) => chunk && chunk !== String(current).trim() && chunk.length >= MIN_LAYER_BYTES);
  if (!candidates.length) return null;

  const usesRoblox = candidates.filter((chunk) => /\bGetService\s*\(|\bInstance\.new\s*\(/.test(chunk));
  const pool = usesRoblox.length ? usesRoblox : candidates;
  // A genuinely readable layer wins outright over a larger encoded one.
  const readable = pool.filter((chunk) => assessReadability(chunk).readable);
  if (readable.length) return readable.sort((a, b) => b.length - a.length)[0];
  return pool.sort((a, b) => sourceLikeness(b) - sourceLikeness(a) || b.length - a.length)[0];
}

/**
 * Scores how much a chunk reads like a real program rather than a decoder.
 * Decoders are dominated by numeric key tables, `string.char`, bitwise helpers
 * and prose-free assignment chains; real scripts have named identifiers,
 * Roblox APIs and multi-line structure.
 */
function sourceLikeness(text) {
  if (typeof text !== 'string' || !text) return 0;
  let score = 0;
  score += Math.min(40, (text.match(/\bGetService\s*\(/g) || []).length * 4);
  score += Math.min(20, (text.match(/\bInstance\.new\s*\(/g) || []).length * 2);
  score += Math.min(20, (text.match(/\b(?:UDim2|Color3|Vector3|Enum)\b/g) || []).length);
  const named = text.match(/\b[a-z][A-Za-z0-9]{4,}\b/g) || [];
  score += Math.min(25, named.length / 40);
  const lines = text.split('\n').length;
  score += Math.min(15, lines / 3);
  score -= Math.min(40, (text.match(/\bstring\.char\b|\bstring\.byte\b/g) || []).length * 2);
  score -= Math.min(20, (text.match(/\[\"\){0,1}\\9\d/g) || []).length);
  score -= Math.min(15, (text.match(/\bloadstring\b|\bgetfenv\b/g) || []).length * 2);
  return score;
}

function safeString(value) {
  try {
    return String(value).slice(0, 200);
  } catch {
    return '?';
  }
}

/**
 * Runs one layer and returns whatever it handed to the loader.
 */
async function runOneLayer(source, options = {}, label = 'layer') {
  const LuauState = await loadLuauState();
  const state = await LuauState.createAsync();
  const ops = [];
  const printed = [];
  const globals = makeRobloxGlobals(ops);

  // Publish from JS: this Luau build's `_G` is readonly for Lua code.
  state.env.set('print', (...args) => { printed.push(safeString(args[0])); }, true);
  state.env.set('warn', (...args) => { printed.push(safeString(args[0])); }, true);
  for (const [key, value] of Object.entries(globals)) {
    try { state.env.set(key, value, true); } catch { /* optional */ }
  }
  // The host loader: the only way to compile inside this Luau build.
  state.env.set('__hostLoad', (src) => {
    try {
      return state.loadstring(String(src), '=chain', true);
    } catch {
      return null;
    }
  }, true);

  await (state.loadstring(PRELUDE, 'prelude', true))();
  await (state.loadstring(HOOK, 'hook', true))();

  let outcome = 'ok';
  try {
    const fn = state.loadstring(source, `@${label}`, true);
    const result = fn();
    if (result && typeof result.then === 'function') await result;
  } catch (error) {
    outcome = safeString(error && error.message);
  }

  let count = 0;
  try {
    count = Number(await state.loadstring('return #__chainCaptured', 'q', true)());
  } catch {
    count = 0;
  }
  const chunks = [];
  for (let i = 1; i <= count; i++) {
    try {
      chunks.push(String(await state.loadstring(`return __chainCaptured[${i}]`, 'q', true)()));
    } catch {
      // unreadable chunk: skip
    }
  }

  try { state.destroy(); } catch { /* already gone */ }
  return { chunks, outcome, ops, printed };
}

/**
 * Unwraps layer after layer until nothing new is produced.
 *
 * @returns {Promise<{layers: Array<{index:number, bytes:number, source:string,
 *   outcome:string}>, source: string, stopped: string}>}
 */
async function unwrapLayers(firstSource, options = {}) {
  const maxLayers = options.maxLayers || DEFAULT_MAX_LAYERS;
  const layers = [];
  let current = firstSource;

  for (let index = 1; index <= maxLayers; index++) {
    let result;
    try {
      result = await runOneLayer(current, options, `layer${index}`);
    } catch (error) {
      return { layers, source: current, stopped: `error: ${safeString(error && error.message)}` };
    }

    const picked = pickSourceLayer(result.chunks, current);

    if (!picked) {
      return { layers, source: current, stopped: result.outcome === 'ok' ? 'no-further-layer' : result.outcome };
    }
    current = picked;
    layers.push({ index, bytes: Buffer.byteLength(current), source: current, outcome: result.outcome });
  }

  return { layers, source: current, stopped: 'max-layers' };
}

module.exports = { DEFAULT_MAX_LAYERS, MIN_LAYER_BYTES, PRELUDE, assessReadability, makeRobloxGlobals, pickSourceLayer, runOneLayer, sourceLikeness, unwrapLayers };
