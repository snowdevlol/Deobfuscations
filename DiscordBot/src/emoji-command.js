'use strict';

/**
 * The `.emojis` command, kept out of the message handler so it can be tested
 * without a gateway client. It only decides what to do and reports what
 * happened; rendering stays in `components.js`.
 */

const { deleteEmojis, listEmojis, readPack, syncEmojis } = require('./emoji-pack');

/** Actions the command accepts, and the ones that need a pack. */
const ACTIONS = new Set(['list', 'delete', 'add', 'prune', 'replace', 'purge']);
const NEEDS_PACK = new Set(['add', 'prune', 'replace']);

function parseEmojiArgs(text) {
  const parts = String(text || '').trim().split(/\s+/).filter(Boolean);
  const action = parts.length ? parts[0].toLowerCase() : 'list';
  if (!ACTIONS.has(action)) {
    return { action: 'invalid', reason: 'unknown', argument: parts[0] };
  }
  // `delete done, warn` and `delete done warn` mean the same thing.
  const rest = parts.slice(1).flatMap((part) => part.split(',').map((name) => name.trim()).filter(Boolean));
  if (action === 'delete') {
    if (!rest.length) return { action: 'invalid', reason: 'no-name' };
    const all = rest.length === 1 && /^(all|\*)$/i.test(rest[0]);
    return { action: 'delete', names: all ? [] : rest, all };
  }
  return { action, names: [] };
}

/**
 * Run one `.emojis` action.
 *
 * @param {{action:string, names?:string[], all?:boolean, packBytes?:Buffer|null,
 *          token:string, applicationId:string, fetch?:Function}} options
 */
async function runEmojiCommand(options) {
  const { action, token, applicationId, fetch } = options;
  const names = options.names || [];

  if (action === 'list') {
    const emojis = await listEmojis({ token, applicationId, fetch });
    return { action, emojis };
  }
  if (action === 'delete' || action === 'purge') {
    const result = await deleteEmojis({
      token, applicationId, names, all: action === 'purge' || options.all, fetch,
    });
    return { action, removed: result.removed, missing: result.missing };
  }
  if (!NEEDS_PACK.has(action)) return { action: 'invalid', reason: 'unknown' };

  const pack = options.packBytes ? readPack(options.packBytes) : [];
  if (!pack.length) return { action: 'invalid', reason: 'no-pack' };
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
    added: synced.create.length ? synced.create.map((entry) => entry.name) : [],
    removed: synced.remove,
    kept: synced.keep,
    skipped: synced.skipped,
    map: synced.map,
  };
}

module.exports = { ACTIONS, NEEDS_PACK, parseEmojiArgs, runEmojiCommand };
