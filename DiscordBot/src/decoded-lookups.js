'use strict';

/**
 * Static recovery of the global names a virtualised script looks up.
 *
 * Obfuscators that virtualise a payload rarely store the names it needs as
 * plain strings. They store byte arrays and rebuild each name at run time with
 * a small helper shaped like:
 *
 *   local D=function(c) local s=char() for i=1,#c do
 *     s=s..char(bxor(c[i],KEY,((i-1)*STRIDE+OFFSET)%256)) end return s end
 *
 *   local f = env[D({245,213,...})]
 *
 * When the VM aborts early - which is exactly what a protected sample does -
 * those names are still recoverable, because the key only ever reaches
 * string.char, so only its low byte matters. That makes it solvable by trying
 * all 256 values and keeping the one that produces identifier-shaped names.
 *
 * This reads the source only. Nothing here executes the target.
 */

/**
 * Names that a Luau or Roblox payload plausibly looks up.
 *
 * A wrong key can still produce identifier-shaped text, so shape alone is not
 * enough to identify the key. Recognising a real API name breaks that tie; the
 * list is a tie-break only and never decides whether decoding succeeded.
 */
const KNOWN_NAMES = new Set([
  'assert', 'error', 'ipairs', 'next', 'pairs', 'pcall', 'xpcall', 'select',
  'tonumber', 'tostring', 'type', 'typeof', 'unpack', 'rawequal', 'rawget',
  'rawset', 'getmetatable', 'setmetatable', 'getfenv', 'setfenv', 'require',
  'loadstring', 'load', 'collectgarbage', 'newproxy', 'print', 'warn',
  'string', 'table', 'math', 'os', 'coroutine', 'debug', 'utf8', 'bit32',
  'buffer', 'vector', 'task', 'wait', 'spawn', 'delay', 'script', 'game',
  'workspace', 'Instance', 'Vector2', 'Vector3', 'CFrame', 'Color3',
  'BrickColor', 'UDim', 'UDim2', 'Random', 'Number', 'NextInteger',
  'NextNumber', 'Magnitude', 'Unit', 'Dot', 'Cross', 'Position', 'Parent',
  'Name', 'ClassName', 'FindFirstChild', 'WaitForChild', 'GetChildren',
  'GetDescendants', 'IsA', 'Destroy', 'Clone', 'Humanoid', 'Character',
  'LocalPlayer', 'Players', 'ReplicatedStorage', 'RunService', 'Heartbeat',
  'RenderStepped', '_G', '_VERSION', 'new', 'palette', 'Color', 'Size',
]);

const MAX_ARRAY_BYTES = 512;

/** Printable Lua identifier, the only shape a global lookup can legitimately take. */
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

function byteArray(text) {
  const parts = text.split(',');
  if (!parts.length || parts.length > MAX_ARRAY_BYTES) return null;
  const values = [];
  for (const part of parts) {
    const value = Number(part.trim());
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    values.push(value);
  }
  return values;
}

function decodeName(bytes, key, stride, offset) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += String.fromCharCode((bytes[i] ^ key ^ (((i * stride + offset) % 256))) & 0xff);
  }
  return out;
}

/**
 * Locate the decoder helper: its bound name, the stride and offset it uses.
 * The shape is read from the source, never assumed.
 */
function findDecoder(source) {
  const formula = /\(\s*\(?\s*i\s*-\s*1\s*\)?\s*\*\s*(\d{1,4})\s*\+\s*(\d{1,4})\s*\)\s*%\s*256/.exec(source);
  if (!formula) return null;
  const stride = Number(formula[1]);
  const offset = Number(formula[2]);
  // The helper is the function bound closest before the formula. Scanning back
  // for the last assignment is safer than matching the whole (arbitrarily long)
  // function head, which contains nested calls and parenthesised expressions.
  const before = source.slice(Math.max(0, formula.index - 400), formula.index);
  let name = null;
  let param = null;
  for (const bound of before.matchAll(/([A-Za-z_]\w*)\s*=\s*function\s*\(\s*([A-Za-z_]\w*)\s*\)/g)) {
    name = bound[1];
    param = bound[2];
  }
  if (!name) return null;
  // The array must be the helper's own parameter, otherwise this is not the
  // decode helper but some unrelated function that happens to use the same
  // arithmetic.
  if (!new RegExp(`\\b${param.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\[`).test(before.slice(-160))) return null;
  return { name, stride, offset };
}

/**
 * @returns {null | {key:number, stride:number, offset:number, names:string[], lookups:number}}
 */
function decodeGlobalLookups(source) {
  if (typeof source !== 'string' || !source.includes('string')) return null;
  const decoder = findDecoder(source);
  if (!decoder) return null;

  const escaped = decoder.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const call = new RegExp(`\\b${escaped}\\s*\\(\\s*\\{(\\d{1,3}(?:\\s*,\\s*\\d{1,3})*)\\}\\s*\\)`, 'g');
  const arrays = [];
  for (const match of source.matchAll(call)) {
    const bytes = byteArray(match[1].replace(/\s+/g, ''));
    if (bytes) arrays.push(bytes);
  }
  if (!arrays.length) return null;

  // The key only reaches string.char, so only its low byte can matter, which
  // makes all 256 values worth trying. Requiring every lookup to decode to an
  // identifier already eliminates almost every candidate; the survivors are
  // separated by whether the result contains names a payload would actually
  // look up, because a wrong key can still spell plausible-looking text.
  const nameFor = (bytes, key) => decodeName(bytes, key, decoder.stride, decoder.offset);
  const candidates = [];
  for (let key = 0; key < 256; key += 1) {
    const decoded = arrays.map((bytes) => nameFor(bytes, key));
    if (!decoded.every((name) => IDENTIFIER.test(name))) continue;
    const unique = [...new Set(decoded)];
    const recognised = unique.filter((name) => KNOWN_NAMES.has(name)).length;
    candidates.push({ key, recognised, allRecognised: recognised === unique.length });
  }
  if (!candidates.length) return null;
  const strongest = candidates.filter((candidate) => candidate.allRecognised);
  const pool = strongest.length ? strongest : candidates;
  if (pool.length > 1) {
    const top = Math.max(...pool.map((candidate) => candidate.recognised));
    const winners = pool.filter((candidate) => candidate.recognised === top);
    // Two keys that look equally plausible means the layout is not understood.
    // Reporting either one would be a guess presented as evidence.
    if (winners.length !== 1) return null;
    candidates.length = 0;
    candidates.push(winners[0]);
  }
  const chosen = pool[0] || candidates[0];

  const names = [];
  for (const bytes of arrays) {
    const name = nameFor(bytes, chosen.key);
    if (!names.includes(name)) names.push(name);
  }
  return { key: chosen.key, stride: decoder.stride, offset: decoder.offset, names, lookups: arrays.length };
}

/**
 * Render the recovered names as Lua data, in the same shape as the other
 * `.dump` findings. The key is reported because a caller may want to decode
 * further arrays of the same sample.
 */
function renderLookups(lookups) {
  const quote = (value) => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  const lines = [];
  lines.push('-- Global names recovered from the virtualised payload by decoding its');
  lines.push('-- byte arrays statically. These are names the payload looks up, not code.');
  lines.push('');
  lines.push('local globals = {}');
  lines.push(`globals.key = ${lookups.key}`);
  lines.push(`globals.stride = ${lookups.stride}`);
  lines.push(`globals.offset = ${lookups.offset}`);
  lines.push(`globals.lookups = ${lookups.lookups}`);
  lines.push('globals.names = {');
  for (const name of lookups.names) lines.push(`  ${quote(name)},`);
  lines.push('}');
  lines.push('');
  lines.push('return globals');
  lines.push('');
  return lines.join('\n');
}

module.exports = { decodeGlobalLookups, decodeName, findDecoder, renderLookups };
