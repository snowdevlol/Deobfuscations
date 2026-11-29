'use strict';

// Static, bounded recovery of a Luraph envelope.
//
// What this module does: finds the base85 `LPH` blocks a Luraph wrapper embeds,
// decodes them, decompresses the layer it recognises, and reports what it found.
// What it does not do: run the wrapper, patch it, or call the recovered bytes
// the original source. A recovered stream is either the VM implementation the
// wrapper ships or still-opaque VM data, and both are labelled that way.
//
// The envelope format is the one observed in the v14.x line: an `LPH` marker per
// block, five base85 digits encoding four little-endian bytes, `z` standing for
// five `!` digits, and a single zstd or raw-LZMA stream behind it.

const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const MAX_INPUT_BYTES = 4 * 1024 * 1024;
const MAX_PART_BYTES = 4 * 1024 * 1024;
const MAX_STREAMS = 2;
const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const BANNER = /^\s*--\s*This file was protected using Luraph Obfuscator v([0-9][0-9.]*[a-z]?)/i;

class UnsupportedEnvelope extends Error {
  constructor(message) {
    super(message);
    this.code = 'LURAPH_UNSUPPORTED';
  }
}

function detectVersion(source) {
  const match = BANNER.exec(String(source).slice(0, 8192));
  return match ? match[1] : null;
}

// Reads the literals in order and refuses a truncated block instead of counting
// the completed ones it managed to find: half an envelope is not an envelope.
function readLphBlocks(source) {
  const text = String(source);
  const blocks = [];
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('[', at);
    if (open < 0) break;
    const opener = /^\[(={0,8})\[(\r\n|\r|\n)?/.exec(text.slice(open, open + 12));
    if (!opener) { at = open + 1; continue; }
    const bodyStart = open + opener[0].length;
    if (!text.startsWith('LPH', bodyStart)) { at = open + 1; continue; }
    const close = ']' + opener[1] + ']';
    const end = text.indexOf(close, bodyStart);
    if (end < 0) throw new UnsupportedEnvelope('unterminated LPH block');
    const value = text.slice(bodyStart, end);
    if (/[\r\n]/.test(value)) throw new UnsupportedEnvelope('invalid LPH block newline');
    if (blocks.length === MAX_STREAMS) throw new UnsupportedEnvelope('more than two encoded blocks');
    blocks.push(value);
    at = end + close.length;
  }
  return blocks;
}

function decodeBase85(payload) {
  if (typeof payload !== 'string' || !payload.startsWith('LPH')) throw new UnsupportedEnvelope('invalid marker');
  const digits = payload.slice(4).replace(/z/g, '!!!!!');
  if (!digits.length || digits.length % 5) throw new UnsupportedEnvelope('invalid encoded length');
  // Every five digits are four bytes, so the encoded text is the decoded size
  // times 1.25. Refuse before allocating anything.
  if ((digits.length / 5) * 4 > MAX_PART_BYTES) throw new UnsupportedEnvelope('encoded data exceeds limit');
  const out = Buffer.allocUnsafe((digits.length / 5) * 4);
  let writable = 0;
  for (let i = 0; i < digits.length; i += 5) {
    let value = 0;
    for (let j = 0; j < 5; j++) {
      const code = digits.charCodeAt(i + j);
      if (code < 33 || code > 117) throw new UnsupportedEnvelope('invalid base85 digit');
      value = value * 85 + (code - 33);
      if (value > 0xffffffff) throw new UnsupportedEnvelope('base85 overflow');
    }
    out.writeUInt32LE(value >>> 0, writable);
    writable += 4;
  }
  return out;
}

const LZMA_SCRIPT = [
  'import base64, lzma, sys',
  'data = base64.b64decode(sys.stdin.buffer.read())',
  'decoder = lzma.LZMADecompressor(format=lzma.FORMAT_RAW, filters=[{"id": lzma.FILTER_LZMA1, "dict_size": 8388608, "lc": 3, "lp": 0, "pb": 0}])',
  'out = decoder.decompress(data, max_length=4194305)',
  'sys.stdout.buffer.write(base64.b64encode(out))',
].join('\n');

function decompressLzma(data, options = {}) {
  if (options.runPython) {
    const out = options.runPython(LZMA_SCRIPT, data);
    return out === null ? null : out;
  }
  const result = spawnSync(options.pythonExecutable || 'python3', ['-I', '-c', LZMA_SCRIPT], {
    input: data.toString('base64'),
    maxBuffer: Math.ceil(MAX_PART_BYTES * 1.4),
    timeout: Math.min(Number(options.timeoutMs) || 20000, 120000),
    windowsHide: true,
  });
  if (result.error || result.status !== 0 || !result.stdout) return null;
  try { return Buffer.from(String(result.stdout).trim(), 'base64'); } catch { return null; }
}

// Returns the decompressed bytes, or null when the layer is not one this module
// recognises. `null` is a finding ("still opaque data"), not a failure.
function decompressStream(data, options = {}) {
  if (!Buffer.isBuffer(data) || data.length === 0) return null;
  if (data.subarray(0, 4).equals(ZSTD_MAGIC)) {
    if (typeof zlib.zstdDecompressSync !== 'function') return null;
    // A wrapper may pad the frame with up to three zero bytes; try the exact
    // buffer first and then each shorter padding, rather than guessing a length.
    for (let trim = 0; trim <= 3 && trim <= data.length; trim++) {
      const slice = data.subarray(0, data.length - trim);
      if (trim && data[data.length - trim] !== 0) break;
      try {
        const out = zlib.zstdDecompressSync(slice, { maxOutputLength: MAX_PART_BYTES });
        if (out.length) return out;
      } catch { /* try the next padding */ }
    }
    return null;
  }
  const out = decompressLzma(data, options);
  return out && out.length ? out : null;
}

function looksLikeVmSource(bytes) {
  if (!bytes || bytes.includes(0)) return false;
  const text = bytes.toString('utf8');
  if (text.includes('\ufffd')) return false;
  const head = text.trimStart();
  return head.startsWith('local ') && /\bfunction\b/.test(text) && /\breturn\b/.test(text);
}

function summarise(bytes) {
  if (!bytes) return null;
  return {
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    printableShare: printableShare(bytes),
  };
}

function printableShare(bytes) {
  if (!bytes.length) return 0;
  let printable = 0;
  for (const byte of bytes) {
    if (byte === 9 || byte === 10 || byte === 13 || (byte >= 32 && byte < 127)) printable++;
  }
  return Math.round((printable / bytes.length) * 1000) / 1000;
}

/**
 * Recover the envelope of one Luraph wrapper.
 *
 * @returns {{version: string|null, mode: string, streams: object[], vm: Buffer|null,
 *   data: Buffer|null, notes: string[]}}
 */
function unpackEnvelope(source, options = {}) {
  const text = String(source ?? '');
  if (!text.trim()) throw new UnsupportedEnvelope('empty input');
  if (Buffer.byteLength(text, 'utf8') > MAX_INPUT_BYTES) throw new UnsupportedEnvelope('input exceeds limit');
  const version = detectVersion(text);
  const blocks = readLphBlocks(text);
  if (!blocks.length) throw new UnsupportedEnvelope('no LPH block found');
  const notes = [];
  const streams = blocks.map((block, index) => {
    const packed = decodeBase85(block);
    const plain = decompressStream(packed, options);
    return {
      index: index + 1,
      encodedChars: block.length,
      packed: summarise(packed),
      compression: plain ? (packed.subarray(0, 4).equals(ZSTD_MAGIC) ? 'zstd' : 'lzma') : 'unknown',
      plain: summarise(plain),
      looksLikeVm: plain ? looksLikeVmSource(plain) : false,
      bytes: plain,
      // The layer behind the base85 text. When no compression is recognised
      // this is the whole finding, so it is kept for the digest.
      packedBytes: packed,
    };
  });

  let mode;
  let vm = null;
  let data = null;
  if (streams.length === 1) {
    const only = streams[0];
    data = only.bytes || only.packedBytes;
    if (!only.bytes) {
      mode = 'partial_encoded_blob';
      notes.push('The single block decoded from base85, but its compression layer is not one this build recognises, so the contents stay unknown.');
    } else if (only.looksLikeVm) {
      mode = 'partial_source_blob';
      notes.push('The decoded stream reads like VM source text. The wrapper may build its interpreter from it, but that is inference, not proof.');
    } else {
      mode = 'partial_embedded_vm';
      notes.push('The decoded stream is VM data. The interpreter itself stays inside the unchanged wrapper.');
    }
  } else {
    const vmIndexes = streams.map((stream, index) => (stream.looksLikeVm ? index : -1)).filter((index) => index >= 0);
    const typed = streams.map((stream, index) => (stream.bytes ? index : -1)).filter((index) => index >= 0);
    if (typed.length !== streams.length) {
      mode = 'partial_mixed_streams';
      notes.push('Only one of the two blocks decompressed; the other stays opaque, so the pair is not split into VM and data.');
      data = streams[0].bytes || streams[0].packedBytes || streams[1].bytes || streams[1].packedBytes;
    } else if (vmIndexes.length !== 1) {
      mode = 'partial_ambiguous_vm';
      notes.push('Both blocks decompressed but neither is unambiguously the interpreter, so the pair is reported as-is.');
      data = streams[0].bytes;
    } else {
      mode = 'partial_vm';
      vm = streams[vmIndexes[0]].bytes;
      data = streams[1 - vmIndexes[0]].bytes;
      notes.push('The interpreter and its data were recovered separately. The data is not decompiled and its behaviour is unverified.');
    }
  }

  return { version, mode, streams, vm, data, notes };
}

// ---------------------------------------------------------------------------
// Guard inventory
//
// This is a reading of what a wrapper does to protect itself, not a way past it.
// Every entry below is a static observation with a location; none of them is
// defeated, disabled or worked around here. The point is that a person deciding
// whether a sample is worth running can see which protections they would be
// up against.
// ---------------------------------------------------------------------------

// Strings built from escapes hide the API name from a plain text search:
// "\x73\x74\x72\x69\x6e\x67" is `string`.
function escapeShare(literal) {
  const body = literal.slice(1, -1);
  if (!body.length) return 0;
  const escapes = (body.match(/\\(?:[0-9]{1,3}|x[0-9a-fA-F]{2}|u\{[0-9a-fA-F]+\}|z|.)/g) || []).join('').length;
  return escapes / body.length;
}

function decodeLiteral(literal) {
  const body = literal.slice(1, -1);
  let out = '';
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== '\\') { out += body[i]; continue; }
    const next = body[i + 1];
    if (next === 'z') { i++; while (i + 1 < body.length && /\s/.test(body[i + 1])) i++; continue; }
    if (/[0-9]/.test(next)) {
      let digits = '';
      let j = i + 1;
      while (j < body.length && digits.length < 3 && /[0-9]/.test(body[j])) { digits += body[j]; j++; }
      out += String.fromCharCode(parseInt(digits, 10) & 0xff);
      i = j - 1;
      continue;
    }
    if (next === 'x' && /^[0-9a-fA-F]{2}$/.test(body.slice(i + 2, i + 4))) {
      out += String.fromCharCode(parseInt(body.slice(i + 2, i + 4), 16));
      i += 3;
      continue;
    }
    if (next === 'u' && body[i + 2] === '{') {
      const close = body.indexOf('}', i + 3);
      if (close > 0) { out += String.fromCharCode(parseInt(body.slice(i + 3, close), 16)); i = close; continue; }
    }
    const simple = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };
    out += simple[next] !== undefined ? simple[next] : next;
    i++;
  }
  return out;
}

const GUARD_PATTERNS = [
  { id: 'builtin-laundering', label: 'reads builtins through getfenv() lookups', re: /getfenv\s*\(\s*\)\s*\[/g },
  { id: 'setfenv-write', label: 'writes the environment with setfenv', re: /\bsetfenv\s*\(/g },
  { id: 'environment-assertion', label: 'asserts a Roblox global exists before continuing', re: /if\s+not\s+[A-Za-z_][\w.:]*\s+then/g },
  { id: 'forced-error', label: 'raises an error from inside the wrapper', re: /\berror\s*\(/g },
  { id: 'decompress-dependency', label: 'decompresses its own payload through a Roblox service', re: /DecompressBuffer|EncodingService/g },
  { id: 'opaque-arithmetic', label: 'computes values from constant arithmetic (opaque predicates)', re: /\(\s*0[xXbB][0-9a-fA-F_]+\s*[+*%\-/]/g },
  { id: 'debug-library', label: 'touches the debug library', re: /\bdebug\s*\.\s*[A-Za-z_]/g },
  { id: 'function-dump', label: 'can dump a function body with string.dump', re: /string\s*\.\s*dump/g },
  { id: 'coroutine-switch', label: 'yields or wraps coroutines', re: /coroutine\s*\.\s*(?:yield|wrap|resume|create)/g },
  { id: 'dynamic-load', label: 'loads code with load/loadstring', re: /\b(?:loadstring|load)\s*\(/g },
];

/**
 * Summarise the protections a Luraph wrapper carries.
 *
 * @param {string} source the wrapper, LPH blocks included
 * @returns {{signals: object[], escapedLiterals: number, escapedExamples: string[],
 *   opcodeMapLoops: number, blockBytes: number, codeBytes: number}}
 */
function scanAntiTamper(source) {
  const text = String(source ?? '');
  if (Buffer.byteLength(text, 'utf8') > MAX_INPUT_BYTES) throw new UnsupportedEnvelope('input exceeds limit');
  const signals = [];
  for (const pattern of GUARD_PATTERNS) {
    const count = (text.match(pattern.re) || []).length;
    if (count) signals.push({ id: pattern.id, label: pattern.label, count });
  }

  const literals = text.match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g) || [];
  const escaped = literals.filter((literal) => literal.length > 3 && escapeShare(literal) >= 0.5);
  const escapedExamples = [];
  for (const literal of escaped) {
    const value = decodeLiteral(literal);
    if (value && !escapedExamples.includes(value)) escapedExamples.push(value);
    if (escapedExamples.length === 8) break;
  }

  // `for K = 0, 255 do map[K] = f(K) end` is how the handler table gets built:
  // the opcode assignment is produced at run time, not written in the file.
  const opcodeMapLoops = (text.match(/for\s+[A-Za-z_]\w*\s*=\s*[\w.]+\s*,\s*(?:255|0[xX][fF][fF])\b/g) || []).length;

  // A truncated block is a finding about the file, not a reason to refuse to
  // describe the guards: measure what is there and say that it is incomplete.
  let blockBytes = null;
  try { blockBytes = readLphBlocks(text).reduce((sum, block) => sum + block.length, 0); }
  catch { blockBytes = null; }

  return {
    signals,
    escapedLiterals: escaped.length,
    escapedExamples,
    opcodeMapLoops,
    blockBytes,
    codeBytes: blockBytes === null ? text.length : Math.max(0, text.length - blockBytes),
  };
}

function formatAntiTamperReport(inventory) {
  if (!inventory) return '-- Luraph guards: nothing to report.';
  const lines = [`guards observed: ${inventory.signals.length} signal(s)`];
  for (const signal of inventory.signals) lines.push(`  ${signal.id} x${signal.count} — ${signal.label}`);
  if (inventory.escapedLiterals) {
    lines.push(`  escape-encoded strings x${inventory.escapedLiterals} — API names split into escapes`);
    if (inventory.escapedExamples.length) lines.push(`    decoded: ${inventory.escapedExamples.join(', ')}`);
  }
  if (inventory.opcodeMapLoops) {
    lines.push(`  runtime opcode map x${inventory.opcodeMapLoops} — 256-entry handler table built at run time`);
  }
  lines.push(inventory.blockBytes === null
    ? `-- ${inventory.codeBytes} byte(s) read; the encoded payload is truncated or unreadable.`
    : `-- ${inventory.codeBytes} byte(s) of wrapper code, ${inventory.blockBytes} chars of encoded payload.`);
  lines.push('-- Static observation only: no signal is bypassed, and none proves a guard works.');
  return lines.join('\n');
}

function formatEnvelopeReport(result, meta = {}) {
  if (!result || !result.streams) return '-- Luraph: nothing to report.';
  const lines = [];
  const total = result.streams.reduce((sum, stream) => sum + (stream.plain?.bytes || 0), 0);
  lines.push(`Luraph ${result.version ? 'v' + result.version : '(version banner not recognised)'}: ${result.mode}`);
  if (result.vm) lines.push(`interpreter: ${result.vm.length} byte(s), ${result.streams[result.streams.findIndex((s) => s.bytes === result.vm)].compression}`);
  if (result.data) lines.push(`payload: ${result.data.length} byte(s)`);
  lines.push(`${result.streams.length} block(s), ${total} recovered byte(s)`);
  for (const stream of result.streams) {
    const parts = [`[${stream.index}] ${stream.encodedChars} chars`];
    parts.push(`${stream.packed.bytes} byte(s) base85`);
    if (stream.plain) parts.push(`${stream.plain.bytes} byte(s) ${stream.compression}`);
    else parts.push('layer not recognised');
    if (stream.plain) parts.push(`printable ${(stream.plain.printableShare * 100).toFixed(1)}%`);
    if (stream.looksLikeVm) parts.push('reads like VM source');
    lines.push(parts.join(' · '));
  }
  for (const note of result.notes || []) lines.push('-- ' + note);
  lines.push(Number.isFinite(meta.elapsedMs)
    ? `-- static only: nothing was executed (${meta.elapsedMs} ms).`
    : '-- static only: nothing was executed.');
  return lines.join('\n');
}

/** Convenience wrapper matching the Env dumper shape: `{source, stats}`. */
function dumpLuraph(source, options = {}) {
  const started = Date.now();
  const result = unpackEnvelope(source, options);
  const stats = {
    runtime: 'static-envelope',
    version: result.version,
    mode: result.mode,
    streams: result.streams.length,
    recoveredBytes: result.streams.reduce((sum, stream) => sum + (stream.plain?.bytes || 0), 0),
    vmBytes: result.vm ? result.vm.length : 0,
    payloadBytes: result.data ? result.data.length : 0,
    payloadSha256: result.data ? crypto.createHash('sha256').update(result.data).digest('hex') : null,
  };
  return { source: formatEnvelopeReport(result, { elapsedMs: Date.now() - started }), stats, result };
}

module.exports = {
  UnsupportedEnvelope,
  scanAntiTamper,
  formatAntiTamperReport,
  decodeLiteral,
  escapeShare,
  MAX_INPUT_BYTES,
  detectVersion,
  readLphBlocks,
  decodeBase85,
  decompressStream,
  looksLikeVmSource,
  printableShare,
  unpackEnvelope,
  formatEnvelopeReport,
  dumpLuraph,
};
