'use strict';

// A v7–v11.5 style file decodes its own text and hands it to loadstring. The
// capture command must return exactly that text, and must not run it.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { main } = require('../../Luraph/capture_loadstring');

const PROTECTED = String.raw`-- This file was generated using Luraph Obfuscator v9.2 by memcorrupt.
local key = 7
local encoded = {}
for index = 1, #PAYLOAD do encoded[index] = string.char(bit32.bxor(string.byte(PAYLOAD, index), key)) end
return loadstring(table.concat(encoded))()`;

// "local marker = 'captured-not-executed'" XOR 7, built at test time so the
// fixture stays readable.
function encode(text, key) {
  let out = '';
  for (const byte of Buffer.from(text, 'latin1')) out += String.fromCharCode(byte ^ key);
  return out;
}

const INNER = "local marker = 'captured-not-executed' print(marker)";

function fixture(dir) {
  // Hex escapes for every byte: a decimal escape would swallow a following
  // digit and quietly shorten the payload.
  let payload = '';
  for (const byte of Buffer.from(encode(INNER, 7), 'latin1')) payload += '\\x' + byte.toString(16).padStart(2, '0');
  const file = path.join(dir, 'protected.lua');
  fs.writeFileSync(file, `local PAYLOAD = "${payload}"\n${PROTECTED}\n`);
  return file;
}

function quiet(fn) {
  const write = process.stdout.write;
  const chunks = [];
  process.stdout.write = (chunk) => { chunks.push(String(chunk)); return true; };
  try { return { value: fn(), printed: chunks.join('') }; }
  finally { process.stdout.write = write; }
}

test('the capture writes the chunk the file was about to run, and does not run it', { timeout: 60000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luraph-capture-'));
  const input = fixture(dir);
  const output = path.join(dir, 'out.luau');
  const { value: code, printed } = quiet(() => main([input, output]));
  assert.equal(code, 0, printed);
  assert.equal(fs.readFileSync(output, 'utf8'), INNER);
  assert.match(printed, /captured 1 chunk\(s\)/);
  // A second run must not replace the captured evidence.
  const again = quiet(() => main([input, output]));
  assert.equal(again.value, 5);
  assert.match(again.printed, /refusing to overwrite/);
});

test('a file that never calls loadstring is reported, not invented', { timeout: 60000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luraph-capture-'));
  const input = path.join(dir, 'plain.lua');
  fs.writeFileSync(input, 'local x = 1\n');
  const { value: code, printed } = quiet(() => main([input, path.join(dir, 'out.luau')]));
  assert.equal(code, 0, printed);
  assert.match(printed, /captured 0 chunk\(s\)/);
  assert.equal(fs.existsSync(path.join(dir, 'out.luau')), false);
});
