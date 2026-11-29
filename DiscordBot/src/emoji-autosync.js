'use strict';

/**
 * Adopt the emojis the bot can already see.
 *
 * A pack uploaded to the server is the pack the bot should render, and nobody
 * should have to run `.emojis` for that to happen. On start-up (and whenever an
 * emoji is added, edited or removed) the bot reads its own application emojis
 * and the emojis of every guild it is in, then fills the name → id map with what
 * it finds. Application emojis are read first because they render in every
 * guild and in DMs; guild emojis fill the names the application does not cover,
 * with the configured guild first so a single-server deployment always resolves
 * to its own pack.
 */

const icons = require('./icons');

function cacheValues(collection) {
  return collection && typeof collection.values === 'function' ? [...collection.values()] : [];
}

function pushEmojis(map, collection) {
  for (const emoji of cacheValues(collection)) {
    const name = String(emoji?.name || '').toLowerCase();
    if (!/^[a-z0-9_]{2,32}$/.test(name)) continue;
    const id = String(emoji.id || '');
    if (!/^\d{5,25}$/.test(id)) continue;
    if (!map[name]) map[name] = id;
  }
}

/**
 * Read every reachable emoji and merge it into the map.
 *
 * @param {import('discord.js').Client} client
 * @param {{guildId?: string}} [options]
 * @returns {Promise<{found: number, added: number}>}
 */
async function syncEmojiMap(client, { guildId = null } = {}) {
  const before = icons.loadMap();
  const found = {};

  const application = client?.application;
  if (typeof application?.emojis?.fetch === 'function') {
    const fetched = await application.emojis.fetch().catch(() => null);
    pushEmojis(found, fetched || application.emojis.cache);
  }

  const guilds = cacheValues(client?.guilds?.cache);
  // The configured guild is the one whose messages this deployment renders.
  guilds.sort((left, right) => (right.id === guildId) - (left.id === guildId));
  for (const guild of guilds) {
    if (typeof guild?.emojis?.fetch === 'function') {
      await guild.emojis.fetch().catch(() => {});
    }
    pushEmojis(found, guild?.emojis?.cache);
  }

  const merged = icons.mergeMap(found);
  return {
    found: Object.keys(found).length,
    added: Object.keys(merged).filter((name) => !before[name]).length,
  };
}

/**
 * Keep the map in step with the guild while the bot runs, so a pack uploaded
 * after start-up is used on the next message instead of after a restart.
 * Discord emits these per emoji, so a burst is collapsed into one sync.
 */
function watchEmojiChanges(client, { guildId = null, delayMs = 1_500 } = {}) {
  let timer = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncEmojiMap(client, { guildId }).catch(() => console.error('Emoji sync failed.'));
    }, delayMs);
    timer.unref?.();
  };
  for (const event of ['emojiCreate', 'emojiDelete', 'emojiUpdate']) client.on(event, schedule);
  client.on('guildCreate', schedule);
  client.on('guildDelete', schedule);
  return schedule;
}

module.exports = { syncEmojiMap, watchEmojiChanges };
