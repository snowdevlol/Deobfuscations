'use strict';

/**
 * Icons for the bot's own containers.
 *
 * A custom emoji is only worth using when it exists on the application, so the
 * map `scripts/sync-emojis.js` writes is the single source of truth: a name in
 * it becomes `<:name:id>`, anything else falls back to the Unicode character the
 * layout was designed around. Every builder therefore renders the same way
 * before and after a pack is uploaded — the pack changes how it looks, not
 * whether the UI is readable.
 */

const fs = require('node:fs');
const path = require('node:path');

/** The Unicode each icon name replaces, and the fallback of last resort. */
const FALLBACK = {
  done: '✅',
  warn: '⚠️',
  fail: '❌',
  busy: '⏳',
  scan: '🔎',
  file: '📄',
  engine: '⚙️',
  time: '⏱️',
  out: '📦',
  note: '📝',
  info: 'ℹ️',
  help: '❓',
  pick: '🧩',
  lang: '🌐',
  empty: '▫️',
  bytecode: '🧾',
  vm: '🧠',
  shield: '🛡️',
  tools: '🔧',
  check: '✅',
};

/**
 * The name a pack actually gives an icon.
 *
 * A pack is designed as a picture set, not against these internals, so the
 * common wording ("verified", "no", "pending") is mapped once here instead of
 * renaming files. An exact entry in the map always wins.
 */
const ALIASES = {
  done: ['verified', 'check', 'success', 'tick'],
  warn: ['warning', 'alert'],
  fail: ['no', 'fail', 'error', 'cross'],
  busy: ['pending', 'loading', 'wait'],
  scan: ['search', 'inspect', 'find'],
  file: ['script', 'file', 'document'],
  engine: ['tools', 'gear', 'engine', 'settings'],
  time: ['fast', 'time', 'clock', 'speed'],
  out: ['download', 'output', 'save'],
  note: ['info', 'note', 'details'],
  info: ['info', 'details'],
  help: ['question', 'help'],
  pick: ['table', 'list', 'pick', 'grid'],
  lang: ['link', 'language', 'globe'],
  empty: ['empty', 'none'],
};

/** The entry in the map that stands for `name`, exact first, then aliases. */
function resolveName(name, map) {
  if (map[name]) return name;
  for (const alias of ALIASES[name] || []) {
    if (map[alias]) return alias;
  }
  return null;
}

function mapPath() {
  if (process.env.EMOJI_MAP) return path.resolve(process.env.EMOJI_MAP);
  return path.join(__dirname, '..', 'data', 'emoji-map.json');
}

function loadMap() {
  try {
    const parsed = JSON.parse(fs.readFileSync(mapPath(), 'utf8'));
    const map = {};
    for (const [name, id] of Object.entries(parsed || {})) {
      if (/^[a-z0-9_]{2,32}$/.test(name) && /^\d{5,25}$/.test(String(id))) map[name] = String(id);
    }
    return map;
  } catch {
    return {};
  }
}

let cached = null;
let cachedAt = 0;

/** The map is a deploy artifact; re-reading it once a minute is enough. */
function currentMap(now = Date.now()) {
  if (!cached || now - cachedAt > 60_000) {
    cached = loadMap();
    cachedAt = now;
  }
  return cached;
}

function resetCache() {
  cached = null;
  cachedAt = 0;
}

/**
 * The rendering of one icon: a custom emoji when the application has it, the
 * Unicode character otherwise.
 *
 * @param {string} name
 * @param {string} [fallback] overrides the table above
 */
function icon(name, fallback) {
  const unicode = fallback || FALLBACK[name] || '';
  const map = currentMap();
  const resolved = resolveName(name, map);
  return resolved ? `<:${resolved}:${map[resolved]}>` : unicode;
}

/** A CDN image for the same icon, for a section thumbnail; null without a pack. */
function iconUrl(name) {
  const map = currentMap();
  const resolved = resolveName(name, map);
  return resolved ? `https://cdn.discordapp.com/emojis/${map[resolved]}.png?size=96` : null;
}

/**
 * Write the name → id map and drop the cache, so an upload takes effect on the
 * next message instead of after a restart.
 */
function saveMap(map) {
  const clean = {};
  for (const [name, id] of Object.entries(map || {})) {
    if (/^[a-z0-9_]{2,32}$/.test(name) && /^\d{5,25}$/.test(String(id))) clean[name] = String(id);
  }
  fs.mkdirSync(path.dirname(mapPath()), { recursive: true });
  const temporary = `${mapPath()}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(clean, null, 2)}\n`);
  fs.renameSync(temporary, mapPath());
  resetCache();
  return clean;
}

module.exports = { ALIASES, FALLBACK, currentMap, icon, iconUrl, loadMap, mapPath, resetCache, resolveName, saveMap };
