'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emoji-autosync-'));
process.env.EMOJI_MAP = path.join(dir, 'emoji-map.json');

const icons = require('../src/icons');
const { syncEmojiMap, watchEmojiChanges } = require('../src/emoji-autosync');
const { withIcon } = require('../src/components');

function collection(items = []) {
  const cache = new Map(items.map((item) => [item.id, item]));
  return {
    cache,
    fetch: async () => cache,
    values: () => cache.values(),
  };
}

function guild(id, emojis) {
  return { id, emojis: collection(emojis) };
}

function emoji(id, name) {
  return { id, name };
}

test.afterEach(() => {
  icons.resetCache();
  fs.rmSync(process.env.EMOJI_MAP, { force: true });
});

test('a pack already on the server is adopted without any command', async () => {
  const client = {
    application: { emojis: collection([]) },
    guilds: { cache: new Map([['1', guild('1', [emoji('111001', 'verified'), emoji('222001', 'no'), emoji('333001', 'tools')])]]) },
  };

  const result = await syncEmojiMap(client, { guildId: '1' });
  assert.equal(result.found, 3);
  assert.deepEqual(icons.loadMap(), { verified: '111001', no: '222001', tools: '333001' });

  // The slot names are internal; the pack names are what the server holds.
  assert.equal(icons.icon('done'), '<:verified:111001>');
  assert.equal(icons.icon('fail'), '<:no:222001>');
  assert.equal(icons.icon('engine'), '<:tools:333001>');
  assert.equal(withIcon('done', 'Deobfuscation complete.'), '<:verified:111001> Deobfuscation complete.');
});

test('application emojis win, guild emojis fill the rest', async () => {
  const client = {
    application: { emojis: collection([emoji('900001', 'verified')]) },
    guilds: { cache: new Map([['7', guild('7', [emoji('901001', 'verified'), emoji('902001', 'search')])]]) },
  };
  await syncEmojiMap(client, { guildId: '7' });
  assert.deepEqual(icons.loadMap(), { verified: '900001', search: '902001' });
});

test('a decorated name still resolves, and a run twice changes nothing', async () => {
  const client = {
    application: { emojis: collection([]) },
    guilds: { cache: new Map([['3', guild('3', [emoji('555001', 'icon_verified'), emoji('556001', 'no_128')])]]) },
  };
  await syncEmojiMap(client, { guildId: '3' });
  assert.equal(icons.icon('done'), '<:icon_verified:555001>');
  assert.equal(icons.icon('fail'), '<:no_128:556001>');
  const second = await syncEmojiMap(client, { guildId: '3' });
  assert.equal(second.added, 0);
});

test('an emoji added later is used on the next message', async () => {
  const emojis = collection([]);
  const client = {
    application: { emojis: collection([]) },
    guilds: { cache: new Map([['4', { id: '4', emojis }]]) },
  };
  const handlers = {};
  client.on = (event, handler) => { handlers[event] = handler; };
  watchEmojiChanges(client, { guildId: '4', delayMs: 1 });

  emojis.cache.set('777', emoji('777001', 'pending'));
  handlers.emojiCreate();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(icons.icon('busy'), '<:pending:777001>');
});

test('an unreachable guild does not throw or empty the map', async () => {
  const client = {
    application: { emojis: { cache: new Map(), fetch: async () => { throw new Error('missing access'); } } },
    guilds: { cache: new Map([['5', { id: '5', emojis: { cache: new Map(), fetch: async () => { throw new Error('missing access'); } } }]]) },
  };
  icons.saveMap({ verified: '123456' });
  const result = await syncEmojiMap(client, { guildId: '5' });
  assert.equal(result.added, 0);
  assert.deepEqual(icons.loadMap(), { verified: '123456' });
});
