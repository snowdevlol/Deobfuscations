'use strict';

// The recovery command writes what the decoder produced, once. These tests pin
// that: exact bytes, a report that carries the digests, and a refusal to
// overwrite an earlier recovery.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const { main } = require('../../Luraph/recover_envelope');

function encodeBase85(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 4) {
    let value = 0;
    for (let j = 3; j >= 0; j--) value = value * 256 + (bytes[i + j] || 0);
    const digits = [];
    for (let j = 0; j < 5; j++) { digits.unshift(String.fromCharCode((value % 85) + 33)); value = Math.floor(value / 85); }
    out += digits.join('');
  }
  return out;
}

function envelope(vmBytes) {
  return `-- This file was protected using Luraph Obfuscator v14.7\nlocal chunk = [=[LPH$${encodeBase85(zlib.zstdCompressSync(vmBytes))}]=]\n`;
}

function quiet(fn) {
  const write = process.stdout.write;
  const chunks = [];
  process.stdout.write = (chunk) => { chunks.push(String(chunk)); return true; };
  try { fn(); } finally { process.stdout.write = write; }
  return chunks.join('');
}

test('the recovery command writes the decoder output unchanged', () => {
  const vm = Buffer.from('local function interpret(op) return op end return interpret\n');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luraph-recover-'));
  const input = path.join(dir, 'wrapper.lua');
  fs.writeFileSync(input, envelope(vm));
  const out = path.join(dir, 'out');
  let code;
  const printed = quiet(() => { code = main([input, out]); });
  assert.equal(code, 0);
  assert.match(printed, /LURAPH_MODE=partial_source_blob/);
  // One stream that reads like text is reported as data, not as a separate
  // interpreter, so no vm.luau is claimed.
  assert.equal(fs.existsSync(path.join(out, 'vm.luau')), false);
  assert.deepEqual(fs.readFileSync(path.join(out, 'data.bin')), vm);
  const report = fs.readFileSync(path.join(out, 'report.txt'), 'utf8');
  assert.match(report, /Luraph v14\.7: partial_source_blob/);
  assert.match(report, /static only: nothing was executed/);
  // A second run must not replace the evidence from the first.
  const again = quiet(() => { code = main([input, out]); });
  assert.match(again, /refusing to overwrite/);
  assert.deepEqual(fs.readFileSync(path.join(out, 'data.bin')), vm);
});

test('a file that is not an envelope is refused with a reason', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luraph-recover-'));
  const input = path.join(dir, 'plain.lua');
  fs.writeFileSync(input, 'print(1)\n');
  let code;
  const printed = quiet(() => { code = main([input, path.join(dir, 'out')]); });
  assert.equal(code, 3);
  assert.match(printed, /LURAPH_MODE=unsupported/);
  assert.match(printed, /no LPH block/);
});
