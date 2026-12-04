'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { foldStringTables } = require('./strings-table-fold');
// Every source file the bot hands back opens with this one plain line.
const BANNER = '-- This File Deobfuscation With Arena Devs.';
// Only source-producing deobfuscators are branded. Raw downloads, format/rename,
// JSON traces, behavioral dumps and non-source diagnostics are not source.
// Every engine that hands back Lua/Luau source, whatever its output extension
// says (the extension check below keeps .txt/.json reports out). Formatting and
// renaming are not reconstruction, and behavioural dumps are not source, so
// those stay unbranded.
const ENGINES = new Set([
  'ironbrew2','hercules','goofy','goofyv14','luast','ironveil','f77','clyde','moonsec','moonsecv2','wearedevs',
  'luaobfuscator','rbxlol','decomplier','mnv','mnv2','eat','luraph','psu','phs1xo','xhider','exfuscator',
  'exfenv','25ms','wynfuscate','obscura','luau-bytecode','luac',
]);
const COMMON = new Set([
  '-- This File Deobfuscation By Arena Devs,',
  '-- deobfuscated by Arena Deobfuscations',
  '-- deobfuscated by Arena Deobfuscations (Hercules)',
  '-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)',
  '-- Arena Deobfuscation',
  '-- By Arena Deobfuscations',
  '-- Restored by Arena Deobfuscation',
  '-- Restored with f77-decompiler | Full credits: Arena Deobfuscations',
  '-- This File Deobfuscation With Arena Devs',
  '-- This File Deobfuscation With Arena Devs.',
  '-- This File Deobfuscation By Arena Devs,',
]);
const GOOFY = new Set([
  '-- Arena Goofy v11 reconstructed source; behavior not verified.',
]);
const LUAST = new Set([
  '-- Luast source-level decompilation; control flow is partially reconstructed, behavior is unverified.',
  '-- Hash folding may assume standard type, buffer and bit32 globals.',
]);

function brandSource(source, engine) {
  // Preserve a leading BOM, shebang and Luau mode directives at the start;
  // never erase arbitrary comments, inline diagnostics, or third-party credit.
  let prefix = '';
  if (source.startsWith('\ufeff')) { prefix = '\ufeff'; source = source.slice(1); }
  const shebang = /^#![^\r\n]*(?:\r\n|\n|\r|$)/.exec(source);
  if (shebang) { prefix += shebang[0]; source = source.slice(shebang[0].length); }
  const directives = /^(?:--![^\r\n]*(?:\r\n|\n|\r|$))*/.exec(source)[0];
  if (directives) { prefix += directives; source = source.slice(directives.length); }
  // Re-delivering a file the bot already branded must not stack a second
  // banner on top of the first.
  if (source.startsWith(BANNER)) source = source.slice(BANNER.length).replace(/^(?:[ \t]*(?:\r\n|\n|\r))+/, '');
  // Only recognized, leading tool-generated lines are removed; no block
  // comments or payload text are interpreted as boilerplate.
  const allowed = new Set(COMMON);
  if (engine === 'goofy' || engine === 'decomplier') for (const line of GOOFY) allowed.add(line);
  if (engine === 'luast' || engine === 'decomplier') for (const line of LUAST) allowed.add(line);
  allowed.add(BANNER);
  let position = 0, removed = false;
  for (;;) {
    const match = /^([^\r\n]*)(?:\r\n|\n|\r|$)/.exec(source.slice(position));
    if (!match || !match[0].length) break;
    const line = match[1];
    if (allowed.has(line.trim())) { position += match[0].length; removed = true; continue; }
    if (removed && !line.trim()) { position += match[0].length; continue; }
    break;
  }
  if (removed) source = source.slice(position);
  if (prefix && !/[\r\n]$/.test(prefix)) prefix += '\n';
  return prefix + BANNER + '\n\n' + source;
}

async function prepareSourceAttachment(item, engine, directory, index, maxBytes) {
  if (!ENGINES.has(engine) || !/\.(?:lua|luau)$/i.test(item.name)) return item;
  const stat = await fs.lstat(item.path);
  if (!stat.isFile() || !stat.size || stat.size > maxBytes) return item;
  const data = await fs.readFile(item.path);
  let source, encoding = 'utf8', rawBom = false;
  try { source = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(data); }
  catch {
    rawBom = data.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]));
    source = (rawBom ? data.subarray(3) : data).toString('latin1');
    encoding = 'latin1';
  }
  if (source.includes('\0')) return item;
  // A chunk that looks its strings up in a table it builds is carrying them, not
  // hiding them: `get(58383)` is the value the table already holds. The fold is
  // offered here because this is where every source engine's file passes; it
  // only applies when every key is present and the result still parses, and a
  // file it does not change is delivered exactly as it came.
  const folded = foldStringTables(source, { maxBytes: 4 * 1024 * 1024 });
  if (folded.changed) source = folded.source;
  let branded = Buffer.from(brandSource(source, engine), encoding);
  if (rawBom) branded = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), branded]);
  if (branded.length > maxBytes) throw Object.assign(new Error('branded output exceeded limit'), {code:'OUTPUT_LIMIT'});
  const target = path.join(directory, `arena-delivery-${index}.lua`);
  await fs.writeFile(target, branded, {mode:0o600});
  return {...item, path: target};
}
/** True when the file already opens with a banner this module wrote. */
function isBranded(source) {
  let text = String(source ?? '');
  if (text.startsWith('\ufeff')) text = text.slice(1);
  text = text.replace(/^#![^\r\n]*(?:\r\n|\n|\r|$)/, '')
    .replace(/^(?:--![^\r\n]*(?:\r\n|\n|\r|$))/, '');
  if (text.startsWith(BANNER)) return true;
  const first = /^([^\r\n]*)/.exec(text);
  return Boolean(first && COMMON.has(first[1].trim()));
}

module.exports={BANNER,ENGINES,brandSource,isBranded,prepareSourceAttachment};
