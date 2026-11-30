'use strict';
// MoonVeil 2.x devirtualiser — first pass.
//
// `moonveil-payload.js` gets the blob out; this reads what is in it. The blob
// is the program in the machine's own serialisation, and that serialisation is
// visible in the bytes themselves:
//
//   02 <len> <bytes>          a string — 24 of them, and they are the program's
//                             own names: game, GetService, workspace, Enum,
//                             Font, Material, pcall, debug, type, userdata
//   everything else           the code
//
// What is *not* settled yet is how those code bytes group into tokens. The
// machine hands the VM 754 pieces — some one byte, some three, some twenty — so
// a piece is not a byte and an instruction is not simply four of them. That
// grouping has to come out of the loader, and until it does this pass prints the
// string table and a hexdump and claims nothing about opcodes: a listing that
// guessed at `06` and called it a call would be worse than none.
//
// Usage: node moonveil-devirt.js <payload.bin> [--json]

const fs = require('fs');

const TAG_STRING = 0x02;
const SALT = /^[a-zA-Z]_[A-Za-z0-9]{15,}$/;

const printable = bytes => bytes.every(byte => byte >= 0x20 && byte < 0x7f);

/**
 * Split the blob the way its own bytes spell it: strings where a string is
 * declared, one byte of code everywhere else.
 */
function recordsOf(payload) {
  const records = [];
  let offset = 0;
  while (offset < payload.length) {
    const byte = payload[offset];
    if (byte === TAG_STRING && offset + 1 < payload.length) {
      const length = payload[offset + 1];
      const start = offset + 2;
      if (length > 0 && start + length <= payload.length) {
        const text = payload.subarray(start, start + length);
        if (printable(text)) {
          records.push({ kind: 'string', offset, text: text.toString('latin1'), length });
          offset = start + length;
          continue;
        }
      }
    }
    records.push({ kind: 'byte', offset, value: byte });
    offset += 1;
  }
  return records;
}

/** The strings in load order, with the marker the build puts beside a global. */
const stringsOf = records => records.filter(record => record.kind === 'string');

function describeString(text) {
  if (SALT.test(text)) return { text, role: 'salt' };
  return { text, role: 'name' };
}

/** A hexdump of the code region, with strings spelled out where they sit. */
function listing(payload, records) {
  const lines = [];
  const byOffset = new Map(stringsOf(records).map(record => [record.offset, record]));
  for (let offset = 0; offset < payload.length; offset += 16) {
    const slice = payload.subarray(offset, offset + 16);
    const hex = [...slice].map(byte => byte.toString(16).padStart(2, '0')).join(' ');
    const ascii = [...slice].map(byte => (byte >= 0x20 && byte < 0x7f ? String.fromCharCode(byte) : '.')).join('');
    let note = '';
    const record = byOffset.get(offset);
    if (record) note = `  ; "${record.text}"`;
    else {
      const inside = stringsOf(records).find(other => offset > other.offset && offset < other.offset + other.length + 2);
      if (inside) note = `  · "${inside.text}"`;
    }
    lines.push(`${offset.toString(16).padStart(4, '0')}  ${hex.padEnd(47)}  ${ascii}${note}`);
  }
  return lines.join('\n');
}

/** How often each byte starts a code record — the first hint at the opcodes. */
function histogram(records) {
  const counts = new Map();
  for (const record of records) {
    if (record.kind !== 'byte') continue;
    counts.set(record.value, (counts.get(record.value) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function analyze(payload) {
  const records = recordsOf(payload);
  const strings = stringsOf(records).map(record => ({ ...describeString(record.text), offset: record.offset }));
  return {
    bytes: payload.length,
    records: records.length,
    code: records.filter(record => record.kind === 'byte').length,
    strings,
    histogram: histogram(records),
  };
}

if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node moonveil-devirt.js <payload.bin> [--json] [--dump]');
    process.exit(2);
  }
  const payload = fs.readFileSync(file);
  const report = analyze(payload);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`payload ${report.bytes} bytes → ${report.strings.length} strings, ${report.code} other bytes`);
    console.log('the machine hands this to its VM in 754 pieces; how those group into instructions is the open question');
    console.log('strings, in load order:');
    for (const entry of report.strings) console.log(`  @${entry.offset.toString(16).padStart(4, '0')}  ${entry.role.padEnd(4)}  ${JSON.stringify(entry.text)}`);
    console.log('code bytes by value (top 20):');
    console.log('  ' + report.histogram.slice(0, 20).map(([value, count]) => `${value.toString(16).padStart(2, '0')}:${count}`).join(' '));
    if (process.argv.includes('--dump')) console.log(listing(payload, recordsOf(payload)));
  }
}

module.exports = { recordsOf, stringsOf, analyze, listing, describeString };
