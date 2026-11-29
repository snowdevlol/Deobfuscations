'use strict';

/**
 * An emoji pack: PNG files in a zip or a folder, uploaded as application
 * emojis so the bot's own UI can use them as icons.
 *
 * Nothing here needs a dependency: a zip's central directory is enough to find
 * each entry, and `zlib.inflateRawSync` undoes the deflate stream. Only the two
 * methods a pack ever uses are supported (stored and deflate); anything else is
 * skipped and reported instead of guessed at.
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

/** Discord: a name is 2–32 word characters, and a PNG is at most 256 KB. */
const NAME = /^[a-z0-9_]{2,32}$/;
const MAX_EMOJI_BYTES = 256 * 1024;
/** An application holds 50 emojis; a bigger pack is uploaded up to the cap. */
const MAX_EMOJIS = 50;
const API = 'https://discord.com/api/v10';

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

function u16(buffer, offset) {
  return buffer.length >= offset + 2 ? buffer.readUInt16LE(offset) : null;
}

function u32(buffer, offset) {
  return buffer.length >= offset + 4 ? buffer.readUInt32LE(offset) : null;
}

/** The end-of-central-directory record, scanned from the tail (comment ≤ 64K). */
function findEocd(buffer) {
  const floor = Math.max(0, buffer.length - 0xFFFF - 22);
  for (let offset = buffer.length - 22; offset >= floor; offset -= 1) {
    if (u32(buffer, offset) === EOCD) return offset;
  }
  return -1;
}

/**
 * Read the entries of a zip held in memory.
 *
 * @returns {{name:string, data:Buffer}[] | null} null when the bytes are not a zip
 */
function readZipEntries(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) return null;
  const eocd = findEocd(buffer);
  if (eocd < 0) return null;
  const count = u16(buffer, eocd + 10);
  const start = u32(buffer, eocd + 16);
  if (count === null || start === null || count === 0xFFFF || start >= buffer.length) return null;

  const entries = [];
  let offset = start;
  for (let index = 0; index < count; index += 1) {
    if (u32(buffer, offset) !== CENTRAL) break;
    const method = u16(buffer, offset + 10);
    const compressedSize = u32(buffer, offset + 20);
    const nameLength = u16(buffer, offset + 28);
    const extraLength = u16(buffer, offset + 30);
    const commentLength = u16(buffer, offset + 32);
    const localOffset = u32(buffer, offset + 42);
    if ([method, compressedSize, nameLength, extraLength, commentLength, localOffset].some((value) => value === null)) break;
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    offset += 46 + nameLength + extraLength + commentLength;

    // The local header repeats the name and extra field, so its data starts
    // after its own copy of them, not after the central directory's.
    if (u32(buffer, localOffset) !== LOCAL) continue;
    const localName = u16(buffer, localOffset + 26);
    const localExtra = u16(buffer, localOffset + 28);
    if (localName === null || localExtra === null) continue;
    const dataStart = localOffset + 30 + localName + localExtra;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) continue;
    const raw = buffer.subarray(dataStart, dataEnd);
    let data = null;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) {
      try { data = zlib.inflateRawSync(raw); } catch { data = null; }
    }
    if (data) entries.push({ name, data });
  }
  return entries;
}

/** `icons/Status-Check.png` becomes `status_check`. */
function emojiName(file, prefix = '') {
  const base = path.basename(String(file)).replace(/\.[^.]+$/, '');
  const cleaned = base.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32 - prefix.length);
  return `${prefix}${cleaned}`;
}

/**
 * Turn whatever was handed over (zip path, folder, or buffer) into a pack.
 *
 * @returns {{name:string, data:Buffer}[]}
 */
function readPack(source, options = {}) {
  const prefix = String(options.prefix || '');
  // A pack often ships several sizes side by side (`512/`, `256/`, `128/`).
  // `folder` picks one by name, at any depth, and nothing else is uploaded.
  const folder = String(options.folder || '').trim().toLowerCase();
  const inFolder = (entry) => {
    if (!folder) return true;
    const segments = String(entry).split('/').slice(0, -1).map((segment) => segment.trim().toLowerCase());
    return segments.includes(folder);
  };
  const files = [];
  if (Buffer.isBuffer(source)) {
    for (const entry of readZipEntries(source) || []) {
      if (inFolder(entry.name)) files.push({ name: entry.name, data: entry.data });
    }
  } else if (typeof source === 'string' && fs.existsSync(source) && fs.statSync(source).isDirectory()) {
    for (const name of fs.readdirSync(source)) {
      const file = path.join(source, name);
      if (fs.statSync(file).isFile()) files.push({ name, data: fs.readFileSync(file) });
    }
  } else if (typeof source === 'string') {
    for (const entry of readZipEntries(fs.readFileSync(source)) || []) {
      if (inFolder(entry.name)) files.push({ name: entry.name, data: entry.data });
    }
  }

  const pack = [];
  const skipped = [];
  for (const file of files) {
    if (file.name.endsWith('/')) continue;
    const extension = path.extname(file.name).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(extension)) {
      skipped.push({ file: file.name, reason: 'not an image' });
      continue;
    }
    if (file.data.length > MAX_EMOJI_BYTES) {
      skipped.push({ file: file.name, reason: 'over 256 KB' });
      continue;
    }
    const name = emojiName(file.name, prefix);
    if (!NAME.test(name)) {
      skipped.push({ file: file.name, reason: `name "${name}" is not 2–32 word characters` });
      continue;
    }
    pack.push({ name, data: file.data, file: file.name });
  }
  if (folder && !files.length) skipped.push({ file: folder, reason: 'no folder with that name in the pack' });
  Object.defineProperty(pack, 'skipped', { value: skipped, enumerable: false });
  return pack;
}

/**
 * What has to change for the pack to be live.
 *
 * `replace` re-uploads every emoji in the pack (an emoji's image cannot be
 * changed, so the old one is deleted first) and removes the ones it no longer
 * covers. `prune` only removes the emojis the pack does not cover.
 */
function planSync(existing, pack, { prune = false, replace = false, limit = MAX_EMOJIS } = {}) {
  const live = new Map((existing || []).map((emoji) => [emoji.name, emoji]));
  const wanted = new Set(pack.map((item) => item.name));
  const create = [];
  const remove = [];
  const keep = [];
  const capped = [];
  for (const item of pack) {
    const hit = live.get(item.name);
    if (!hit) create.push(item);
    else if (replace) { remove.push(hit); create.push(item); }
    else keep.push(hit);
  }
  if (prune || replace) {
    for (const emoji of existing || []) {
      if (!wanted.has(emoji.name) && !remove.includes(emoji)) remove.push(emoji);
    }
  }
  // Deletions happen before uploads, so the slot count after the plan is what
  // the application will actually hold.
  const room = Math.max(0, limit - keep.length);
  while (create.length > room) capped.push(create.pop());
  capped.reverse();
  return { create, remove, keep, capped, limit, skipped: pack.skipped || [] };
}

function pngDataUrl(data, file = '') {
  const extension = path.extname(file).toLowerCase();
  const mime = extension === '.gif' ? 'image/gif' : extension === '.webp' ? 'image/webp'
    : (extension === '.jpg' || extension === '.jpeg') ? 'image/jpeg' : 'image/png';
  return `data:${mime};base64,${Buffer.from(data).toString('base64')}`;
}

async function request(fetchImpl, url, options) {
  const response = await fetchImpl(url, options);
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 200) }; }
  if (!response.ok) {
    // The status and Discord's own error code are the only things that explain a
    // refusal; both are fixed tokens, never user text.
    const detail = body?.code !== undefined && body?.message
      ? `${response.status} ${body.code} ${String(body.message).slice(0, 160)}`
      : `${response.status}`;
    throw Object.assign(new Error(`Discord refused ${options.method || 'GET'} ${new URL(url).pathname}: ${detail}`), {
      code: response.status === 429 ? 'EMOJI_RATE_LIMITED' : 'EMOJI_HTTP',
      status: response.status,
      detail,
    });
  }
  return body;
}

/**
 * The two shapes an application emoji accepts.
 *
 * The documented body is JSON with the image as a data URI. A few deployments
 * only take the multipart shape a guild emoji uses, so a client-side refusal
 * (400/415/422, not 401/403/404) is retried once the other way instead of being
 * reported as a dead end.
 */
function emojiBodies(item) {
  const image = pngDataUrl(item.data, item.file);
  return [
    { name: 'json', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: item.name, image }) },
    {
      name: 'multipart',
      headers: {},
      body: (() => { const form = new FormData(); form.set('name', item.name); form.set('image', image); return form; })(),
    },
  ];
}

/**
 * Apply a plan to the application's emojis.
 *
 * @param {{token:string, applicationId:string, pack:object[], prune?:boolean, replace?:boolean, dryRun?:boolean, fetch?:Function}} options
 */
async function syncEmojis(options) {
  const { token, applicationId } = options;
  if (!token || !/^\d{5,25}$/.test(String(applicationId || ''))) {
    throw Object.assign(new Error('A bot token and an application id are required.'), { code: 'EMOJI_CONFIG' });
  }
  const fetchImpl = options.fetch || globalThis.fetch;
  const auth = { authorization: `Bot ${token}` };
  const base = `${API}/applications/${applicationId}/emojis`;

  const listed = await request(fetchImpl, base, { headers: auth });
  const existing = Array.isArray(listed?.items) ? listed.items : [];
  const plan = planSync(existing, options.pack || [], {
    prune: options.prune, replace: options.replace, limit: options.limit ?? MAX_EMOJIS,
  });
  const result = {
    create: [], remove: [], keep: plan.keep.map((emoji) => emoji.name),
    skipped: plan.skipped, capped: plan.capped.map((item) => item.name), limit: plan.limit, map: {},
  };
  for (const emoji of plan.keep) result.map[emoji.name] = emoji.id;
  if (options.dryRun) {
    result.create = plan.create.map((item) => item.name);
    result.remove = plan.remove.map((emoji) => emoji.name);
    return { ...result, dryRun: true };
  }

  for (const emoji of plan.remove) {
    await request(fetchImpl, `${base}/${emoji.id}`, { method: 'DELETE', headers: auth });
    result.remove.push(emoji.name);
  }
  for (const item of plan.create) {
    const attempts = emojiBodies(item);
    let created = null;
    let lastError = null;
    for (const attempt of attempts) {
      try {
        created = await request(fetchImpl, base, {
          method: 'POST', headers: { ...auth, ...attempt.headers }, body: attempt.body,
        });
        result.shape = attempt.name;
        break;
      } catch (error) {
        lastError = error;
        const retryable = error.status === 400 || error.status === 415 || error.status === 422;
        if (!retryable) break;
      }
    }
    if (!created) throw lastError;
    result.create.push({ name: item.name, id: created?.id ?? null });
    if (created?.id) result.map[item.name] = created.id;
  }
  return result;
}

/** Every emoji the application owns, as `{id, name, animated}`. */
async function listEmojis({ token, applicationId, fetch: fetchImpl }) {
  if (!token || !/^\d{5,25}$/.test(String(applicationId || ''))) {
    throw Object.assign(new Error('A bot token and an application id are required.'), { code: 'EMOJI_CONFIG' });
  }
  const call = fetchImpl || globalThis.fetch;
  const listed = await request(call, `${API}/applications/${applicationId}/emojis`, {
    headers: { authorization: `Bot ${token}` },
  });
  const items = Array.isArray(listed?.items) ? listed.items : [];
  return items.map((emoji) => ({ id: emoji.id, name: emoji.name, animated: Boolean(emoji.animated) }));
}

/**
 * Delete emojis by name, or everything when `all` is set.
 *
 * An unknown name is reported instead of ignored: a typo must not look like a
 * successful delete.
 *
 * @returns {{removed:string[], missing:string[]}}
 */
async function deleteEmojis({ token, applicationId, names = [], all = false, fetch: fetchImpl }) {
  const live = await listEmojis({ token, applicationId, fetch: fetchImpl });
  const wanted = new Set(names.map((name) => String(name).toLowerCase()));
  const targets = all ? live : live.filter((emoji) => wanted.has(emoji.name.toLowerCase()));
  const missing = all ? [] : [...wanted].filter((name) => !live.some((emoji) => emoji.name.toLowerCase() === name));
  const call = fetchImpl || globalThis.fetch;
  const removed = [];
  for (const emoji of targets) {
    await request(call, `${API}/applications/${applicationId}/emojis/${emoji.id}`, {
      method: 'DELETE', headers: { authorization: `Bot ${token}` },
    });
    removed.push(emoji.name);
  }
  return { removed, missing };
}

module.exports = {
  API,
  MAX_EMOJI_BYTES,
  MAX_EMOJIS,
  deleteEmojis,
  emojiName,
  listEmojis,
  planSync,
  pngDataUrl,
  readPack,
  readZipEntries,
  syncEmojis,
};
