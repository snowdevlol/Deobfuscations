// hey yall :3 (jesus loves u)
'use strict';
const fs = require('fs');
const path = require('path');
const { detectClyde, deobfuscateClyde } = require('./clyde_static_deob.js');

const args = process.argv.slice(2);
if (!args.length) {
  console.error('usage: clyde-deob <script.lua> [-o out.lua]');
  process.exit(2);
}

const src = args[0];
let dst = null;
for (let i = 1; i < args.length; i++) {
  if ((args[i] === '-o' || args[i] === '--out') && args[i + 1]) dst = args[++i];
}
if (!fs.existsSync(src)) {
  console.error('no such file: ' + src);
  process.exit(2);
}

const content = fs.readFileSync(src, 'utf8');
const det = detectClyde(content);
if (!det || !det.isClyde) {
  // Say *why* clearly. The previous one-liner was indistinguishable from a
  // crash, so a user feeding a decrypted-but-still-nested layer (a perfectly
  // valid Luau chunk produced by `.dump`) was told Clyde did not recognise the
  // file without being told what to do next.
  console.error('this does not look like Clyde output, so there is nothing here I know how to undo.');
  const head = content.slice(0, 2048);
  const markers = [];
  if (/\bGetService\s*\(/.test(head)) markers.push('Roblox GetService calls');
  if (/\blog(?:load|string)?\s*(?:=|\(|\bor\b)/.test(content.slice(-4096))) markers.push('a runtime loader (load/loadstring)');
  if (/[\w\d]_[\w\d]{2,}/.test(head)) markers.push('Luau digit separators');
  if (markers.length) {
    console.error('note: the input looks like ' + markers.join(', ') + '.');
    console.error('      If it came from `.dump`, it is an intermediate layer, not a Clyde build.');
    console.error('      Run `.dump` again on it to unwrap the next layer.');
  }
  process.exit(3);
}

const res = deobfuscateClyde(content);
if (!res.success) {
  const details = [det.mode, res.stage].filter(Boolean).join(', ');
  console.error('failed [' + details + ']: ' + res.error);
  if (res.decodedStrings && res.decodedStrings.length) {
    console.error('strings recovered before giving up:');
    for (const s of res.decodedStrings) console.error('  ' + JSON.stringify(s));
  }
  process.exit(1);
}

if (!dst) {
  const ext = path.extname(src);
  dst = src.slice(0, src.length - ext.length) + '.deob' + (ext || '.lua');
}
fs.writeFileSync(dst, res.output);
console.log('wrote ' + dst + ' (' + res.output.length + ' bytes, mode ' + (res.stats && res.stats.mode) + ')');
