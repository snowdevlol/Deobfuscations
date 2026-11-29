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
    return { action: 'invalid', reason: 'unknown', argument: parts[0], scope, folder: '' };
  }
  // `delete done, warn` and `delete done warn` mean the same thing.
  const rest = parts.slice(1).flatMap((part) => part.split(',').map((name) => name.trim()).filter(Boolean));
  if (action === 'delete') {
    if (!rest.length) return { action: 'invalid', reason: 'no-name', scope, folder: '' };
    const all = rest.length === 1 && /^(all|\*)$/i.test(rest[0]);
    return { action: 'delete', names: all ? [] : rest, all, scope, folder: '' };
  }
  // `add 512` / `prune 512` reads only that folder inside the zip: a pack that
  // ships several sizes must not upload all of them.
  const folder = NEEDS_PACK.has(action) && rest.length ? rest[0] : '';
  return { action, names: [], scope, folder };
}

/** The guild's own emojis, in the same shape the application scope reports. */
function guildEmojis(guild) {
  const cache = guild?.emojis?.cache;
  if (!cache) return [];
  return [...cache.values()].map((emoji) => ({ id: emoji.id, name: emoji.name, ref: emoji }));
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
    const live = guildEmojis(options.guild);
    if (action === 'list') return { action, scope, emojis: live.map(({ name, id }) => ({ name, id })) };
    if (action !== 'delete' && action !== 'purge') return { action: 'invalid', scope, reason: 'unknown' };
    const all = action === 'purge' || options.all;
    const wanted = new Set(names.map((name) => name.toLowerCase()));
    const targets = all ? live : live.filter((emoji) => wanted.has(emoji.name.toLowerCase()));
    const missing = all ? [] : names.filter((name) => !live.some((emoji) => emoji.name.toLowerCase() === name.toLowerCase()));
    const removed = [];
    for (const emoji of targets) {
      await emoji.ref.delete('emoji cleanup');
      removed.push(emoji.name);
    }
    return { action, scope, removed, missing };
  }

  if (action === 'list') {
    const emojis = await listEmojis({ token, applicationId, fetch });
    return { action, scope, emojis };
  }
  if (action === 'delete' || action === 'purge') {
    const result = await deleteEmojis({
      token, applicationId, names, all: action === 'purge' || options.all, fetch,
    });
    return { action, scope, removed: result.removed, missing: result.missing };
  }
  if (!NEEDS_PACK.has(action)) return { action: 'invalid', scope, reason: 'unknown' };

  const pack = options.packBytes ? readPack(options.packBytes, { folder: options.folder }) : [];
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
    added: synced.create.length ? synced.create.map((entry) => entry.name) : [],
    removed: synced.remove,
    kept: synced.keep,
    skipped: synced.skipped,
    capped: synced.capped,
    limit: synced.limit,
    map: synced.map,
  };
}

module.exports = { ACTIONS, NEEDS_PACK, SCOPES, guildEmojis, parseEmojiArgs, runEmojiCommand };
