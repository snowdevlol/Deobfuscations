'use strict';

/**
 * The `.emojis` command, kept out of the message handler so it can be tested
 * without a gateway client. It only decides what to do and reports what
 * happened; rendering stays in `components.js`.
 *
 * Two scopes, because they are two different things:
 *   - `application` (default): the emojis the bot itself owns. They can be used
 *     in any message the bot sends, and only a pack upload creates them.
 *   - `server`: the emoji list of the guild the command was run in. These are
 *     what a server admin adds by hand.
 * Deleting one kind never touches the other, and saying which is which is the
 * difference between "nothing to change" and "those are server emojis".
 */

const { deleteEmojis, listEmojis, readPack, syncEmojis } = require('./emoji-pack');
const { fetchPack } = require('./emoji-source');

/** Actions the command accepts, and the ones that need a pack. */
const ACTIONS = new Set(['list', 'delete', 'add', 'prune', 'replace', 'purge']);
const NEEDS_PACK = new Set(['add', 'prune', 'replace']);
const SCOPES = new Set(['application', 'server']);

const SCOPE_WORDS = new Map([
  ['server', 'server'], ['guild', 'server'], ['srv', 'server'],
  ['app', 'application'], ['application', 'application'], ['bot', 'application'],
]);

function parseEmojiArgs(text) {
  const parts = String(text || '').trim().split(/\s+/).filter(Boolean);
  let scope = 'application';
  if (parts.length && SCOPE_WORDS.has(parts[0].toLowerCase())) {
    scope = SCOPE_WORDS.get(parts[0].toLowerCase());
    parts.shift();
  }
  const action = parts.length ? parts[0].toLowerCase() : 'list';
  if (!ACTIONS.has(action)) {
    return { action: 'invalid', reason: 'unknown', argument: parts[0], scope, folder: '', source: '' };
  }
  // `delete done, warn` and `delete done warn` mean the same thing.
  const rest = parts.slice(1).flatMap((part) => part.split(',').map((name) => name.trim()).filter(Boolean));
  if (action === 'delete') {
    if (!rest.length) return { action: 'invalid', reason: 'no-name', scope, folder: '', source: '' };
    const all = rest.length === 1 && /^(all|\*)$/i.test(rest[0]);
    return { action: 'delete', names: all ? [] : rest, all, scope, folder: '', source: '' };
  }
  // `add 512` reads only that folder; `add <https url>` downloads the pack, so a
  // deployment where a zip cannot be attached still works.
  // `add <url> <folder>` accepts both: the link says where the pack lives, the
  // word after it says which folder inside it to use.
  let source = '';
  let folder = '';
  if (NEEDS_PACK.has(action)) {
    for (const token of rest) {
      if (/^https?:\/\//i.test(token)) {
        if (!/^https:\/\//i.test(token)) return { action: 'invalid', reason: 'insecure', scope, folder: '', source: '' };
        if (!source) source = token;
      } else if (!folder) folder = token;
    }
  }
  return { action, names: [], scope, folder, source };
}

/** The guild's own emojis, in the same shape the application scope reports. */
function guildEmojis(guild) {
  const cache = guild?.emojis?.cache;
  if (!cache) return [];
  return [...cache.values()].map((emoji) => ({ id: emoji.id, name: emoji.name, ref: emoji }));
}

/** Guild emoji slots: 50, plus 50 per boost tier, up to 250. */
function guildEmojiCapacity(guild) {
  const tier = Number(guild?.premiumTier ?? 0);
  if (!Number.isInteger(tier) || tier < 0) return 50;
  // Discord's own table: 50 base, then 100 / 150 / 250 for tiers 1–3.
  return [50, 100, 150, 250][Math.min(tier, 3)];
}

/** The three places a pack can come from, in order. */
async function loadPack(options) {
  if (options.packBytes) return readPack(options.packBytes, { folder: options.folder });
  if (options.source) {
    const downloaded = await fetchPack({
      url: options.source, folder: options.folder, token: options.githubToken, maxBytes: options.maxBytes || 5 * 1024 * 1024,
    });
    return downloaded.pack;
  }
  if (options.packPath) return readPack(options.packPath, { folder: options.folder });
  return [];
}

/**
 * Run one `.emojis` action.
 *
 * @param {{action:string, scope?:string, names?:string[], all?:boolean,
 *          packBytes?:Buffer|null, guild?:object, token:string,
 *          applicationId:string, fetch?:Function}} options
 */
async function runEmojiCommand(options) {
  const { action, token, applicationId, fetch } = options;
  const names = options.names || [];
  const scope = SCOPES.has(options.scope) ? options.scope : 'application';

  if (scope === 'server') {
    if (!options.guild) return { action, scope, reason: 'no-guild' };
    // The map is read from the guild, so it must be current: a delete or an
    // upload elsewhere would otherwise leave a stale id in the message.
    if (typeof options.guild.emojis?.fetch === 'function') {
      await options.guild.emojis.fetch().catch(() => {});
    }
    const live = guildEmojis(options.guild);
    if (action === 'list') return { action, scope, emojis: live.map(({ name, id }) => ({ name, id })) };
    if (action !== 'delete' && action !== 'purge' && !NEEDS_PACK.has(action)) {
      return { action: 'invalid', scope, reason: 'unknown' };
    }
    const all = action === 'purge' || options.all;
    const wanted = new Set(names.map((name) => name.toLowerCase()));
    const targets = action === 'delete' || action === 'purge'
      ? (all ? live : live.filter((emoji) => wanted.has(emoji.name.toLowerCase())))
      : (action === 'replace' ? live : []);
    const missing = all || action !== 'delete' ? [] : names.filter((name) => !live.some((emoji) => emoji.name.toLowerCase() === name.toLowerCase()));
    const removed = [];
    for (const emoji of targets) {
      await emoji.ref.delete('emoji cleanup');
      removed.push(emoji.name);
    }
    const mapNow = () => {
      const map = {};
      for (const emoji of guildEmojis(options.guild)) map[emoji.name] = emoji.id;
      return map;
    };
    if (action === 'delete' || action === 'purge') {
      return { action, scope, removed, missing, map: mapNow() };
    }

    // Uploading into a server: the slot count is the guild's, not the
    // application's, and the bot needs Manage Expressions on top of that.
    const pack = await loadPack(options);
    if (!pack.length) return { action: 'invalid', scope, reason: 'no-pack' };
    const capacity = guildEmojiCapacity(options.guild);
    const room = Math.max(0, capacity - (live.length - removed.length));
    const added = [];
    const capped = [];
    for (const item of pack) {
      if (live.some((emoji) => emoji.name === item.name) && action !== 'replace') continue;
      if (added.length >= room) { capped.push(item.name); continue; }
      const created = await options.guild.emojis.create({ attachment: item.data, name: item.name, reason: 'emoji pack' });
      added.push(created?.name || item.name);
    }
    return { action, scope, added, removed, capped, limit: capacity, skipped: pack.skipped || [], map: mapNow() };
  }

  if (action === 'list') {
    const emojis = await listEmojis({ token, applicationId, fetch });
    return { action, scope, emojis };
  }
  if (action === 'delete' || action === 'purge') {
    const result = await deleteEmojis({
      token, applicationId, names, all: action === 'purge' || options.all, fetch,
    });
    // The ids that survived are the map, so a delete cannot leave the builders
    // pointing at an emoji that no longer exists.
    const emojis = await listEmojis({ token, applicationId, fetch });
    const map = {};
    for (const emoji of emojis) map[emoji.name] = emoji.id;
    return { action, scope, removed: result.removed, missing: result.missing, map };
  }
  if (!NEEDS_PACK.has(action)) return { action: 'invalid', scope, reason: 'unknown' };

  // Three sources, in order: the attachment, a link, then the pack this
  // deployment keeps on disk (`EMOJI_PACK_PATH`) — so no upload is required.
  const pack = await loadPack(options);
  const sourceFolder = options.folder || '';
  if (!pack.length) return { action: 'invalid', scope, reason: 'no-pack' };
  const synced = await syncEmojis({
    token,
    applicationId,
    pack,
    prune: action === 'prune' || action === 'replace',
    replace: action === 'replace',
    fetch,
  });
  return {
    action,
    scope,
    folder: sourceFolder || undefined,
    added: synced.create.length ? synced.create.map((entry) => entry.name) : [],
    removed: synced.remove,
    kept: synced.keep,
    skipped: synced.skipped,
    capped: synced.capped,
    limit: synced.limit,
    map: synced.map,
  };
}

module.exports = { ACTIONS, NEEDS_PACK, SCOPES, guildEmojiCapacity, guildEmojis, loadPack, parseEmojiArgs, runEmojiCommand };
