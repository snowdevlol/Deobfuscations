'use strict';

// Takes the comments out of any Lua / Luau file, leaving every other byte alone.
//
//   node scripts/lua-comments.js file.lua --out clean.lua
//   node scripts/lua-comments.js file.lua --keep-banner --stats
//
// `--keep-banner` keeps the leading comment block, which is what names the
// obfuscator a file came from; without it the file is only code. A `--` inside a
// string or a long string is not a comment and is never removed.
const fs = require('node:fs');

const { stripComments } = require('../src/lua-comments');

const MAX_INPUT_BYTES = 32 * 1024 * 1024;

function usage() {
  return 'usage: node scripts/lua-comments.js <file.lua> [--out FILE] [--keep-banner] [--stats] [--check]';
}

async function main(argv) {
  const args = argv.slice(2);
  let input = null;
  let out = null;
  let keepBanner = false;
  let showStats = false;
  let check = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--out') { out = args[index + 1] || null; index += 1; }
    else if (arg === '--keep-banner') keepBanner = true;
    else if (arg === '--stats') showStats = true;
    else if (arg === '--check') check = true;
    else if (arg === '--help' || arg === '-h') { console.log(usage()); return 0; }
    else if (!arg.startsWith('-') && !input) input = arg;
    else { console.error(usage()); return 2; }
  }
  if (!input) { console.error(usage()); return 2; }

  let source;
  try {
    const stat = fs.statSync(input);
    if (stat.size > MAX_INPUT_BYTES) { console.error(`input is ${stat.size} bytes, over the limit`); return 2; }
    source = fs.readFileSync(input, 'utf8');
  } catch (error) {
    console.error(`could not read ${input}: ${error.message}`);
    return 2;
  }

  const result = stripComments(source, { keepBanner });

  if (check) {
    const { compileLuau } = require('../src/polsec-compile');
    const verdict = await compileLuau(result.text);
    console.log(verdict.ok ? 'luau: the compiler accepts the result'
      : `luau: ${verdict.count} error(s): ${verdict.errors.slice(0, 3).join(' | ')}`);
    if (!verdict.ok) return 1;
  }

  if (out) {
    fs.writeFileSync(out, result.text, { mode: 0o600 });
    console.log(`wrote ${out} (${result.stats.comments} comment(s) removed, `
      + `${result.stats.bytesBefore} -> ${result.stats.bytesAfter} bytes, `
      + `${result.stats.linesBefore} -> ${result.stats.linesAfter} lines`
      + (result.stats.bannerKept ? ', banner kept' : '') + ')');
  } else {
    process.stdout.write(result.text);
  }

  if (showStats) console.log(JSON.stringify(result.stats, null, 2));
  return 0;
}

if (require.main === module) {
  main(process.argv).then(code => { process.exitCode = code; }, error => {
    console.error(error && error.message ? error.message : String(error));
    process.exitCode = 1;
  });
}

module.exports = { main };
