'use strict';
/**
 * SnowVeil dumper.
 *
 * Three layers, in order of how much they can honestly claim:
 *
 * 1. Wrapper anatomy — banner/version, the library bindings the VM pulls out of
 *    the environment, the encoded literal inventory. Pure text analysis.
 * 2. Decoded chunks — SnowVeil stores payload slices as base-88 triples
 *    `{version, "…", length}` and shuffles the 92-character alphabet with a
 *    xorshift32 seeded per file. The seed is recovered by trying each integer
 *    literal in the file and keeping the one that satisfies the decoder's own
 *    invariants (group length, 32-bit range, padding zeros); that check is what
 *    makes the mapping self-verifying instead of guessed.
 * 3. Bounded sandbox observation — the payload's own decoder runs inside the
 *    existing Arena Env worker with the string builders wrapped, so a slice the
 *    static layer cannot reach is still reported as size + printable runs.
 *    This executes the input in the sandbox, never on the user's machine, and it
 *    never claims recovered source.
 *
 * Nothing here lifts the VM or bypasses a licence check.
 */

const HEADER = '-- SnowVeil dump: static anatomy and bounded observation; not recovered source.';
const MAX_SOURCE = 8 * 1024 * 1024;
const PRINTABLE = /^[\x21-\x7e]+$/;

function banner(source) {
  const match = /--\s*This file was generated using SnowVeil(?: Obfuscator)?\s+v?([\d.]+)/i.exec(source)
    || /--[^\n]*SnowVeil[^\n]*v(\d+(?:\.\d+)+)/i.exec(source);
  return match ? match[1] : null;
}

/** `aw("string", "char")` style lookups: the API surface the VM depends on. */
function libraryBindings(source) {
  const found = new Map();
  const pattern = /\(\s*"([A-Za-z_][A-Za-z0-9_]*)"\s*,\s*"([A-Za-z_][A-Za-z0-9_]*)"\s*\)/g;
  let match;
  while ((match = pattern.exec(source)) && found.size < 96) found.set(`${match[1]}.${match[2]}`, true);
  return [...found.keys()].sort();
}

/** Every `{<version>, "<base-88>", <length>}` payload spec in the file. */
function blobSpecs(source) {
  const specs = [];
  const pattern = /\{\s*(\d{1,3})\s*,\s*"((?:[^"\\\n]|\\.){8,})"\s*,\s*(\d{1,8})\s*\}/g;
  let match;
  while ((match = pattern.exec(source)) && specs.length < 512) {
    if (!PRINTABLE.test(match[2])) continue;
    specs.push({ version: Number(match[1]), text: match[2], size: Number(match[3]) });
  }
  return specs;
}

/** Mixed-printable literals too short or shaped differently to be a payload spec. */
function encodedLiterals(source) {
  const lengths = [];
  const pattern = /"((?:[^"\\\n]|\\.){24,})"/g;
  let match;
  while ((match = pattern.exec(source)) && lengths.length < 4096) {
    if (PRINTABLE.test(match[1])) lengths.push(match[1].length);
  }
  lengths.sort((a, b) => b - a);
  return lengths;
}

const XOR_MASK = 0xffffffff;
function xorshift32(value) {
  let x = value >>> 0;
  x = (x ^ (x << 13)) >>> 0;
  x = (x ^ (x >>> 17)) >>> 0;
  x = (x ^ (x << 5)) >>> 0;
  return x >>> 0;
}

/**
 * The alphabet is printable ASCII 33..126 minus `"` and `\`, then a Fisher-Yates
 * shuffle driven by the file's own seed; only the first 88 positions carry digit
 * values.
 */
function alphabetFor(seed, digitCount = 88) {
  const alphabet = [];
  for (let code = 33; code <= 126; code += 1) if (code !== 34 && code !== 92) alphabet.push(code);
  let state = seed >>> 0;
  for (let index = alphabet.length; index >= 2; index -= 1) {
    state = xorshift32(state);
    const swap = (state % index) + 1;
    const a = alphabet[index - 1];
    alphabet[index - 1] = alphabet[swap - 1];
    alphabet[swap - 1] = a;
  }
  const digits = new Map();
  for (let position = 1; position <= Math.min(digitCount, alphabet.length); position += 1) {
    digits.set(alphabet[position - 1], position - 1);
  }
  return digits;
}

/**
 * Variants differ in two numbers that the wrapper states outright: how many
 * characters carry a digit (`for i = 1, 88` or `1, 92`) and the radix the
 * accumulator uses (`value * 88` or `value * 92`). Both are tried, and the
 * decoder's own invariants decide which one is right for the file.
 */
const RADIX_CANDIDATES = [92, 88, 85, 64];

/**
 * Decode one spec and report which invariant it satisfied. Any failure means the
 * alphabet is wrong for this file, not that the sample is malformed.
 */
function decodeSpec(spec, digits, radix = 88) {
  const groups = Math.ceil(spec.size / 4);
  if (!spec.size || spec.text.length !== groups * 5) return null;
  const bytes = Buffer.allocUnsafe(groups * 4);
  const values = [];
  for (let group = 0; group < groups; group += 1) {
    let value = 0;
    for (let index = 0; index < 5; index += 1) {
      const digit = digits.get(spec.text.charCodeAt(group * 5 + index));
      if (digit === undefined) return null;
      value = value * radix + digit;
    }
    if (value > 0xffffffff) return null;
    values.push(value);
    bytes.writeUInt32BE(value, group * 4);
  }
  const padding = groups * 4 - spec.size;
  if (padding > 0 && values[values.length - 1] % (256 ** padding) !== 0) return null;
  return { bytes: bytes.subarray(0, spec.size), values, padding };
}

/**
 * Recover the file's seed by scoring every plausible integer literal. A wrong
 * seed fails the length, range or padding invariant almost immediately, so the
 * winner is the one that decodes every spec it can.
 */
function recoverSeed(source, specs) {
  if (!specs.length) return null;
  const candidates = new Set();
  const pattern = /\b(\d{6,10})\b/g;
  let match;
  while ((match = pattern.exec(source)) && candidates.size < 512) {
    const value = Number(match[1]);
    if (Number.isSafeInteger(value) && value > 0xffff) candidates.add(value);
  }
  let best = null;
  for (const seed of candidates) {
    for (const radix of RADIX_CANDIDATES) {
      const digits = alphabetFor(seed, radix);
      let decoded = 0, bytes = 0;
      for (const spec of specs) {
        const result = decodeSpec(spec, digits, radix);
        if (result) { decoded += 1; bytes += result.bytes.length; }
      }
      if (!decoded) continue;
      const better = !best || decoded > best.decoded
        || (decoded === best.decoded && bytes > best.bytes)
        // Prefer the wider radix only when the counts tie exactly: a narrower
        // alphabet can decode a wider spec by accident far less often.
        || (decoded === best.decoded && bytes === best.bytes && radix > best.radix);
      if (better) best = { seed, radix, digits, decoded, bytes };
    }
  }
  if (!best) return null;
  if (best.decoded < specs.length) return { ...best, partial: true, total: specs.length };
  return { ...best, partial: false, total: specs.length };
}

/** Longest printable runs in a byte buffer, as a compact list. */
function printableRuns(buffer, { minLength = 6, limit = 12 } = {}) {
  const runs = [];
  let current = '';
  for (const byte of buffer) {
    if (byte >= 0x20 && byte <= 0x7e) {
      current += String.fromCharCode(byte);
    } else {
      if (current.length >= minLength) runs.push(current);
      current = '';
    }
  }
  if (current.length >= minLength) runs.push(current);
  runs.sort((a, b) => b.length - a.length);
  return runs.slice(0, limit).map(text => (text.length > 96 ? `${text.slice(0, 96)}…` : text));
}

/** A payload header often carries a short ASCII tag after a prefix byte. */
function headerMagic(head) {
  if (!head || head.length < 6) return null;
  const bytes = Buffer.from(head, 'hex');
  const text = bytes.toString('latin1');
  const match = /[\x20-\x7e]{3,}/.exec(text);
  return match ? match[0] : null;
}

function entropy(buffer) {
  if (!buffer.length) return 0;
  const counts = new Map();
  for (const byte of buffer) counts.set(byte, (counts.get(byte) || 0) + 1);
  let value = 0;
  for (const count of counts.values()) {
    const probability = count / buffer.length;
    value -= probability * Math.log2(probability);
  }
  return value;
}

function looksLikeLuauBytecode(buffer) {
  return buffer.length > 4 && buffer[0] >= 3 && buffer[0] <= 14;
}

/**
 * Prelude prepended to the sample inside the sandbox. It wraps the string
 * builders the decoder uses and reports the first few large results, plus any
 * source handed to load/loadstring. Everything is capped so a hostile sample
 * cannot flood the trace.
 */
function capturePrelude() {
  // The sandbox hands scripts read-only library tables, exactly as Luau does, so
  // the hooks install themselves by shadowing the *globals* with copies that keep
  // every original member and override the few builders the decoder uses.
  return `local __snv = { chars = 0, concat = 0, chunks = 0, bytes = 0, biggest = 0, loads = 0, reported = 0 }
local function __snv_strings(text, limit)
  local out, count = {}, 0
  for word in string.gmatch(text, "[%g ]+") do
    if #word >= 6 then
      out[#out + 1] = string.sub(word, 1, 96)
      count = count + 1
      if count >= limit then break end
    end
  end
  return table.concat(out, " | ")
end
local function __snv_hex(text)
  local head = math.min(16, #text)
  local out = {}
  for index = 1, head do out[index] = string.format("%02x", string.byte(text, index)) end
  return table.concat(out)
end
local function __snv_ascii(text)
  local sample = math.min(256, #text)
  local printable = 0
  for index = 1, sample do
    local byte = string.byte(text, index)
    if byte >= 32 and byte <= 126 then printable = printable + 1 end
  end
  return math.floor(printable * 100 / sample)
end
local function __snv_note(text, kind)
  if type(text) ~= "string" or #text < 2048 then return end
  __snv.chunks = __snv.chunks + 1
  __snv.bytes = __snv.bytes + #text
  if #text > __snv.biggest then __snv.biggest = #text end
  if __snv.reported < 4 then
    __snv.reported = __snv.reported + 1
    print("##SNV-CAP kind=" .. kind .. " size=" .. tostring(#text) .. " ascii=" .. tostring(__snv_ascii(text))
      .. " head=" .. __snv_hex(text) .. " strings=" .. __snv_strings(text, 6))
  end
end
local __snv_string_orig, __snv_table_orig = string, table
local __snv_string, __snv_table = {}, {}
for __snv_key, __snv_value in __snv_string_orig do __snv_string[__snv_key] = __snv_value end
for __snv_key, __snv_value in __snv_table_orig do __snv_table[__snv_key] = __snv_value end
__snv_string.char = function(...)
  __snv.chars = __snv.chars + 1
  return __snv_string_orig.char(...)
end
__snv_string.rep = function(text, count, separator)
  local out = __snv_string_orig.rep(text, count, separator)
  __snv_note(out, "rep")
  return out
end
__snv_table.concat = function(list, separator, first, last)
  local out = __snv_table_orig.concat(list, separator, first, last)
  __snv.concat = __snv.concat + 1
  __snv_note(out, "concat")
  return out
end
string, table = __snv_string, __snv_table
local __snv_load_orig, __snv_loadstring_orig = load, loadstring
if type(__snv_load_orig) == "function" then
  load = function(chunk, name, mode, env)
    if type(chunk) == "string" then
      __snv.loads = __snv.loads + 1
      __snv_note(chunk, "load")
    end
    return __snv_load_orig(chunk, name, mode, env)
  end
end
if type(__snv_loadstring_orig) == "function" then
  loadstring = function(chunk, name)
    if type(chunk) == "string" then
      __snv.loads = __snv.loads + 1
      __snv_note(chunk, "loadstring")
    end
    return __snv_loadstring_orig(chunk, name)
  end
end
`;
}
function parseCapture(trace) {
  const captures = [];
  const pattern = /##SNV-CAP kind=([a-z]+) size=(\d+) ascii=(\d+) head=([0-9a-f]*) strings=([^\n"]*)/g;
  let match;
  while ((match = pattern.exec(trace))) {
    captures.push({
      kind: match[1],
      size: Number(match[2]),
      ascii: Number(match[3]),
      head: match[4],
      strings: match[5].split(' | ').map(text => text.trim()).filter(Boolean).slice(0, 6),
    });
  }
  return captures;
}

function escapeLuaString(text) {
  return `"${String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]/g, ' ')}"`;
}

function indentLines(text, prefix = '--   ') {
  return String(text).split('\n').map(line => `${prefix}${line}`);
}

/**
 * @returns {Promise<{source:string, stats:object, warnings:string[]}>}
 */
async function dumpSnowveil(source, options = {}) {
  if (typeof source !== 'string' || !source.trim()) {
    throw Object.assign(new Error('Empty SnowVeil input.'), { code: 'SNV_INPUT_INVALID' });
  }
  if (Buffer.byteLength(source) > (options.maxInputBytes || MAX_SOURCE)) {
    throw Object.assign(new Error('SnowVeil input is too large.'), { code: 'SNV_INPUT_TOO_LARGE' });
  }
  const warnings = [];
  const version = banner(source);
  const bindings = libraryBindings(source);
  const specs = blobSpecs(source);
  const literals = encodedLiterals(source);

  const recovered = recoverSeed(source, specs);
  const chunks = [];
  if (recovered) {
    for (const spec of specs) {
      const result = decodeSpec(spec, recovered.digits, recovered.radix);
      if (result) chunks.push({ spec, ...result });
    }
  }
  if (specs.length && !recovered) warnings.push('No alphabet seed reproduced the payload invariants; chunk bytes were not decoded.');
  else if (recovered?.partial) warnings.push(`Seed decoded ${recovered.decoded} of ${specs.length} payload slices; the rest did not satisfy the decoder invariants.`);

  // Runtime observation. The caller passes a runner so this module stays free of
  // the worker details; without one the document still reports the static layer.
  let capture = { ran: false, captures: [], error: null };
  if (typeof options.runSandbox === 'function' && options.capture !== false) {
    try {
      const prelude = capturePrelude();
      const trace = await options.runSandbox(prelude + source, options);
      capture = { ran: true, captures: parseCapture(trace || ''), error: null };
    } catch (error) {
      capture = { ran: false, captures: [], error: error?.code || error?.message || 'sandbox failure' };
      warnings.push(`Sandbox observation did not complete (${capture.error}); the dump contains the static layer only.`);
    }
  }

  const decodedBytes = Buffer.concat(chunks.map(chunk => chunk.bytes));
  const sections = [];
  sections.push(HEADER);
  sections.push(`--   banner: ${version ? `SnowVeil v${version}` : 'no SnowVeil banner found'}`);
  sections.push(`--   input: ${Buffer.byteLength(source)} bytes, ${source.split('\n').length} line(s)`);
  sections.push('--');
  sections.push('-- ── Environment surface the VM binds');
  if (bindings.length) for (const line of indentLines(bindings.slice(0, 40).join(', '))) sections.push(line);
  else sections.push('--   no "library","member" lookups found');
  sections.push('--');
  sections.push('-- ── Encoded payload slices');
  sections.push(`--   specs: ${specs.length}, mixed-printable literals: ${literals.length}`);
  if (literals.length) sections.push(`--   longest literal: ${literals[0]} chars`);
  if (recovered) {
    sections.push(`--   alphabet seed: ${recovered.seed}, radix: ${recovered.radix}; slices decoded: ${chunks.length}/${specs.length}`);
    for (const chunk of chunks) {
      sections.push(`--   slice v${chunk.spec.version} ${chunk.bytes.length}B entropy=${entropy(chunk.bytes).toFixed(2)} head=${chunk.bytes.subarray(0, 12).toString('hex')}`);
      const runs = printableRuns(chunk.bytes, { limit: 4 });
      if (runs.length) sections.push(`--     strings: ${runs.join(' | ')}`);
    }
    if (decodedBytes.length) {
      sections.push(`--   decoded total: ${decodedBytes.length}B, ${looksLikeLuauBytecode(decodedBytes) ? 'starts like Luau bytecode' : 'not a Luau bytecode header'}`);
      sections.push(`--   sha256: ${require('node:crypto').createHash('sha256').update(decodedBytes).digest('hex').slice(0, 32)}`);
    }
  } else {
    sections.push('--   seed not recovered; the slices stay encoded in this dump');
  }
  sections.push('--');
  sections.push('-- ── Bounded sandbox observation (the decoder runs in the Arena Env worker)');
  if (!capture.ran) {
    sections.push(`--   not run${capture.error ? `: ${capture.error}` : ' (capture disabled)'}`);
  } else if (!capture.captures.length) {
    sections.push('--   no runtime buffer of 2 KiB or more was built');
  } else {
    for (const entry of capture.captures) {
      const ascii = Number.isFinite(entry.ascii) ? ` ascii=${entry.ascii}%` : '';
      const head = entry.head ? ` head=${entry.head}` : '';
      const magic = headerMagic(entry.head);
      const tag = magic ? ` magic=${JSON.stringify(magic)}` : '';
      const strings = entry.strings.length ? `: ${entry.strings.join(' | ')}` : '';
      sections.push(`--   ${entry.kind} ${entry.size}B${ascii}${head}${tag}${strings}`);
    }
  }
  sections.push('--');
  sections.push('-- ── Limits');
  sections.push('--   This is a dump of what the wrapper and its own decoder expose.');
  sections.push('--   It is not recovered source, not a VM lift, and not a bypass claim.');

  const table = [
    'return {',
    '    family = "SnowVeil",',
    `    version = ${version ? escapeLuaString(version) : 'nil'},`,
    `    inputBytes = ${Buffer.byteLength(source)},`,
    `    bindings = ${bindings.length},`,
    `    slices = ${specs.length},`,
    `    slicesDecoded = ${chunks.length},`,
    `    decodedBytes = ${decodedBytes.length},`,
    `    seed = ${recovered ? recovered.seed : 'nil'},`,
    `    radix = ${recovered ? recovered.radix : 'nil'},`,
    `    captureChunks = ${capture.captures.length},`,
    `    partial = ${!recovered || recovered.partial || !capture.ran},`,
    '}',
  ];

  const stats = {
    family: 'SnowVeil',
    version,
    inputBytes: Buffer.byteLength(source),
    bindings: bindings.length,
    slices: specs.length,
    slicesDecoded: chunks.length,
    decodedBytes: decodedBytes.length,
    seed: recovered ? recovered.seed : null,
    radix: recovered ? recovered.radix : null,
    captureChunks: capture.captures.length,
    captureRan: capture.ran,
  };
  return { source: `${sections.join('\n')}\n${table.join('\n')}\n`, stats, warnings };
}

module.exports = {
  HEADER,
  dumpSnowveil,
  banner,
  libraryBindings,
  blobSpecs,
  encodedLiterals,
  alphabetFor,
  decodeSpec,
  recoverSeed,
  parseCapture,
  capturePrelude,
  headerMagic,
};
