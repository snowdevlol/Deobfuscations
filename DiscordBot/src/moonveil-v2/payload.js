'use strict';
// Extract the program a MoonVeil 2.x chunk carries.
//
// A 2.x chunk does not run Lua source: it builds its own bytecode at runtime
// (a string, assembled with `string.char`, `string.pack` and `table.concat`)
// and hands it to the machine it also carries. That bytecode *is* the program —
// it is the only form of it the file still holds, because the original text was
// compiled before the obfuscator ever saw it.
//
// This script reads the chunk, swaps the `getfenv()` it starts from for one
// whose `string` and `table` are instrumented, runs it under `luau`, and prints
// every string of 200 bytes or more the chunk assembles. On the 2.0.5 sample
// that is one blob of 1658 bytes, and its string table still spells `game`,
// `GetService`, `workspace`, `Enum`, `Font`, `Material`, `pcall`, `debug`.
//
// It is a reader, not a deobfuscator: what comes out is bytecode in the
// machine's own format, and turning that into source needs the opcode table
// read out of the machine's handlers.
//
// Usage: node moonveil-payload.js <chunk.lua> [--hex] [--out=file.bin]

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const sandbox = require('./luau-sandbox');

const ENV = `(function()
  local g = getfenv()
  local S0, C0 = g.string, g.table
  local s = {}
  for k, v in pairs(S0) do s[k] = v end
  local seen = {}
  local function dump(tag, str)
    if type(str) ~= "string" or #str < 200 then return end
    if seen[str] then return end
    seen[str] = true
    local hex = {}
    for i = 1, #str do hex[i] = S0.format("%02X", S0.byte(str, i)) end
    print("[[CAP " .. tag .. " len=" .. #str .. "]]")
    print(C0.concat(hex))
    print("[[END]]")
  end
  local wrapped = {}
  for k, v in pairs(s) do wrapped[k] = v end
  wrapped.char = function(...) local r = S0.char(...) dump("char", r) return r end
  wrapped.pack = function(...) local r = S0.pack(...) dump("pack", r) return r end
  wrapped.rep = function(...) local r = S0.rep(...) dump("rep", r) return r end
  local t = {}
  for k, v in pairs(C0) do t[k] = v end
  t.concat = function(x, ...) local r = C0.concat(x, ...) dump("concat", r) return r end
  return setmetatable({string = wrapped, table = t}, {__index = function(_, k) return g[k] end})
end)()`;

const luauOf = options => options.LUAU_BIN || process.env.LUAU_BIN || 'luau';

function extract(file, options = {}) {
  const source = fs.readFileSync(file, 'utf8');
  // 2.0.5-beta and 2.0.12-beta carry the compressed program as a base64
  // literal. Decode that evidence directly; do not run the submitted chunk just
  // to recover bytes it already contains. Other 2.x layouts keep the runtime path.
  if (/MoonVeil 2\.0\.(?:5|12)-beta\b/.test(source)) {
    try {
      const { decodePayload, payloadLiteral } = require('./opmap');
      const bytes = decodePayload(payloadLiteral(source));
      return { blobs: [{ from: 'literal', length: bytes.length, bytes }], stderr: '' };
    } catch {
      // A banner is not proof that this build carries a readable literal. Keep
      // the established instrumented route as the fallback when static reading
      // cannot establish the payload.
    }
  }
  // The 2.0.5 sample ships minified (`_=getfenv()`); anything the pass has
  // already laid out keeps the spaces.
  const anchor = /_ ?= ?getfenv\(\)/.exec(source);
  if (!anchor || source.split(anchor[0]).length !== 2) {
    throw new Error('this chunk does not start its machine from `_ = getfenv()`');
  }
  const probe = path.join(options.tmpDir || os.tmpdir(), `moonveil-payload-${process.pid}.lua`);
  // The chunk is the member's: it runs behind `luau-sandbox`, so the names that
  // leave this process are shadowed before its first line.
  fs.writeFileSync(probe, sandbox.wrap(source.replace(anchor[0], `_ = ${ENV}`)), { mode: 0o600 });
  try {
    const binary = luauOf(options);
    const run = spawnSync(binary, [probe], {
      encoding: 'utf8',
      timeout: options.timeoutMs || 120000,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (run.error) throw new Error(`could not run ${binary}: ${run.error.message}`);
    const out = run.stdout || '';
    const blobs = [];
    const pattern = /\[\[CAP (\w+) len=(\d+)\]\]\n([0-9A-F]+)\n/g;
    let match;
    while ((match = pattern.exec(out)) !== null) {
      blobs.push({ from: match[1], length: Number(match[2]), bytes: Buffer.from(match[3], 'hex') });
    }
    return { blobs, stderr: run.stderr || '' };
  } finally {
    fs.rmSync(probe, { force: true });
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node moonveil-payload.js <chunk.lua> [--hex] [--out=file.bin]');
    process.exit(2);
  }
  const out = args.find(arg => arg.startsWith('--out='));
  const { blobs } = extract(file);
  if (!blobs.length) {
    console.log('nothing assembled; the chunk may build its program another way');
    process.exit(1);
  }
  blobs.forEach((blob, index) => {
    console.log(`${index}: ${blob.length} bytes from ${blob.from}`);
    if (out) {
      const target = blobs.length === 1 ? out.slice('--out='.length) : `${out.slice('--out='.length)}.${index}`;
      fs.writeFileSync(target, blob.bytes);
      console.log(`   written to ${target}`);
    }
    if (args.includes('--hex')) console.log(blob.bytes.toString('hex').replace(/(.{64})/g, '$1\n'));
    else {
      const text = blob.bytes.toString('latin1').match(/[\x20-\x7e]{4,}/g) || [];
      console.log(`   printable runs: ${text.slice(0, 24).join(' · ')}`);
    }
  });
}

module.exports = { extract, ENV };
