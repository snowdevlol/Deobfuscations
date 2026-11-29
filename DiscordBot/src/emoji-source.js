'use strict';

/**
 * Where a pack comes from when it cannot be attached.
 *
 * Three shapes are enough for a public or private GitHub repository:
 *   - a folder link   `https://github.com/<owner>/<repo>/tree/<ref>/<path>`
 *   - a branch archive `https://github.com/<owner>/<repo>/archive/refs/heads/<branch>.zip`
 *   - a single archive or image URL
 *
 * Only those hosts are contacted, the response is size-capped, and a pack that
 * ships several sizes is reduced to one folder instead of uploading all of them
 * under the same names.
 */

const { readPack, readZipEntries, MAX_EMOJI_BYTES } = require('./emoji-pack');

const HOSTS = [
  /^github\.com$/i,
  /^api\.github\.com$/i,
  /^raw\.githubusercontent\.com$/i,
  /^codeload\.github\.com$/i,
  /^objects\.githubusercontent\.com$/i,
];

const IMAGE = /\.(png|jpe?g|gif|webp)$/i;
/** The size Discord charges for, chosen when a pack offers several. */
const PREFERRED_FOLDERS = ['128', 'emoji', 'emojis', 'icons'];

function hostAllowed(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' && HOSTS.some((pattern) => pattern.test(url.hostname));
  } catch {
    return false;
  }
}

/** `https://github.com/o/r/tree/main/icons/512` → its parts. */
function parseTreeUrl(value) {
  let url;
  try { url = new URL(String(value)); } catch { return null; }
  if (url.hostname.toLowerCase() !== 'github.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  const kind = parts[2];
  if (kind !== 'tree' && kind !== 'blob') return null;
  const ref = parts[3];
  if (!ref) return null;
  return { owner, repo, ref, path: parts.slice(4).join('/'), kind, file: kind === 'blob' ? parts.slice(4).join('/') : null };
}

function authHeaders(token) {
  const headers = { 'user-agent': 'deobfuscations-bot' };
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

async function body(fetchImpl, url, { token, maxBytes, raw = false }) {
  const headers = authHeaders(token);
  // The contents API answers JSON by default; the raw media type answers bytes.
  if (raw) headers.accept = 'application/vnd.github.raw';
  const response = await fetchImpl(url, { headers, redirect: 'follow' });
  if (!response.ok) {
    throw Object.assign(new Error(`GitHub answered ${response.status} for ${new URL(url).pathname}`), { code: 'EMOJI_SOURCE_HTTP' });
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > maxBytes) {
    throw Object.assign(new Error('The pack is over the size limit.'), { code: 'EMOJI_PACK_TOO_BIG' });
  }
  return buffer;
}

/**
 * Group archive entries by folder and pick one.
 *
 * A pack that ships `512/` and `128/` must not upload both: the names collide
 * and the last one wins. The smallest complete set is preferred, then a folder
 * with a size in its name.
 */
function chooseFolder(entries) {
  const groups = new Map();
  for (const entry of entries) {
    if (entry.name.endsWith('/') || !IMAGE.test(entry.name)) continue;
    const segments = entry.name.split('/');
    const folder = segments.length > 1 ? segments[segments.length - 2] : '';
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(entry);
  }
  const candidates = [...groups.entries()].filter(([, list]) => list.length);
  if (!candidates.length) return { entries: [], folder: null };
  if (candidates.length === 1) return { entries: candidates[0][1], folder: candidates[0][0] };

  const fits = (list) => list.every((entry) => entry.data.length <= MAX_EMOJI_BYTES);
  const score = ([folder, list]) => {
    const preference = PREFERRED_FOLDERS.indexOf(folder.toLowerCase());
    return [fits(list) ? 0 : 1, preference < 0 ? PREFERRED_FOLDERS.length : preference, -list.length];
  };
  const best = candidates.sort((a, b) => {
    const left = score(a);
    const right = score(b);
    for (let index = 0; index < left.length; index += 1) {
      if (left[index] !== right[index]) return left[index] - right[index];
    }
    return 0;
  })[0];
  return { entries: best[1], folder: best[0] };
}

/**
 * Download a pack.
 *
 * @param {{url:string, folder?:string, token?:string, maxBytes:number, fetch?:Function, prefix?:string}} options
 * @returns {Promise<{pack:object[], folder:string|null, entries:number}>}
 */
async function fetchPack(options) {
  const { url, maxBytes, prefix = '' } = options;
  const fetchImpl = options.fetch || globalThis.fetch;
  if (!hostAllowed(url)) {
    throw Object.assign(new Error('Only https links on GitHub are supported.'), { code: 'EMOJI_SOURCE_URL' });
  }
  const wanted = String(options.folder || '').trim();

  const tree = parseTreeUrl(url);
  if (tree && tree.kind === 'tree') {
    // A folder link: the contents API names the files, the raw host serves them.
    const api = `https://api.github.com/repos/${tree.owner}/${tree.repo}/contents/${encodeURI(tree.path)}?ref=${encodeURIComponent(tree.ref)}`;
    const listing = JSON.parse((await body(fetchImpl, api, { token: options.token, maxBytes })).toString('utf8'));
    const files = (Array.isArray(listing) ? listing : []).filter((item) => item.type === 'file' && IMAGE.test(item.name));
    if (!files.length) {
      throw Object.assign(new Error('That GitHub folder has no images.'), { code: 'EMOJI_SOURCE_EMPTY' });
    }
    const images = [];
    for (const file of files) {
      if (Number(file.size) > MAX_EMOJI_BYTES) continue;
      // The contents API serves the bytes too, so a private repository needs no
      // second host and no `download_url` that skips the token.
      const bytes = await body(fetchImpl, `https://api.github.com/repos/${tree.owner}/${tree.repo}/contents/${encodeURI(file.path)}?ref=${encodeURIComponent(tree.ref)}`,
        { token: options.token, maxBytes: MAX_EMOJI_BYTES + 1024, raw: true });
      images.push({ name: file.name, data: bytes });
    }
    const built = buildMatch(images);
    return { pack: built.pack, folder: tree.path || tree.repo, entries: files.length };
  }

  if (tree && tree.kind === 'blob') {
    throw Object.assign(new Error('That link is a file, not a folder or an archive.'), { code: 'EMOJI_SOURCE_URL' });
  }

  const bytes = await body(fetchImpl, url, { token: options.token, maxBytes });
  const entries = readZipEntries(bytes);
  if (!entries) {
    // A single image is a valid one-emoji pack.
    const pack = readPack(bytes, { prefix, folder: '' });
    if (!pack.length) throw Object.assign(new Error('That link is not a zip or an image.'), { code: 'EMOJI_SOURCE_FORMAT' });
    return { pack, folder: null, entries: 1 };
  }
  if (wanted) {
    const pack = readPack(bytes, { prefix, folder: wanted });
    return { pack, folder: wanted, entries: entries.length };
  }
  const chosen = chooseFolder(entries);
  if (!chosen.entries.length) {
    throw Object.assign(new Error('That archive has no images in a folder.'), { code: 'EMOJI_SOURCE_EMPTY' });
  }
  const rebuilt = rebuildZip(chosen.entries);
  return { pack: readPack(rebuilt, { prefix }), folder: chosen.folder, entries: entries.length };
}

/** Turn name/bytes pairs into the same shape `readPack` returns. */
function buildMatch(images) {
  const { emojiName } = require('./emoji-pack');
  const pack = [];
  const skipped = [];
  for (const image of images) {
    if (image.data.length > MAX_EMOJI_BYTES) {
      skipped.push({ file: image.name, reason: 'over 256 KB' });
      continue;
    }
    const name = emojiName(image.name);
    if (!/^[a-z0-9_]{2,32}$/.test(name)) {
      skipped.push({ file: image.name, reason: `name "${name}" is not 2–32 word characters` });
      continue;
    }
    pack.push({ name, data: image.data, file: image.name });
  }
  Object.defineProperty(pack, 'skipped', { value: skipped, enumerable: false });
  return { pack, entries: images.length };
}

/**
 * Re-pack the chosen entries so the existing reader sees exactly one folder.
 * Only the zip writer is needed here, and stored entries are enough: PNGs are
 * already compressed, so the uploader gets byte-identical images.
 */
function rebuildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(entry.data.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, entry.data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(entry.data.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + entry.data.length;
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

module.exports = { HOSTS, chooseFolder, fetchPack, hostAllowed, parseTreeUrl, rebuildZip };
