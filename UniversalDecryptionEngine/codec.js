'use strict';
// Explicit recipes only. A readable output is never evidence for a key.
const LIMIT = 8 * 1024 * 1024;
function decodeBase32(text, alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567') {
  if (alphabet.length !== 32 || new Set(alphabet).size !== 32 || alphabet.includes('=')) throw new Error('invalid alphabet');
  const raw = text.replace(/=+$/, ''), padding = text.length - raw.length;
  if (text.includes('=') && (!/^([^=]*)(=+)$/.test(text) || text.length % 8)) throw new Error('invalid base32 padding');
  const rem = raw.length % 8;
  if (![0, 2, 4, 5, 7].includes(rem) || (padding && padding !== ({ 2: 6, 4: 4, 5: 3, 7: 1 }[rem] || 0))) throw new Error('invalid base32 length');
  let bits = 0, value = 0; const out = [];
  for (const c of raw) {
    const n = alphabet.indexOf(c); if (n < 0) throw new Error('invalid base32');
    value = (value << 5) | n; bits += 5;
    if (bits >= 8) { bits -= 8; out.push((value >> bits) & 255); value &= (1 << bits) - 1; }
  }
  if (value !== 0) throw new Error('non-canonical base32');
  return Buffer.from(out);
}
function decodeBase64(text, alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/') {
  if (alphabet.length !== 64 || new Set(alphabet).size !== 64 || alphabet.includes('=')) throw new Error('invalid alphabet');
  const raw = text.replace(/=+$/, ''), padding = text.length - raw.length;
  if (text.includes('=') && (!/^([^=]*)(=+)$/.test(text) || text.length % 4 || padding > 2)) throw new Error('invalid base64 padding');
  if (raw.length % 4 === 1 || (padding && padding !== (4 - raw.length % 4) % 4)) throw new Error('invalid base64 length');
  const standard = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const mapped = [...raw].map(c => { const n = alphabet.indexOf(c); if (n < 0) throw new Error('invalid base64'); return standard[n]; }).join('');
  const bytes = Buffer.from(mapped, 'base64');
  if (bytes.toString('base64').replace(/=+$/, '') !== mapped) throw new Error('non-canonical base64');
  return bytes;
}
function decodeAscii85(text, alphabet = Array.from({length: 85}, (_, i) => String.fromCharCode(33 + i)).join('')) {
  if (alphabet.length !== 85 || new Set(alphabet).size !== 85) throw new Error('invalid alphabet');
  if (text.length % 5 === 1) throw new Error('invalid base85 length');
  const result = [];
  for (let i = 0; i < text.length; i += 5) {
    const part = text.slice(i, i + 5); let n = 0;
    for (let j = 0; j < 5; j++) {
      const v = j < part.length ? alphabet.indexOf(part[j]) : 84;
      if (v < 0) throw new Error('invalid base85');
      n = n * 85 + v;
    }
    if (n > 0xffffffff) throw new Error('base85 overflow');
    const out = Buffer.alloc(4); out.writeUInt32BE(n);
    result.push(out.subarray(0, part.length === 5 ? 4 : part.length - 1));
  }
  return Buffer.concat(result);
}
// Explicit parameters only; never identify this cipher by ciphertext appearance.
// The 45-bit LCG arithmetic stays exact, including when JavaScript numbers
// would lose integer precision. Each seed produces a four-byte-at-a-time PRNG.
function decodePrometheus(input, { seed, mul45, add45, mul8, initial }) {
  const data = bytes(input);
  if (data.length > LIMIT || ![seed, mul45, add45, mul8, initial].every(Number.isSafeInteger)
      || seed < 0 || seed > 2 ** 45 || mul45 < 1 || mul45 > 253 || mul45 % 4 !== 1
      || add45 < 1 || add45 >= 2 ** 45 || add45 % 2 !== 1
      || mul8 < 1 || mul8 > 256 || initial < 0 || initial > 255) throw new Error('invalid Prometheus parameters');
  let state45 = BigInt(seed) % (1n << 45n), state8 = seed % 255 + 2, prev = initial, pool = [];
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) {
    if (!pool.length) {
      state45 = (state45 * BigInt(mul45) + BigInt(add45)) % (1n << 45n);
      let rounds = 0;
      do {
        state8 = (state8 * mul8) % 257;
        if (++rounds > 256) throw new Error('invalid Prometheus generator');
      } while (state8 === 1);
      const r = state8 % 32, shift = 13 - (state8 - r) / 32;
      const word = Number((state45 >> BigInt(shift)) & 0xffffffffn);
      const random = r === 0 ? word : ((word >>> r) | (word << (32 - r))) >>> 0;
      pool = [random & 255, (random >>> 8) & 255, (random >>> 16) & 255, random >>> 24];
    }
    prev = (data[i] + pool.pop() + prev) % 256;
    out[i] = prev;
  }
  return out;
}
function bytes(value) {
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return Buffer.from(value);
  throw new Error('byte input required');
}
function text(value) {
  const b = bytes(value); if ([...b].some(c => c > 127)) throw new Error('expected ASCII');
  return b.toString('ascii');
}
function decode(input, stages, opts = {}) {
  let output = bytes(input);
  const max = Math.min(opts.maxBytes || LIMIT, LIMIT);
  if (!Array.isArray(stages) || !stages.length || stages.length > 8 || output.length > max) throw new Error('invalid recipe or size');
  for (const stage of stages) {
    switch (stage.type) {
      case 'base64': output = decodeBase64(text(output), stage.alphabet); break;
      case 'base32': output = decodeBase32(text(output), stage.alphabet); break;
      case 'hex': {
        const value = text(output); if (!/^(?:[0-9a-fA-F]{2})*$/.test(value)) throw new Error('invalid hex');
        output = Buffer.from(value, 'hex'); break;
      }
      case 'ascii85': output = decodeAscii85(text(output), stage.alphabet); break;
      case 'prometheus-strings': output = decodePrometheus(output, stage); break;
      case 'xor': {
        const key = bytes(stage.key);
        if (!key.length || key.length > 4096) throw new Error('invalid XOR key');
        const start = stage.start ?? 0, step = stage.step ?? 0;
        if (![start, step].every(Number.isSafeInteger) || Math.abs(start) > 255 || Math.abs(step) > 255) throw new Error('invalid XOR mask');
        output = Buffer.from(output.map((v, i) => v ^ key[i % key.length] ^ ((start + step * i) & 255)));
        break;
      }
      default: throw new Error('unsupported explicit stage');
    }
    if (output.length > max) throw new Error('decoded output exceeds limit');
  }
  return output;
}
module.exports = { decode, decodeBase32, decodeBase64, decodeAscii85, decodePrometheus };
