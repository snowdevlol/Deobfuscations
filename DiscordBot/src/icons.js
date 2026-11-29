'use strict';

/**
 * Icons for the bot's own containers.
 *
 * A custom emoji is only worth using when the bot can actually reach it, so the
 * name → id map is the single source of truth: a name in it becomes
 * `<:name:id>`, and a name that is not in it renders as nothing at all. The map
 * is written by `.emojis`, by `scripts/sync-emojis.js`, and by the bot itself
 * when it starts (`emoji-autosync.js`), which simply adopts the emojis already
 * uploaded to the server — so a pack that is present is a pack that is used,
 * without anyone having to run a command.
 */

const fs = require('node:fs');
const path = require('node:path');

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

/**
 * The entry in the map that stands for one candidate name.
 *
 * Exact first, then a decorated form: packs are exported as picture sets and
 * some of them arrive as `verified_128`, `icon_verified` or `verified-icon`, and
 * a name that only differs by a separator is the same picture.
 */
function findEntry(map, wanted) {
  if (map[wanted]) return wanted;
  const keys = Object.keys(map).sort();
  for (const key of keys) {
    if (key.endsWith(`_${wanted}`) || key.startsWith(`${wanted}_`)) return key;
  }
  return null;
}

/** The entry in the map that stands for `name`, exact first, then aliases. */
function resolveName(name, map) {
  const exact = findEntry(map, name);
  if (exact) return exact;
  for (const alias of ALIASES[name] || []) {
    const hit = findEntry(map, alias);
    if (hit) return hit;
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
 */
function icon(name) {
  const map = currentMap();
  const resolved = resolveName(name, map);
  // Only an emoji the guild or the application actually owns is rendered. A
  // Unicode character here would be the one thing that looks different on every
  // platform, which is exactly what a designed pack replaces.
  return resolved ? `<:${resolved}:${map[resolved]}>` : '';
}

/** True when this name has an emoji behind it, so a caller can drop the slot. */
function hasIcon(name) {
  return Boolean(resolveName(name, currentMap()));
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

/**
 * Fill the map with entries it does not have yet and persist only when that
 * changed something, so a start-up sync cannot rewrite the file every minute.
 *
 * @param {Record<string, string>} extra
 * @param {{overwrite?: boolean}} [options] `overwrite` re-points names the caller
 *   owns (a re-uploaded emoji gets a new id); the default only fills gaps and
 *   leaves earlier, deliberate entries alone.
 */
function mergeMap(extra, { overwrite = false } = {}) {
  const merged = { ...loadMap() };
  let changed = false;
  for (const [name, id] of Object.entries(extra || {})) {
    if (!/^[a-z0-9_]{2,32}$/.test(name) || !/^\d{5,25}$/.test(String(id))) continue;
    if (merged[name] === String(id)) continue;
    if (merged[name] && !overwrite) continue;
    merged[name] = String(id);
    changed = true;
  }
  if (!changed) return merged;
  return saveMap(merged);
}

module.exports = {
  ALIASES, currentMap, hasIcon, icon, iconUrl, loadMap, mapPath, mergeMap, resetCache, resolveName, saveMap,
};
