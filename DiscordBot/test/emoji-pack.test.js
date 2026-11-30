'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const pack = require('../src/emoji-pack');
const icons = require('../src/icons');

/** Build a zip in memory: one stored entry, one deflated entry. */
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const body = entry.deflate ? zlib.deflateRawSync(entry.data) : entry.data;
    const method = entry.deflate ? 8 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(directory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, eocd]);
}

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

test('a zip is read without a dependency, stored and deflated alike', () => {
  const zip = makeZip([
    { name: 'icons/Done-Tick.png', data: PNG },
    { name: 'icons/Busy Hourglass.png', data: Buffer.concat([PNG, Buffer.alloc(200)]), deflate: true },
    { name: 'readme.txt', data: Buffer.from('not an emoji') },
  ]);
  const entries = pack.readZipEntries(zip);
  assert.equal(entries.length, 3);
  assert.equal(entries[0].name, 'icons/Done-Tick.png');
  assert.deepEqual(entries[0].data, PNG);
  assert.equal(entries[1].data.length, PNG.length + 200);
  assert.equal(pack.readZipEntries(Buffer.from('not a zip')), null);
});

test('file names become emoji names, and bad entries are reported', () => {
  const source = path.join(os.tmpdir(), `emoji-pack-${process.pid}`);
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'Status Check!.png'), PNG);
  fs.writeFileSync(path.join(source, 'notes.txt'), 'not an image');
  fs.writeFileSync(path.join(source, 'x.png'), PNG); // one character: too short
  const read = pack.readPack(source);
  assert.deepEqual(read.map((item) => item.name), ['status_check']);
  assert.equal(read.skipped.length, 2);
  fs.rmSync(source, { recursive: true, force: true });
});

test('a prefix keeps names inside the 32 character limit', () => {
  assert.equal(pack.emojiName('a-very-long-icon-name-that-goes-past-the-limit.png', 'pfx_'), 'pfx_a_very_long_icon_name_that_g');
  assert.equal(pack.emojiName('Icon 01.PNG'), 'icon_01');
});

const existing = [
  { id: '1', name: 'done' },
  { id: '2', name: 'old_icon' },
];
const wanted = [
  { name: 'done', data: PNG, file: 'done.png' },
  { name: 'fail', data: PNG, file: 'fail.png' },
];

test('the default plan only adds what is missing', () => {
  const plan = pack.planSync(existing, wanted);
  assert.deepEqual(plan.create.map((item) => item.name), ['fail']);
  assert.deepEqual(plan.keep.map((emoji) => emoji.name), ['done']);
  assert.deepEqual(plan.remove, []);
});

test('prune removes only the emojis the pack does not cover', () => {
  const plan = pack.planSync(existing, wanted, { prune: true });
  assert.deepEqual(plan.remove.map((emoji) => emoji.name), ['old_icon']);
  assert.deepEqual(plan.create.map((item) => item.name), ['fail']);
});

test('replace re-uploads every packed emoji and clears the rest', () => {
  const plan = pack.planSync(existing, wanted, { replace: true });
  assert.deepEqual(plan.remove.map((emoji) => emoji.name).sort(), ['done', 'old_icon']);
  assert.deepEqual(plan.create.map((item) => item.name).sort(), ['done', 'fail']);
  assert.deepEqual(plan.keep, []);
});

function fakeFetch(responses) {
  const calls = [];
  const fetch = async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', body: options.body });
    const next = responses.shift();
    const status = next?.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => JSON.stringify(next?.body ?? {}),
    };
  };
  fetch.calls = calls;
  return fetch;
}

test('sync uploads, deletes and returns a name → id map', async () => {
  const fetch = fakeFetch([
    { body: { items: existing } },
    { body: { ok: true } },           // DELETE old_icon
    { body: { id: '900', name: 'fail' } },
  ]);
  const result = await pack.syncEmojis({
    token: 'x', applicationId: '123456789012345678', pack: wanted, prune: true, fetch,
  });
  assert.deepEqual(result.create, [{ name: 'fail', id: '900' }]);
  assert.deepEqual(result.remove, ['old_icon']);
  assert.deepEqual(result.map, { done: '1', fail: '900' });
  assert.equal(fetch.calls[1].method, 'DELETE');
  assert.match(fetch.calls[1].url, /\/emojis\/2$/);
  assert.equal(fetch.calls[2].method, 'POST');
});

test('a dry run touches nothing past the listing', async () => {
  const fetch = fakeFetch([{ body: { items: existing } }]);
  const result = await pack.syncEmojis({
    token: 'x', applicationId: '123456789012345678', pack: wanted, replace: true, dryRun: true, fetch,
  });
  assert.equal(result.dryRun, true);
  assert.deepEqual(result.create, ['done', 'fail']);
  assert.deepEqual(result.remove, ['done', 'old_icon']);
  assert.equal(fetch.calls.length, 1);
});

test('a refused upload keeps the status the API returned', async () => {
  const fetch = fakeFetch([{ body: { items: [] } }, { status: 429, body: { code: 0, message: 'rate limited' } }]);
  await assert.rejects(
    () => pack.syncEmojis({ token: 'x', applicationId: '123456789012345678', pack: wanted, fetch }),
    (error) => {
      assert.equal(error.code, 'EMOJI_RATE_LIMITED');
      assert.equal(error.status, 429);
      return true;
    },
  );
});

test('an icon with no emoji behind it renders nothing at all', () => {
  icons.resetCache();
  // No Unicode fallback: a pack is the only source of an icon.
  assert.equal(icons.icon('done'), '');
  assert.equal(icons.icon('busy'), '');
  assert.equal(icons.icon('missing'), '');
  assert.equal(icons.hasIcon('done'), false);
  assert.equal(icons.iconUrl('done'), null);
});

test('a synced map turns an icon into a custom emoji and a thumbnail', () => {
  const file = path.join(os.tmpdir(), `emoji-map-${process.pid}.json`);
  fs.writeFileSync(file, JSON.stringify({ done: '900000000000000001', not_valid: 'nope' }));
  const previous = process.env.EMOJI_MAP;
  process.env.EMOJI_MAP = file;
  icons.resetCache();
  try {
    assert.equal(icons.icon('done'), '<:done:900000000000000001>');
    assert.match(icons.iconUrl('done'), /^https:\/\/cdn\.discordapp\.com\/emojis\/900000000000000001\.png/);
    // An id that is not an id is ignored rather than rendered as a broken tag.
    assert.equal(icons.icon('not_valid'), '');
  } finally {
    if (previous === undefined) delete process.env.EMOJI_MAP;
    else process.env.EMOJI_MAP = previous;
    icons.resetCache();
    fs.rmSync(file, { force: true });
  }
});

test('purge clears every emoji and uploads nothing', () => {
  const plan = pack.planSync([{ id: '1', name: 'a' }, { id: '2', name: 'b' }], [], { prune: true });
  assert.deepEqual(plan.remove.map((emoji) => emoji.name), ['a', 'b']);
  assert.deepEqual(plan.create, []);
});

// ---- `.emojis` command ----

const { parseEmojiArgs, runEmojiCommand } = require('../src/emoji-command');
const { buildEmojiContainer } = require('../src/components');
const { t } = require('../src/i18n');

test('`.emojis` parses into the actions the handler runs', () => {
  assert.deepEqual(parseEmojiArgs(''), { action: 'list', names: [], scope: 'application', folder: '', source: '' });
  assert.deepEqual(parseEmojiArgs('server list'), { action: 'list', names: [], scope: 'server', folder: '', source: '' });
  assert.deepEqual(parseEmojiArgs('delete all'), { action: 'delete', names: [], all: true, scope: 'application', folder: '', source: '' });
  assert.deepEqual(parseEmojiArgs('delete done, warn'), { action: 'delete', names: ['done', 'warn'], all: false, scope: 'application', folder: '', source: '' });
  assert.deepEqual(parseEmojiArgs('delete'), { action: 'invalid', reason: 'no-name', scope: 'application', folder: '', source: '' });
  assert.deepEqual(parseEmojiArgs('server delete all'), { action: 'delete', names: [], all: true, scope: 'server', folder: '', source: '' });
  assert.deepEqual(parseEmojiArgs('add'), { action: 'add', names: [], scope: 'application', folder: '', source: '' });
  assert.deepEqual(parseEmojiArgs('add 512'), { action: 'add', names: [], scope: 'application', folder: '512', source: '' });
  assert.equal(parseEmojiArgs('nope').action, 'invalid');
});

test('`.emojis delete all` removes every emoji and names them', async () => {
  const fetch = fakeFetch([
    { body: { items: existing } },
    { body: { ok: true } },
    { body: { ok: true } },
  ]);
  const report = await runEmojiCommand({
    action: 'delete', all: true, token: 'x', applicationId: '123456789012345678', fetch,
  });
  assert.deepEqual(report.removed, ['done', 'old_icon']);
  assert.deepEqual(report.missing, []);
  assert.equal(fetch.calls.filter((call) => call.method === 'DELETE').length, 2);
});

test('a mistyped name is reported, not silently ignored', async () => {
  const fetch = fakeFetch([{ body: { items: existing } }, { body: { ok: true } }]);
  const report = await runEmojiCommand({
    action: 'delete', names: ['done', 'typo'], token: 'x', applicationId: '123456789012345678', fetch,
  });
  assert.deepEqual(report.removed, ['done']);
  assert.deepEqual(report.missing, ['typo']);
});

test('`add` without a zip says so instead of calling the API', async () => {
  const fetch = fakeFetch([]);
  const report = await runEmojiCommand({
    action: 'add', packBytes: null, token: 'x', applicationId: '123456789012345678', fetch,
  });
  assert.equal(report.action, 'invalid');
  assert.equal(report.reason, 'no-pack');
  assert.equal(fetch.calls.length, 0);
});

test('`add` with a zip uploads it', async () => {
  const zip = makeZip([{ name: 'done.png', data: PNG }, { name: 'fail.png', data: PNG }]);
  const fetch = fakeFetch([{ body: { items: [] } }, { body: { id: '11' } }, { body: { id: '12' } }]);
  const report = await runEmojiCommand({
    action: 'add', packBytes: zip, token: 'x', applicationId: '123456789012345678', fetch,
  });
  assert.deepEqual(report.added, ['done', 'fail']);
  assert.deepEqual(report.map, { done: '11', fail: '12' });
});

test('the container reads back what happened', () => {
  const listJson = buildEmojiContainer({ action: 'list', emojis: [{ name: 'done' }, { name: 'fail' }] }, 'en', t)[0].toJSON();
  const listText = listJson.components.map((component) => component.content || '').join('\n');
  assert.match(listText, /Emojis/);
  assert.match(listText, /done, fail/);

  const deleteJson = buildEmojiContainer({ action: 'delete', removed: ['old_icon'], missing: ['typo'] }, 'en', t)[0].toJSON();
  const deleteText = deleteJson.components.map((component) => component.content || '').join('\n');
  assert.match(deleteText, /Deleted 1: old_icon/);
  assert.match(deleteText, /Not found: typo/);

  const badJson = buildEmojiContainer({ action: 'invalid', reason: 'no-pack' }, 'en', t)[0].toJSON();
  assert.match(badJson.components.map((component) => component.content || '').join('\n'), /Attach the pack zip/);
});

test('the server scope deletes the guild emojis, not the application ones', async () => {
  const deleted = [];
  // discord.js drops a deleted emoji from the cache; the mock does the same so the
  // returned map is what the bot would actually see afterwards.
  const cache = new Map();
  for (const [id, name] of [['1', 'server_done'], ['2', 'server_fail']]) {
    cache.set(id, { id, name, delete: async () => { cache.delete(id); deleted.push(name); } });
  }
  const guild = { emojis: { cache } };
  const listed = await runEmojiCommand({ action: 'list', scope: 'server', guild, token: 'x', applicationId: '123456789012345678' });
  assert.deepEqual(listed.emojis.map((emoji) => emoji.name), ['server_done', 'server_fail']);

  const fetch = fakeFetch([]);
  const report = await runEmojiCommand({
    action: 'delete', scope: 'server', names: ['server_done', 'typo'], guild, token: 'x', applicationId: '123456789012345678', fetch,
  });
  assert.deepEqual(report.removed, ['server_done']);
  assert.deepEqual(report.missing, ['typo']);
  assert.deepEqual(deleted, ['server_done']);
  assert.equal(fetch.calls.length, 0, 'the server scope never calls the application API');
  // The guild's own emojis are what the UI then renders from, so the command
  // hands back their ids and the handler persists them.
  assert.deepEqual(report.map, { server_fail: '2' });
});

test('an empty scope is not reported as a silent no-op', () => {
  // Every card is heading + facts + blocks + footer, so the text is read from
  // all of its displays rather than from the first one.
  const text = container => container.components.filter(component => component.type === 10)
    .map(component => component.content || '').join('\n');
  const empty = buildEmojiContainer({ action: 'delete', scope: 'application', removed: [], missing: [] }, 'en', t)[0].toJSON();
  assert.match(text(empty), /Nothing to change/);
  const failed = buildEmojiContainer({ action: 'delete', scope: 'application', error: 'EMOJI_HTTP', errorDetail: '403 50001 Missing Access' }, 'en', t)[0].toJSON();
  assert.match(text(failed), /failed: `EMOJI_HTTP 403 50001 Missing Access`/);
  const denied = buildEmojiContainer({ action: 'add', scope: 'server', error: 'EMOJI_BOT_PERMISSION' }, 'en', t)[0].toJSON();
  assert.match(text(denied), /The bot itself needs Manage Expressions/);
  const serverList = buildEmojiContainer({ action: 'list', scope: 'server', emojis: [] }, 'en', t)[0].toJSON();
  assert.match(text(serverList), /This server has no custom emojis/);
});

test('a pack that ships several sizes uploads only the requested folder', () => {
  const zip = makeZip([
    { name: '512/gold.png', data: PNG },
    { name: '512/silver.png', data: PNG },
    { name: '256/gold.png', data: PNG },
    { name: 'icons/512/bronze.png', data: PNG },
    { name: 'readme.txt', data: Buffer.from('x') },
  ]);
  const read = pack.readPack(zip, { folder: '512' });
  assert.deepEqual(read.map((item) => item.name), ['gold', 'silver', 'bronze']);
  assert.deepEqual(pack.readPack(zip).map((item) => item.name), ['gold', 'silver', 'gold', 'bronze']);
  const none = pack.readPack(zip, { folder: '1024' });
  assert.equal(none.length, 0);
  assert.match(none.skipped[0].reason, /no folder with that name/);
});

test('a pack named after the pictures still feeds the builders', () => {
  const file = path.join(os.tmpdir(), `emoji-alias-${process.pid}.json`);
  // The badge pack names its icons after the picture, not after the slot.
  fs.writeFileSync(file, JSON.stringify({
    verified: '900000000000000010', no: '900000000000000011', pending: '900000000000000012',
    search: '900000000000000013', tools: '900000000000000014',
  }));
  const previous = process.env.EMOJI_MAP;
  process.env.EMOJI_MAP = file;
  icons.resetCache();
  try {
    assert.equal(icons.icon('done'), '<:verified:900000000000000010>');
    assert.equal(icons.icon('fail'), '<:no:900000000000000011>');
    assert.equal(icons.icon('busy'), '<:pending:900000000000000012>');
    assert.equal(icons.icon('scan'), '<:search:900000000000000013>');
    assert.equal(icons.icon('engine'), '<:tools:900000000000000014>');
    // A slot the pack does not cover renders nothing.
    assert.equal(icons.icon('empty_slot'), '');
    assert.equal(icons.resolveName('empty_slot', icons.currentMap()), null);
  } finally {
    if (previous === undefined) delete process.env.EMOJI_MAP;
    else process.env.EMOJI_MAP = previous;
    icons.resetCache();
    fs.rmSync(file, { force: true });
  }
});

test('a pack bigger than the 50-emoji cap uploads up to the cap and says so', () => {
  const many = Array.from({ length: 53 }, (_, i) => ({ name: `icon_${i}`, data: PNG, file: `icon_${i}.png` }));
  const plan = pack.planSync([], many);
  assert.equal(plan.limit, 50);
  assert.equal(plan.create.length, 50);
  assert.deepEqual(plan.capped.map((item) => item.name), ['icon_50', 'icon_51', 'icon_52']);
  // The cap counts what the application will hold, not what is uploaded: kept
  // emojis already occupy slots.
  const kept = Array.from({ length: 48 }, (_, i) => ({ id: String(i), name: `icon_${i}` }));
  const second = pack.planSync(kept, many);
  assert.equal(second.create.length, 2);
  assert.equal(second.capped.length, 3);
});

// ---- packs that come from a link ----

const source = require('../src/emoji-source');

test('a github folder link becomes a pack, with no attachment involved', async () => {
  const listing = [
    { type: 'file', name: 'verified.png', path: 'icons/verified.png', size: PNG.length },
    { type: 'file', name: 'no.png', path: 'icons/no.png', size: PNG.length },
    { type: 'file', name: 'readme.md', path: 'icons/readme.md', size: 10 },
  ];
  const calls = [];
  const fetch = async (url) => {
    calls.push(url);
    if (url.includes('/contents/')) {
      if (/contents\/icons\?/.test(url)) return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(JSON.stringify(listing)) };
      return { ok: true, status: 200, arrayBuffer: async () => PNG };
    }
    return { ok: false, status: 404, arrayBuffer: async () => Buffer.alloc(0) };
  };
  const result = await source.fetchPack({
    url: 'https://github.com/o/r/tree/main/icons', maxBytes: 5 * 1024 * 1024, fetch,
  });
  assert.deepEqual(result.pack.map((item) => item.name), ['verified', 'no']);
  assert.equal(result.folder, 'icons');
  assert.ok(calls.every((url) => url.startsWith('https://api.github.com/repos/o/r/contents/')));
});

test('an archive with several sizes collapses to the folder that fits', () => {
  const big = Buffer.concat([PNG, Buffer.alloc(300 * 1024)]);
  const entries = [
    { name: 'pack/512/bot.png', data: big },
    { name: 'pack/512/bug.png', data: big },
    { name: 'pack/128/bot.png', data: PNG },
    { name: 'pack/128/bug.png', data: PNG },
    { name: 'pack/128/code.png', data: PNG },
  ];
  const chosen = source.chooseFolder(entries);
  assert.equal(chosen.folder, '128');
  assert.deepEqual(chosen.entries.map((entry) => entry.name), ['pack/128/bot.png', 'pack/128/bug.png', 'pack/128/code.png']);
});

test('a link from anywhere else is refused before any request', async () => {
  let called = false;
  const fetch = async () => { called = true; return { ok: true, status: 200, arrayBuffer: async () => PNG }; };
  await assert.rejects(
    () => source.fetchPack({ url: 'https://example.com/pack.zip', maxBytes: 1024, fetch }),
    (error) => error.code === 'EMOJI_SOURCE_URL',
  );
  assert.equal(called, false);
});

test('`.emojis add <link>` keeps the link out of the folder slot', () => {
  assert.deepEqual(parseEmojiArgs('add https://github.com/o/r/archive/refs/heads/main.zip'), {
    action: 'add', names: [], scope: 'application', folder: '',
    source: 'https://github.com/o/r/archive/refs/heads/main.zip',
  });
  assert.equal(parseEmojiArgs('add http://github.com/o/r').reason, 'insecure');
});

test('the pack on disk is used when nothing is attached and no link is given', async () => {
  const file = path.join(os.tmpdir(), `pack-${process.pid}.zip`);
  fs.writeFileSync(file, makeZip([
    { name: 'pack/128/verified.png', data: PNG },
    { name: 'pack/512/verified.png', data: Buffer.concat([PNG, Buffer.alloc(300 * 1024)]) },
  ]));
  const fetch = fakeFetch([{ body: { items: [] } }, { body: { id: '700000000000000001' } }]);
  const report = await runEmojiCommand({
    action: 'add', folder: '128', packPath: file, token: 'x', applicationId: '123456789012345678', fetch,
  });
  assert.deepEqual(report.added, ['verified']);
  assert.equal(report.map.verified, '700000000000000001');
  fs.rmSync(file, { force: true });
});

test('an upload the API refuses in one shape is retried in the other', async () => {
  const calls = [];
  const fetch = async (url, options = {}) => {
    calls.push(options);
    if (!options.method) return { ok: true, status: 200, text: async () => JSON.stringify({ items: [] }) };
    // JSON body refused the way a multipart-only deployment refuses it.
    if (String(options.headers['content-type']).includes('json')) {
      return { ok: false, status: 400, text: async () => JSON.stringify({ code: 50035, message: 'Invalid Form Body' }) };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ id: '900000000000000002' }) };
  };
  const result = await pack.syncEmojis({
    token: 'x', applicationId: '123456789012345678', pack: [{ name: 'a', data: PNG, file: 'a.png' }], fetch,
  });
  assert.equal(result.shape, 'multipart');
  assert.equal(result.map.a, '900000000000000002');
  assert.equal(calls.filter((call) => call.method === 'POST').length, 2);
});

test('a refusal that is not a body-shape problem is reported once, with its status', async () => {
  const fetch = fakeFetch([{ body: { items: [] } }, { status: 403, body: { code: 50001, message: 'Missing Access' } }]);
  await assert.rejects(
    () => pack.syncEmojis({ token: 'x', applicationId: '123456789012345678', pack: [{ name: 'a', data: PNG, file: 'a.png' }], fetch }),
    (error) => {
      assert.equal(error.code, 'EMOJI_HTTP');
      assert.equal(error.status, 403);
      assert.match(error.detail, /403 50001 Missing Access/);
      return true;
    },
  );
  assert.equal(fetch.calls.length, 2, 'a 403 is not retried in another shape');
});

test('an upload becomes the map the builders read, immediately', async () => {
  const icons = require('../src/icons');
  const file = path.join(os.tmpdir(), `emoji-save-${process.pid}.json`);
  const previous = process.env.EMOJI_MAP;
  process.env.EMOJI_MAP = file;
  icons.resetCache();
  try {
    icons.saveMap({ verified: '900000000000000020', bogus: 'nope' });
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).verified, '900000000000000020');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).bogus, undefined);
    assert.equal(icons.icon('done'), '<:verified:900000000000000020>');
  } finally {
    if (previous === undefined) delete process.env.EMOJI_MAP;
    else process.env.EMOJI_MAP = previous;
    icons.resetCache();
    fs.rmSync(file, { force: true });
  }
});

test('a delete rebuilds the map from what is left', async () => {
  const fetch = fakeFetch([
    { body: { items: [{ id: '1', name: 'verified' }, { id: '2', name: 'no' }] } },
    { body: { ok: true } },
    { body: { items: [{ id: '2', name: 'no' }] } },
  ]);
  const report = await runEmojiCommand({
    action: 'delete', names: ['verified'], token: 'x', applicationId: '123456789012345678', fetch,
  });
  assert.deepEqual(report.removed, ['verified']);
  assert.deepEqual(report.map, { no: '2' });
});

test('the pack can be uploaded into the server, within its own slot count', async () => {
  const created = [];
  const guild = {
    premiumTier: 0,
    emojis: {
      cache: new Map([['1', { id: '1', name: 'old', delete: async () => {} }]]),
      create: async ({ attachment, name }) => { created.push({ name, bytes: attachment.length }); return { name, id: String(800 + created.length) }; },
    },
  };
  const zip = makeZip([{ name: 'pack/128/verified.png', data: PNG }, { name: 'pack/128/no.png', data: PNG }]);
  const report = await runEmojiCommand({
    action: 'add', scope: 'server', folder: '128', packBytes: zip, guild, token: 'x', applicationId: '123456789012345678',
  });
  assert.deepEqual(report.added, ['verified', 'no']);
  assert.equal(report.limit, 50);
  assert.deepEqual(created, [{ name: 'verified', bytes: PNG.length }, { name: 'no', bytes: PNG.length }]);
});

test('a full server keeps the pack out and names what did not fit', async () => {
  const cache = new Map();
  for (let i = 0; i < 50; i += 1) cache.set(String(i), { id: String(i), name: `filler_${i}`, delete: async () => {} });
  const guild = { premiumTier: 0, emojis: { cache, create: async () => { throw new Error('should not be called'); } } };
  const zip = makeZip([{ name: 'pack/verified.png', data: PNG }]);
  const report = await runEmojiCommand({
    action: 'add', scope: 'server', packBytes: zip, guild, token: 'x', applicationId: '123456789012345678',
  });
  assert.deepEqual(report.added, []);
  assert.deepEqual(report.capped, ['verified']);
  assert.equal(report.limit, 50);
});

test('server slots follow the boost tier', () => {
  const { guildEmojiCapacity } = require('../src/emoji-command');
  assert.deepEqual([0, 1, 2, 3, 7].map((tier) => guildEmojiCapacity({ premiumTier: tier })), [50, 100, 150, 250, 250]);
  assert.equal(guildEmojiCapacity(null), 50);
});
