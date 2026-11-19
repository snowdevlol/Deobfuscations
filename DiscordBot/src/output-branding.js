'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const BANNER = '-- This File Deobfuscation By Arena Devs,';
// Only source-producing deobfuscators are branded. Raw downloads, format/rename,
// JSON traces, behavioral dumps and non-source diagnostics are not source.
const ENGINES = new Set(['hercules','goofy','luast','ironveil','f77','clyde','moonsec','moonsecv2','wearedevs','luaobfuscator','rbxlol','decomplier']);
const COMMON = new Set([
  '-- deobfuscated by Arena Deobfuscations',
  '-- deobfuscated by Arena Deobfuscations (Hercules)',
  '-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)',
  '-- Arena Deobfuscation',
  '-- By Arena Deobfuscations',
  '-- Restored by Arena Deobfuscation',
  '-- Restored with f77-decompiler | Full credits: Arena Deobfuscations',
]);
const GOOFY = new Set([
  '-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.',
  '-- Heuristic payload view: a matched guard bundle, including calls and early returns, was removed.',
  '-- This can change errors, side effects and execution paths; the original output is the authoritative reference.',
  '-- Adjacent single-use call results were inlined; scope, stack traces and debug observations may differ.',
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
  let branded = Buffer.from(brandSource(source, engine), encoding);
  if (rawBom) branded = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), branded]);
  if (branded.length > maxBytes) throw Object.assign(new Error('branded output exceeded limit'), {code:'OUTPUT_LIMIT'});
  const target = path.join(directory, `arena-delivery-${index}.lua`);
  await fs.writeFile(target, branded, {mode:0o600});
  return {...item, path: target};
}
module.exports={BANNER,ENGINES,brandSource,prepareSourceAttachment};
