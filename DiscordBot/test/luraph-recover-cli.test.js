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

const crypto = require('node:crypto');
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

test('the committed recovery still matches its recorded digests', () => {
  // The pair is stored exactly as the decoder wrote it. If anyone reformats the
  // files, this fails instead of quietly changing what "unmodified" means.
  const folder = path.resolve(__dirname, '../../Luraph/attachments/verification');
  const pinned = [
    ['071ece4a4f154e4a.vm.luau', 68286, '20f1f13e09ef54cbceb5e49c5f6076be79cd5d27dd0a27aa78a231fa30b4567f'],
    ['071ece4a4f154e4a.data.bin', 102795, '41cc697fed3a411977fa74b5f77940848229398898979be92062b92e37bde7eb'],
  ];
  for (const [name, size, digest] of pinned) {
    const file = path.join(folder, name);
    if (!fs.existsSync(file)) continue;
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.length, size, `${name} size`);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), digest, `${name} digest`);
  }
  // The report must agree with the files it describes.
  const report = fs.readFileSync(path.join(folder, '071ece4a4f154e4a.report.txt'), 'utf8');
  assert.match(report, /vm\.luau: 68286 byte\(s\), sha256 20f1f13e/);
  assert.match(report, /data\.bin: 102795 byte\(s\), sha256 41cc697f/);
});
