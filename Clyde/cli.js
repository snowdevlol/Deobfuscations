// hey yall :3 (jesus loves u)
'use strict';
const fs = require('fs');
const path = require('path');
const { detectClyde, deobfuscateClyde } = require('./clyde_static_deob.js');
const { reviewLift } = require('./clyde/review.js');
const { restoreClydeOutput } = require('./clyde/postprocess.js');

const args = process.argv.slice(2);
if (!args.length) {
  console.error('usage: clyde-deob <script.lua> [-o out.lua] [--no-restore]');
  process.exit(2);
}

const src = args[0];
let dst = null;
let restore = true;
for (let i = 1; i < args.length; i++) {
  if ((args[i] === '-o' || args[i] === '--out') && args[i + 1]) dst = args[++i];
  else if (args[i] === '--no-restore') restore = false;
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
// Review the unmodified lift first, while generated names still identify the
// VM's temporary values. The standalone restorer remains a separate stage and
// cannot reconstruct values or transitions that were already lost here.
const review = reviewLift(res.output);
if ((res.recovered?.leakedStack > 0 || res.recovered?.missingStack > 0) && !review.codes.includes('stack')) review.codes.push('stack');
const reviewCodes = review.codes.length ? review.codes : ['ok'];
console.log('CLYDE_REVIEW_V1:' + reviewCodes.join(','));
const descriptions = {
  stack: 'Recovered VM stack placeholders may not preserve values.',
  undefined: 'Generated identifiers appear to refer to undefined globals.',
  uninitialized: 'Generated locals may be read without a recovered assignment.',
  stalled: 'A generated dispatcher appears to be stuck in an empty branch.',
  unavailable: 'The raw lift could not be reviewed; correctness is unknown.',
};
for (const code of review.codes) console.error('Clyde review warning: ' + descriptions[code]);
const restored = restore ? restoreClydeOutput(res.output) : null;
const output = restored ? restored.output : res.output;
fs.writeFileSync(dst, output);
if (restored && !restored.applied) console.error('Clyde restorer skipped: ' + restored.reason + '; keeping the original lift.');
else if (restored) {
  console.log('Clyde restorer: ' + restored.mode + (restored.renamed || restored.removed
    ? ` (${restored.renamed || 0} inferred names, ${restored.removed || 0} unused VM functions removed)` : ''));
}
console.log('wrote ' + dst + ' (' + Buffer.byteLength(output, 'utf8') + ' bytes, mode ' + (res.stats && res.stats.mode) + ')');
