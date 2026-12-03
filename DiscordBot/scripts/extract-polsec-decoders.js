'use strict';

// Writes the wrapper's byte decoders out as a source file of their own, and checks
// that the file it wrote is real Luau and does real work.
//
//   node scripts/extract-polsec-decoders.js [--listing FILE] [--out FILE]
//
// The check is a round trip: a byte string is built with the same arithmetic the
// decoder uses, the *extracted file* is asked to decode it, and the answer has to
// be the message that was encoded. That proves the lifted source runs and belongs
// to the same arithmetic as the listing — not that a body has been decoded, which
// needs a body.
const fs = require('node:fs');
const path = require('node:path');

const { renderDecoders } = require('../src/polsec-decoders');
const { compileLuau, runLuau } = require('../src/polsec-compile');

const SAMPLES = path.join(__dirname, '..', '..', 'Polsec', 'samples');
const DEFAULT_LISTING = path.join(SAMPLES, 'polsec-gate-cb77e75b9ed3962e.flc.all.fixed.lua');

function parse(argv) {
  const args = { listing: DEFAULT_LISTING, out: '' };
  const rest = [...argv];
  while (rest.length) {
    const item = rest.shift();
    if (item === '--listing') { args.listing = rest.shift() || DEFAULT_LISTING; continue; }
    if (item === '--out') { args.out = rest.shift() || ''; continue; }
    if (item === '--help' || item === '-h') { console.log('usage: node scripts/extract-polsec-decoders.js [--listing FILE] [--out FILE]'); process.exit(0); }
  }
  return args;
}

// The inverse of `((byte - bh) * cn) % 256`, for the key `cn` the caller passes:
// multiply by cn's inverse modulo 256, then add the offset the decoder computes.
function inverseMod256(value) {
  for (let candidate = 1; candidate < 256; candidate += 1) {
    if ((value * candidate) % 256 === 1) return candidate;
  }
  return null;
}

// `ad(ag, bs, A)`: builds bytes that the decoder turns back into `plain`.
function encodeFor(plain, ag, seed) {
  const [a1, a2, a3, a4, a5, a6, a7] = ag;
  const [cm, ct, cl, cp, cu, ck, cn] = [a1, a2, a3, a4, a5, a6, a7];
  const inverse = inverseMod256(cn);
  if (!inverse) throw new Error(`key element ${cn} is not invertible modulo 256`);
  let A = seed;
  const cipher = [];
  for (const character of plain) {
    const wanted = character.charCodeAt(0);
    A = (A * cu + cl) % 16777216;
    const cg = Math.floor(A / 256);
    const cj = Math.floor(A / 65536);
    const bh = (cj + ct) * (cg + cm) * ck + A;
    const byte = (((bh + wanted * inverse) % 256) + 256) % 256;
    cipher.push(byte);
    A = A + byte * cp;
  }
  return cipher;
}

async function main() {
  const args = parse(process.argv.slice(2));
  const listingPath = path.resolve(args.listing);
  const listing = fs.readFileSync(listingPath, 'utf8');
  const { source, functions } = renderDecoders(listing, { sourceName: path.basename(listingPath) });
  if (!functions.length) throw new Error('no decoder function was found in the listing');

  const compiled = await compileLuau(source);
  if (!compiled.ok) throw new Error(`the compiler refused the extracted source: ${compiled.errors.join(' | ')}`);

  const key = [3, 5, 7, 11, 13, 17, 19];
  const seed = 12345;
  const message = 'Hello, Polsec body!';
  const cipher = encodeFor(message, key, seed);
  const decoded = await runLuau(source, `ad({${key.join(',')}}, {${cipher.join(',')}}, ${seed})`);
  if (decoded !== message) throw new Error(`the round trip answered ${JSON.stringify(decoded)} instead of ${JSON.stringify(message)}`);

  const out = path.resolve(args.out || path.join(SAMPLES, `${path.basename(listingPath).replace(/\.flc\.all\.fixed\.lua$/, '')}.decoders.lua`));
  fs.writeFileSync(out, source);
  console.log(`wrote ${path.relative(process.cwd(), out)}: ${source.split('\n').length} lines, `
    + `${functions.length} decoders (${functions.map(fn => `${fn.name}(${fn.params.join(', ')})`).join(', ')}), `
    + `compiler ok, round trip "${message}" ok`);
}

main().catch(error => { console.error(error.message); process.exit(1); });
