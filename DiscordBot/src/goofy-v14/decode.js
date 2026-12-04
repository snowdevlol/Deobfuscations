'use strict';

/**
 * GoofyScrator Anti-Tamper v14 — static decoder.
 *
 * The v14 shell is readable Lua wrapped around one long blob: a base91 string that
 * is de-masked, run-length decompressed and de-serialised into a program graph
 * (instructions, edges and a pool of encoded constants), plus a second blob whose
 * constants are decrypted per index with a resolver key derived from the graph.
 * The shell's `unseal`/`validate` routines are anti-tamper checks keyed on live
 * Roblox text metrics; they gate execution, not decoding, so this module never
 * needs them — and it never runs the sample.
 *
 * Everything here is arithmetic on the bytes the file carries.
 */

/** Lua's `%` is never negative; JavaScript's is. Every modulus here needs this. */
function mod(value, divisor) {
  const result = value % divisor;
  return result < 0 ? result + divisor : result;
}

/** Lua string literal -> JS string (decimal escapes, \x, \z, long brackets). */
function readLuaString(text, at) {
  const long = /^\[(=*)\[/.exec(text.slice(at, at + 32));
  if (long) {
    const close = `]${long[1]}]`;
    const start = at + long[0].length;
    const end = text.indexOf(close, start);
    if (end === -1) return null;
    return { value: text.slice(start, end), end: end + close.length };
  }
  const quote = text[at];
  if (quote !== '"' && quote !== "'") return null;
  let out = '';
  let index = at + 1;
  while (index < text.length) {
    const char = text[index];
    if (char === quote) return { value: out, end: index + 1 };
    if (char !== '\\') { out += char; index += 1; continue; }
    const next = text[index + 1];
    if (next === undefined) break;
    if (next === 'z') {
      index += 2;
      while (index < text.length && /\s/.test(text[index])) index += 1;
      continue;
    }
    if (next === 'x' && /^[0-9a-fA-F]{2}$/.test(text.slice(index + 2, index + 4))) {
      out += String.fromCharCode(parseInt(text.slice(index + 2, index + 4), 16));
      index += 4;
      continue;
    }
    const named = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\', '"': '"', "'": "'", '\n': '\n' };
    if (next in named) { out += named[next]; index += 2; continue; }
    const dec = /^\d{1,3}/.exec(text.slice(index + 1, index + 4));
    if (dec) { out += String.fromCharCode(Number(dec[0])); index += 1 + dec[0].length; continue; }
    out += next;
    index += 2;
  }
  return null;
}

/** Where `name` is bound, looking only at real assignments (not `x.name`). */
function findAssignment(source, name) {
  const pattern = new RegExp(`(?:^|[^\\w.])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=\\s*`, 'g');
  const match = pattern.exec(source);
  if (!match) return null;
  const at = match.index + match[0].length;
  const literal = readLuaString(source, at);
  return literal ? { at, literal: literal.value, end: literal.end } : { at, literal: null, end: at };
}

function findBindingLiteral(source, name) {
  const found = findAssignment(source, name);
  return found && found.literal !== null ? { value: found.literal } : null;
}

/** The body of the first `{ … }` that starts at or after `at`. */
function tableBody(source, at) {
  const open = source.indexOf('{', at);
  if (open === -1) return null;
  let depth = 0;
  let index = open;
  for (; index < source.length; index += 1) {
    const char = source[index];
    if (char === '{') depth += 1;
    else if (char === '}') { depth -= 1; if (depth === 0) break; }
    else if (char === '"' || char === "'" || char === '[') {
      const literal = readLuaString(source, index);
      if (literal) index = literal.end - 1;
    }
  }
  return index >= source.length ? null : { body: source.slice(open + 1, index), end: index };
}

/** `{ [313] = "(}4", … }` — the position-keyed table of encoded constants. */
function readKeyedTable(source, name) {
  const found = findAssignment(source, name);
  if (!found || found.literal !== null) return new Map();
  const table = tableBody(source, found.at);
  if (!table) return new Map();
  const entries = new Map();
  for (const entry of table.body.matchAll(/\[\s*(-?\d+)\s*\]\s*=\s*/g)) {
    const literal = readLuaString(table.body, entry.index + entry[0].length);
    if (literal) entries.set(Number(entry[1]), literal.value);
  }
  return entries;
}

/** `{ first = "…", secondText = "…" }` — the sealed anti-tamper probes. */
function readNamedTable(source, name) {
  const found = findAssignment(source, name);
  if (!found || found.literal !== null) return {};
  const table = tableBody(source, found.at);
  if (!table) return {};
  const named = {};
  for (const entry of table.body.matchAll(/([A-Za-z_]\w*)\s*=\s*/g)) {
    const literal = readLuaString(table.body, entry.index + entry[0].length);
    if (literal) named[entry[1]] = literal.value;
  }
  return named;
}

/** `local x = base91Values("<alphabet>")` or `local x = "<alphabet>"`. */
function readAlphabet(source, binding) {
  const found = findAssignment(source, binding);
  if (!found) return null;
  if (found.literal !== null) return found.literal;
  const call = /base91Values\s*\(\s*/.exec(source.slice(found.at, found.at + 400));
  if (!call) return null;
  const literal = readLuaString(source, found.at + call.index + call[0].length);
  return literal ? literal.value : null;
}

/** The shell's base91 variant: 13 or 14 bits per pair, depending on the value. */
function decodeBase91(encoded, alphabet, strict = true) {
  const lookup = new Map();
  for (let index = 0; index < alphabet.length; index += 1) lookup.set(alphabet[index], index);
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  let pending = -1;
  for (const char of encoded) {
    const symbol = lookup.get(char);
    if (symbol === undefined) {
      if (strict) throw new Error('base91: symbol outside the alphabet');
      continue;
    }
    if (pending < 0) { pending = symbol; continue; }
    pending += symbol * 91;
    buffer += pending * (2 ** bits);
    bits += (pending % 8192 > 88) ? 13 : 14;
    bytes.push(buffer % 256);
    buffer = Math.floor(buffer / 256);
    bits -= 8;
    if (bits > 7) {
      bytes.push(buffer % 256);
      buffer = Math.floor(buffer / 256);
      bits -= 8;
    }
    pending = -1;
    if (buffer > 2 ** 63) throw new Error('base91: accumulator out of range');
  }
  if (pending >= 0) bytes.push((buffer + pending * (2 ** bits)) % 256);
  return bytes;
}

/** mode byte + 4-byte little-endian length, then literals and back-references. */
function decompress(bytes) {
  if (bytes.length < 5) throw new Error('compress: header truncated');
  const [mode, a, b, c, d] = bytes;
  if (mode > 1) throw new Error('compress: unknown mode');
  const expected = a + b * 256 + c * 65536 + d * 16777216;
  if (mode === 0) {
    if (bytes.length !== expected + 5) throw new Error('compress: stored length mismatch');
    return Buffer.from(bytes.slice(5));
  }
  if (expected > (bytes.length - 5) * 34) throw new Error('compress: impossible ratio');
  const out = Buffer.alloc(expected);
  let written = 0;
  let position = 5;
  while (position < bytes.length) {
    const control = bytes[position];
    position += 1;
    if (control < 128) {
      const length = control + 1;
      if (position + length > bytes.length || written + length > expected) throw new Error('compress: literal overflow');
      for (let index = 0; index < length; index += 1) out[written++] = bytes[position + index];
      position += length;
      continue;
    }
    let distance;
    let length;
    if (control < 192) {
      if (position >= bytes.length) throw new Error('compress: distance truncated');
      distance = bytes[position] + 1;
      length = control - 124;
      position += 1;
    } else {
      if (position + 1 >= bytes.length) throw new Error('compress: distance truncated');
      distance = bytes[position] + bytes[position + 1] * 256;
      length = control - 188;
      position += 2;
    }
    if (distance === 0 || distance > written || written + length > expected) throw new Error('compress: back-reference out of range');
    for (let index = 0; index < length; index += 1) out[written + index] = out[written - distance + index];
    written += length;
  }
  if (written !== expected) throw new Error('compress: length mismatch');
  return out;
}

/** The serialisation tags: arrays, maps, integers, strings, booleans, delta maps. */
function deserialize(data) {
  const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
  let position = 0;
  const readInteger = () => {
    let out = 0;
    let multiplier = 1;
    let count = 0;
    for (;;) {
      const current = bytes[position];
      if (current === undefined) throw new Error('serialize: integer truncated');
      position += 1;
      count += 1;
      out += mod((current % 128 - 97) * 107, 128) * multiplier;
      multiplier *= 128;
      if (out > 9007199254740991 || count > 8) throw new Error('serialize: integer out of range');
      if (current < 128) return out;
    }
  };
  const value = () => {
    const tag = bytes[position];
    position += 1;
    if (tag === undefined) throw new Error('serialize: truncated');
    if (tag === 218) {
      const count = readInteger();
      const out = new Array(count);
      for (let index = count; index >= 1; index -= 1) out[index - 1] = readInteger();
      return out;
    }
    if (tag === 195) {
      const out = {};
      const count = readInteger();
      for (let index = 0; index < count; index += 1) { const item = value(); const key = value(); out[key] = item; }
      return out;
    }
    if (tag === 121) return readInteger();
    if (tag === 229) {
      const out = {};
      const count = readInteger();
      for (let index = 0; index < count; index += 1) { const item = value(); const key = readInteger(); out[key] = item; }
      return out;
    }
    if (tag === 161) {
      const count = readInteger();
      const out = new Array(count);
      for (let index = count; index >= 1; index -= 1) out[index - 1] = value();
      return out;
    }
    if (tag === 135) {
      const length = readInteger();
      if (length > bytes.length - position) throw new Error('serialize: string overflow');
      const out = bytes.slice(position, position + length).toString('latin1');
      position += length;
      return out;
    }
    if (tag === 108) return false;
    if (tag === 110) return true;
    if (tag === 238) {
      const out = {};
      let previous = 0;
      const count = readInteger();
      for (let index = 1; index <= count; index += 1) {
        const item = value();
        const key = previous + readInteger();
        if (key > 9007199254740991 || (index > 1 && key <= previous)) throw new Error('serialize: delta key');
        out[key] = item;
        previous = key;
      }
      return out;
    }
    throw new Error(`serialize: unknown tag ${tag}`);
  };
  const result = value();
  if (position !== bytes.length) throw new Error('serialize: trailing bytes');
  return result;
}

/** Mask removal, then the graph and the resolver key. */
function decodeProgramGraph(encoded, alphabet) {
  const bytes = decodeBase91(encoded, alphabet, false);
  const decoded = Buffer.alloc(bytes.length);
  let seed = 55924;
  for (let index = 0; index < bytes.length; index += 1) {
    seed = (seed * 331 + 89 + (index + 1)) % 65521;
    const mask = (seed + Math.floor(seed / 16) * 30 + 89) % 256;
    decoded[index] = mod((bytes[index] - mask) * 149, 256);
  }
  const key = [
    (seed * 104 + 14300) % 65521,
    (seed * 117 + 9084) % 65521,
    (seed * 73 + 12623) % 65521,
    (seed * 30 + 25900) % 65521,
  ];
  return { graph: deserialize(decompress([...decoded])), key, seed };
}

const MODULUS = 65521;

/** Instructions, edges and (when the graph carries them) constant hashes. */
function prepareProgramGraph(graph) {
  const encodedConstants = { ...(graph[2] || {}) };
  const argumentsTable = graph[3] || {};
  const instructions = [];
  for (const entry of graph[1] || []) {
    if (Array.isArray(entry)) instructions.push(...entry);
    else if (typeof entry === 'string') { instructions.push(127); encodedConstants[instructions.length] = entry; }
    else instructions.push(entry);
  }
  if (graph.z) {
    for (const source of Object.keys(argumentsTable)) {
      const references = argumentsTable[source];
      if (source < 1 || source > instructions.length) throw new Error('graph: edge source out of range');
      for (let index = 0; index < references.length; index += 1) {
        const encoded = references[index];
        const encoding = mod(encoded, 4);
        const distance = (encoded - encoding) / 4;
        let target;
        if (encoding === 0) target = distance;
        else if (encoding === 1) target = source - distance;
        else if (encoding === 2) target = source + distance;
        else throw new Error('graph: edge encoding');
        if (target < 1 || target > instructions.length) throw new Error('graph: edge target out of range');
        references[index] = target;
      }
    }
  }
  if (!graph[8]) return { instructions, arguments: argumentsTable, encodedConstants, hashes: null };

  const coefficients = [];
  let seed = (127 * 173 + 67 * 317 + 100 * 419 + 65 * 619 + 119 * 911) % MODULUS;
  for (let index = 1; index <= 20; index += 1) {
    seed = (seed * 25173 + 13849 + index * 977) % MODULUS;
    coefficients[index] = seed + 1;
  }
  const instructionHashes = [];
  const inboundSums = {};
  const inboundCounts = {};
  for (let index = 1; index <= instructions.length; index += 1) {
    const references = argumentsTable[index];
    const count = references ? references.length : 0;
    const opcode = instructions[index - 1];
    let hash = (index * coefficients[1] + opcode * coefficients[2] + count * coefficients[3]) % MODULUS;
    if (references) {
      for (let position = 0; position < references.length; position += 1) {
        const target = references[position];
        const targetOpcode = instructions[target - 1];
        if (targetOpcode === undefined) throw new Error('graph: hash edge target');
        hash = (hash * coefficients[4] + target * coefficients[5] + targetOpcode * coefficients[6] + (position + 1) * coefficients[7]) % MODULUS;
      }
    }
    instructionHashes[index] = hash;
  }
  for (const source of Object.keys(argumentsTable)) {
    const references = argumentsTable[source];
    for (let position = 0; position < references.length; position += 1) {
      const target = references[position];
      const item = (instructionHashes[source] * coefficients[8] + source * coefficients[9]
        + (position + 1) * coefficients[10] + references.length * coefficients[11]) % MODULUS;
      inboundSums[target] = ((inboundSums[target] || 0) + item) % MODULUS;
      inboundCounts[target] = (inboundCounts[target] || 0) + 1;
    }
  }
  const shapes = [];
  for (let index = 1; index <= instructions.length; index += 1) {
    const opcode = instructions[index - 1];
    shapes[index] = (instructionHashes[index] * coefficients[12]
      + (inboundSums[index] || 0) * coefficients[13]
      + (inboundCounts[index] || 0) * coefficients[14] + opcode * coefficients[15]) % MODULUS;
  }
  const hashes = {};
  const sum = {};
  const squares = {};
  const counts = {};
  for (let index = 1; index <= instructions.length; index += 1) {
    const opcode = instructions[index - 1];
    if (opcode === 127 || opcode === 67 || opcode === 100 || opcode === 119) {
      hashes[index] = (index * coefficients[16] + opcode * coefficients[17] + shapes[index] * coefficients[18]) % MODULUS;
    }
  }
  for (const source of Object.keys(argumentsTable)) {
    const references = argumentsTable[source];
    for (let position = 0; position < references.length; position += 1) {
      const target = references[position];
      if (hashes[target] === undefined) continue;
      const item = (shapes[source] * coefficients[19] + instructionHashes[source] * coefficients[20]
        + (position + 1) * coefficients[7] + references.length * coefficients[11]) % MODULUS;
      sum[target] = ((sum[target] || 0) + item) % MODULUS;
      squares[target] = ((squares[target] || 0) + item * item) % MODULUS;
      counts[target] = (counts[target] || 0) + 1;
    }
  }
  for (const index of Object.keys(hashes)) {
    const item = sum[index] || 0;
    hashes[index] = (hashes[index] + item * coefficients[3] + (squares[index] || 0) * coefficients[6]
      + (counts[index] || 0) * coefficients[10] + item * item) % MODULUS;
  }
  return { instructions, arguments: argumentsTable, encodedConstants, hashes };
}

/** One constant: per-index keystream, descriptor, then one of three payload modes. */
function makeProgramConstant({ encoded, index, hash = 0, key, data, alphabet }) {
  if (!key) throw new Error('constant: no resolver key');
  const state = [
    (key[0] + index * 234 + hash * 104) % MODULUS,
    (key[1] + index * 235 + hash * 117) % MODULUS,
    (key[2] + index * 236 + hash * 73) % MODULUS,
    (key[3] + index * 237 + hash * 30) % MODULUS,
  ];
  const transformed = Buffer.alloc(encoded.length);
  for (let position = 1; position <= encoded.length; position += 1) {
    const slot = position % 4;           // Lua's `position % 4 + 1`, zero-based here
    const neighbour = (slot + 1) % 4;    // Lua's `slot % 4 + 1`
    let value = (state[slot] + state[neighbour] * 22) % MODULUS;
    value = (value * 373 + Math.floor(value / 7) + 224 + position * 16) % MODULUS;
    state[slot] = value;
    const decoded = mod((encoded[position - 1] - mod(value, 256)) * 45, 256);
    transformed[position - 1] = Math.floor(decoded / 128) + mod(decoded, 128) * 2;
  }
  let descriptor = deserialize(Buffer.concat([Buffer.from([218, 48]), transformed]));
  if (!Array.isArray(descriptor) || descriptor.length !== 5) throw new Error('constant: descriptor length');

  let shuffleState = (index * 200 + hash * 152 + 53) % MODULUS;
  const permutation = [1, 2, 3, 4, 5];
  for (let position = 5; position >= 2; position -= 1) {
    shuffleState = (shuffleState * 177 + position * 111) % MODULUS;
    const swap = (shuffleState % position) + 1;
    const held = permutation[position - 1];
    permutation[position - 1] = permutation[swap - 1];
    permutation[swap - 1] = held;
  }
  const reordered = [];
  for (let position = 1; position <= 5; position += 1) reordered[permutation[position - 1] - 1] = descriptor[position - 1];
  descriptor = reordered;
  descriptor[2] = (descriptor[2] + hash * 205) % MODULUS;
  const phase = descriptor[4] % 4;
  const mode = Math.floor(descriptor[4] / 4) + 1;
  if (phase === 3 || phase === 1 || mode > 3
    || descriptor[3] !== (descriptor[1] + descriptor[0] * 17 + descriptor[2] * 31 + index + descriptor[4] * 43 + hash * 13) % 16381) {
    throw new Error('constant: descriptor check');
  }

  const length = descriptor[0];
  const position = descriptor[1];
  let seed = descriptor[2];
  if (position < 1 || length < 0 || position + length - 1 > data.length) throw new Error('constant: payload out of range');
  const bytes = decodeBase91(data.slice(position - 1, position - 1 + length), alphabet, true);
  const output = Buffer.alloc(bytes.length);
  for (let offset = 0; offset < bytes.length; offset += 1) {
    if (mode === 1) {
      seed = (seed * 307 + 135 + (offset + 1) * 9) % MODULUS;
      const mask = (seed + Math.floor(seed / 16) * 9 + 135) % 256;
      output[offset] = mod((bytes[offset] - mask) * 77, 256);
    } else if (mode === 2) {
      seed = (seed * 331 + Math.floor(seed / 21) + 63 + (offset + 1) * 17) % MODULUS;
      const mask = (seed + Math.floor(seed / 16) * 17 + 63) % 256;
      const decoded = mod(bytes[offset] - mask, 256);
      output[offset] = mod(decoded, 16) * 16 + Math.floor(decoded / 16);
    } else {
      seed = (seed * 197 + 166 + (offset + 1)) % MODULUS;
      const mask = (seed + Math.floor(seed / 16) * 22 + 166) % 256;
      output[offset] = mod(mask - bytes[offset], 256);
    }
  }
  const tag = output[0];
  const text = output.slice(1).toString('latin1');
  if (tag === 35) return { kind: 'string', value: text, phase };
  if (tag === 60) {
    if (text === '(0/0)') return { kind: 'number', value: Number.NaN, phase };
    if (text === '(1/0)') return { kind: 'number', value: Number.POSITIVE_INFINITY, phase };
    if (text === '(-1/0)') return { kind: 'number', value: Number.NEGATIVE_INFINITY, phase };
    if (text === '(-0.0)') return { kind: 'number', value: -0, phase };
    return { kind: 'number', value: Number(text), raw: text, phase };
  }
  if (tag === 244) return { kind: 'boolean', value: text === 'C', phase };
  return { kind: 'unknown', value: null, tag, phase };
}

/** The shell's `decodeData`: a keyed byte transform over the small sealed table. */
function decodeData(encodedConstants, alphabet, position, length, seed) {
  const encoded = encodedConstants.get(position);
  if (encoded === undefined || encoded.length !== length) throw new Error('decodeData: position/length mismatch');
  const bytes = decodeBase91(encoded, alphabet, true);
  const decoded = Buffer.alloc(bytes.length);
  for (let index = 0; index < bytes.length; index += 1) {
    seed = (seed * 463 + Math.floor(seed / 17) + 65 + (index + 1) * 8) % MODULUS;
    const value = mod((bytes[index] - mod(seed + Math.floor(seed / 256), 256)) * 37, 256);
    decoded[index] = Math.floor(value / 8) + mod(value, 8) * 32;
  }
  const tag = decoded[decoded.length - 1];
  const text = decoded.slice(0, -1).toString('latin1');
  if (tag === 209) return { kind: 'string', value: text };
  if (tag === 181) {
    if (text === '(0/0)') return { kind: 'number', value: Number.NaN };
    if (text === '(1/0)') return { kind: 'number', value: Number.POSITIVE_INFINITY };
    if (text === '(-1/0)') return { kind: 'number', value: Number.NEGATIVE_INFINITY };
    if (text === '(-0.0)') return { kind: 'number', value: -0 };
    return { kind: 'number', value: Number(text), raw: text };
  }
  if (tag === 103) return { kind: 'boolean', value: text === '\x96' };
  return { kind: 'unknown', value: null, tag };
}

/** Everything the shell would compute, without running it. */
function decodeShell(source) {
  const shell = {
    alphabet: readAlphabet(source, 'alphabet'),
    graphAlphabet: readAlphabet(source, 'graphAlphabet'),
    constantAlphabet: readAlphabet(source, 'constantAlphabet'),
    encodedConstants: readKeyedTable(source, 'encodedConstants'),
    decodedStrings: readKeyedTable(source, 'decodedStrings'),
    sealed: readNamedTable(source, 'sealed'),
    packedProgram: (findBindingLiteral(source, 'packedProgram') || {}).value || null,
    programConstantData: (findBindingLiteral(source, 'programConstantData') || {}).value || null,
  };

  if (!shell.packedProgram) return { shell, decoded: null, error: 'no packed program found' };
  if (!shell.graphAlphabet) return { shell, decoded: null, error: 'no graph alphabet found' };

  let prepared;
  let key;
  let programs;
  try {
    const graphResult = decodeProgramGraph(shell.packedProgram, shell.graphAlphabet);
    programs = graphResult.graph;
    key = graphResult.key;
    prepared = prepareProgramGraph(programs[0]);
  } catch (error) {
    return { shell, decoded: null, error: `graph: ${error.message}` };
  }

  const constants = [];
  const constantErrors = [];
  for (const [rawIndex, encoded] of Object.entries(prepared.encodedConstants)) {
    const index = Number(rawIndex);
    if (typeof encoded !== 'string' || encoded.length < 2) continue;
    try {
      const value = makeProgramConstant({
        encoded: Buffer.from(encoded.slice(1), 'latin1'),
        index,
        hash: prepared.hashes ? prepared.hashes[index] || 0 : 0,
        key,
        data: shell.programConstantData || '',
        alphabet: shell.constantAlphabet,
      });
      constants.push({ index, encoded, ...value });
    } catch (error) {
      constantErrors.push({ index, encoded, error: error.message });
    }
  }
  constants.sort((left, right) => left.index - right.index);

  return {
    shell,
    decoded: {
      programs: programs.length,
      instructionCount: prepared.instructions.length,
      instructions: prepared.instructions,
      arguments: prepared.arguments,
      hashes: prepared.hashes,
      graph: programs[0],
      key,
      constants,
      constantErrors,
      decodedStrings: Object.fromEntries(shell.decodedStrings),
      otherPrograms: programs.slice(1),
    },
    error: null,
  };
}

module.exports = {
  mod,
  decodeShell,
  decodeBase91,
  decompress,
  deserialize,
  decodeProgramGraph,
  prepareProgramGraph,
  makeProgramConstant,
  decodeData,
  readLuaString,
  readKeyedTable,
  readNamedTable,
  readAlphabet,
};
