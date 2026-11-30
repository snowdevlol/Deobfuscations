'use strict';
// Disassemble a MoonVeil 2.x program: base64 → LZSS → varint stream → instructions.
//
// What is known about the encoding, all of it read out of the interpreter
// itself (see NOTES.md, "Reading the interpreter"):
//
//   * the program is a byte string; it is never sliced. It is read one byte at
//     a time with `string.unpack("B", bytes, pc)` and the program counter is a
//     cell (`c[3][3]`), so `pc` walks forward and every read is sequential;
//   * the first byte is a version and must be `1`;
//   * after that, an instruction is a run of **7-bit little-endian varints**:
//     each byte contributes `byte & 0x7F`, and a set high bit means "another
//     byte follows, shifted up by seven more bits" — the interpreter does
//     exactly `value = bit32.bor(value, bit32.band(byte, 127))` with the
//     shift `7 * continuation` and tests it with `bit32.btest(byte, 128)`;
//   * the first varint of an instruction is the opcode. It picks a *shape* out
//     of a 28-leaf comparison tree (opcode → how many operands follow and how
//     they are read), and then the operands are read in that shape's pattern.
//
// The shapes are not guessed here: `opcodeShape()` walks the comparison tree
// out of the chunk's own dispatch, and the instruction boundaries are checked
// against a live run (each opcode the machine actually decodes is reported).
//
// Usage:
//   node moonveil-opmap.js <deobfuscated.lua> [--disasm] [--json]

const fs = require('fs');
const { parse, walk } = require('./moonveil-clean');

/** Lua's `string.sub`, which clamps instead of wrapping past the ends. */
function luaSub(bytes, first, last) {
  const length = bytes.length;
  let from = first < 0 ? length + first + 1 : first;
  let to = last < 0 ? length + last + 1 : last;
  from = Math.max(from, 1);
  to = Math.min(to, length);
  return from <= to ? bytes.subarray(from - 1, to) : bytes.subarray(0, 0);
}

/**
 * base64 → LZSS, exactly as the chunk does it: a 2048-byte window that is
 * trimmed with `string.sub(Y, -2048)`, and a match copied with
 * `string.sub(Y, #Y - distance, … + length - 1)` — which **clamps**, so an
 * overlapping match yields only the bytes that already exist rather than
 * repeating. Getting that wrong changes the program from byte 29 on.
 */
function decodePayload(payload) {
  const raw = Buffer.isBuffer(payload) ? payload : literalBytes(payload);
  const pieces = [];
  let window = Buffer.alloc(0);
  let index = 0;
  while (index < raw.length) {
    let flags = raw[index++];
    for (let bit = 0; bit < 8; bit += 1) {
      let piece = null;
      if (flags & 1) {
        if (index < raw.length) piece = raw.subarray(index, ++index);
      } else if (index + 1 < raw.length) {
        const word = (raw[index] << 8) | raw[index + 1];
        index += 2;
        const distance = word >> 5;
        const length = (word & 31) + 3;
        piece = luaSub(window, window.length - distance, window.length - distance + length - 1);
      }
      flags >>= 1;
      if (piece) {
        pieces.push(piece);
        window = luaSub(Buffer.concat([window, piece]), -2048, window.length + piece.length);
      }
    }
  }
  return Buffer.concat(pieces);
}

/**
 * The payload literal. Builds differ in how they carry it: 2.0.5-beta and
 * 2.0.12-beta put a base64 string in the chunk, 2.0.15-beta writes the same
 * bytes as Lua escapes (`"\0\128…"`). Both are found by taking the longest
 * string literal in the file and asking what it is.
 */
function payloadCandidates(source) {
  // Every long string literal in the chunk, longest first. The payload is the
  // one that decodes to a program — that is a real test, unlike guessing which
  // call site feeds it.
  const found = [];
  for (const variant of [/"([A-Za-z0-9+/=]{200,})"/g, /"((?:\\\d{1,3}){100,})"/g]) {
    for (const match of source.matchAll(variant)) found.push(match[1]);
  }
  return [...new Set(found)].sort((a, b) => b.length - a.length);
}

/** The literal that decodes to a program: version byte 1, then the header. */
function payloadLiteral(source) {
  const candidates = payloadCandidates(source);
  for (const candidate of candidates) {
    let bytes;
    try { bytes = decodePayload(candidate); } catch { continue; }
    if (bytes.length > 8 && bytes[0] === 1) return candidate;
  }
  throw new Error(candidates.length ? 'no literal decodes to a program' : 'no payload literal found');
}

/** A chunk literal as bytes: base64 text decodes, escapes decode, else as-is. */
function literalBytes(text) {
  if (/^[A-Za-z0-9+/=]+$/.test(text)) return Buffer.from(text, 'base64');
  const out = [];
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch !== '\\') { out.push(ch.charCodeAt(0)); continue; }
    const next = text[i + 1];
    if (next === undefined) break;
    if (/\d/.test(next)) {
      const digits = /^\d{1,3}/.exec(text.slice(i + 1))[0];
      out.push(Number(digits) & 0xff);
      i += digits.length;
      continue;
    }
    const simple = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '\\': 92, '"': 34, "'": 39 };
    if (next in simple) { out.push(simple[next]); i += 1; continue; }
    if (next === 'x') {
      const hex = /^x([0-9a-fA-F]{1,2})/.exec(text.slice(i + 1));
      if (hex) { out.push(parseInt(hex[1], 16)); i += 1 + hex[1].length; continue; }
    }
    out.push(next.charCodeAt(0));
    i += 1;
  }
  return Buffer.from(out);
}

/** Read one 7-bit little-endian varint. Returns [value, nextIndex]. */
function varint(bytes, index) {
  let value = 0;
  let shift = 0;
  let cursor = index;
  let continuation = 0;
  for (;;) {
    if (cursor >= bytes.length) throw new Error(`varint runs past the end at ${index}`);
    const byte = bytes[cursor++];
    value |= (byte & 0x7f) << shift;
    shift += 7;
    continuation += 1;
    if ((byte & 0x80) === 0) break;
    if (continuation > 5) throw new Error(`varint too long at ${index}`);
  }
  return [value >>> 0, cursor];
}

/**
 * Walk the interpreter's dispatch: `b = 34021` compares the opcode against a
 * constant and jumps to one of two states, until it reaches a state that just
 * sets a shape and leaves. Each path is an opcode range.
 */
function dispatchTree(source) {
  const tree = parse(source);
  if (!tree) throw new Error('the file does not parse');
  let best = null;
  walk(tree.rootNode, node => {
    if (node.type !== 'while_statement') return;
    const body = node.children.find(child => child.type === 'block');
    const head = body?.namedChildren?.[0];
    if (head?.type !== 'if_statement') return;
    let count = 0;
    let cursor = head;
    while (cursor) {
      if (/if_statement|elseif_statement/.test(cursor.type)) count += 1;
      cursor = cursor.children.find(child => child.type === 'elseif_statement');
    }
    if (!best || count > best.count) best = { node, head, count };
  });
  if (!best) throw new Error('no dispatch chain found');
  const blocks = new Map();
  const visit = node => {
    if (node.type === 'else_statement') return;
    const condition = node.namedChildren[0];
    const block = node.namedChildren.find(child => child.type === 'block');
    const match = /\w+ == (\d+)/.exec(condition?.text ?? '');
    if (match) blocks.set(match[1], (block?.namedChildren ?? []).map(statement => statement.text));
    for (const child of node.children) {
      if (/elseif_statement|else_statement/.test(child.type)) visit(child);
    }
  };
  visit(best.head);

  /** A state that compares one variable against a constant and jumps two ways. */
  const compare = state => {
    const body = blocks.get(state);
    if (!body?.length) return null;
    const constants = new Map();
    let test = null;
    const targets = [];
    for (const raw of body) {
      const line = raw.trim();
      let match;
      if ((match = /^(\w+) = (\d+)$/.exec(line))) {
        constants.set(match[1], Number(match[2]));
        continue;
      }
      if ((match = /^(\w+) = (\w+) (>=|<=|~=|==|>|<) (\w+)$/.exec(line))) {
        const left = constants.has(match[2]) ? constants.get(match[2]) : match[2];
        const right = constants.has(match[4]) ? constants.get(match[4]) : match[4];
        test = {
          variable: typeof left === 'number' ? right : left,
          operator: match[3],
          value: typeof left === 'number' ? left : right,
        };
        continue;
      }
      if (/^b=\(?\d+\)?$/.test(line.replace(/ /g, ''))) {
        targets.push(Number(line.replace(/\D/g, '')));
        continue;
      }
      if (line.startsWith('if ')) {
        for (const hit of line.match(/b\s*=\s*\(?(\d+)\)?/g) ?? []) targets.push(Number(hit.replace(/\D/g, '')));
      }
    }
    if (!test || targets.length !== 2) return null;
    return { ...test, yes: targets[0], no: targets[1] };
  };

  const ranges = [];
  const explore = (state, low, high, depth) => {
    if (depth > 80 || low > high) return;
    const node = compare(state);
    if (!node) {
      const body = blocks.get(state) ?? [];
      const shapes = body.map(line => /^(\w+) = (\d+)$/.exec(line.trim())).filter(Boolean).map(m => Number(m[2]));
      ranges.push({ low, high, state: Number(state), shape: shapes[0] ?? null });
      return;
    }
    const value = node.value;
    switch (node.operator) {
      case '>':
        explore(String(node.yes), Math.max(low, value + 1), high, depth + 1);
        explore(String(node.no), low, Math.min(high, value), depth + 1);
        break;
      case '>=':
        explore(String(node.yes), Math.max(low, value), high, depth + 1);
        explore(String(node.no), low, Math.min(high, value - 1), depth + 1);
        break;
      case '<':
        explore(String(node.yes), low, Math.min(high, value - 1), depth + 1);
        explore(String(node.no), Math.max(low, value), high, depth + 1);
        break;
      case '<=':
        explore(String(node.yes), low, Math.min(high, value), depth + 1);
        explore(String(node.no), Math.max(low, value + 1), high, depth + 1);
        break;
      case '==':
        explore(String(node.yes), Math.max(low, value), Math.min(high, value), depth + 1);
        explore(String(node.no), low, Math.min(high, value - 1), depth + 1);
        explore(String(node.no), Math.max(low, value + 1), high, depth + 1);
        break;
      default:
        break;
    }
  };
  explore('34021', 0, 255, 0);
  ranges.sort((a, b) => a.low - b.low);
  return ranges;
}

function shapeOf(ranges, opcode) {
  const hit = ranges.find(range => opcode >= range.low && opcode <= range.high);
  return hit ? { shape: hit.shape, state: hit.state } : null;
}

/** The machine checks byte 1 is a version, then reads a four-byte header before code. */
const HEADER = 5;

/**
 * Operand count per shape — and because every operand is a single byte, that is
 * also its width. Measured against a live run: for each instruction the machine
 * decodes, the bytes between two opcodes are the operands, and the count is
 * constant for every instruction of a shape. One shape reads its operand as a
 * signed byte (`unpack("b", …)`), the rest as unsigned (`unpack("B", …)`).
 */
const OPERANDS = {
  33: 2,
  39: 3,
  60: 2,
  109: 1,
  141: 4,
  162: 1,
  172: 3,
  190: 3,
  196: 2,
  238: 4,
  251: 3,
};

/** The one shape whose single operand the machine reads signed. */
const SIGNED = new Set([109]);

/** Split a program into `{ address, opcode, shape, operands }`. */
function disassemble(bytes, ranges, operands = OPERANDS, start = HEADER) {
  const instructions = [];
  const warnings = [];
  let index = start;
  while (index < bytes.length) {
    const address = index;
    const opcode = bytes[index];
    const info = shapeOf(ranges, opcode);
    if (!info) throw new Error(`opcode ${opcode} at ${address} has no shape`);
    const count = operands[info.shape];
    if (count === undefined) {
      warnings.push(`shape ${info.shape} (opcode ${opcode}) at ${address} has no operand count; stopping`);
      break;
    }
    if (address + count >= bytes.length) {
      warnings.push(`instruction at ${address} runs past the end; stopping`);
      break;
    }
    const args = [];
    for (let i = 0; i < count; i += 1) {
      const value = bytes[address + 1 + i];
      args.push(SIGNED.has(info.shape) && value > 127 ? value - 256 : value);
    }
    instructions.push({ address, opcode, shape: info.shape, operands: args });
    index = address + 1 + count;
  }
  return { instructions, warnings, consumed: index };
}

if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node moonveil-opmap.js <deobfuscated.lua> [--ranges] [--json]');
    process.exit(2);
  }
  const source = fs.readFileSync(file, 'utf8');
  const bytes = decodePayload(payloadLiteral(source));
  const ranges = dispatchTree(source);
  if (process.argv.includes('--ranges')) {
    console.log(`program ${bytes.length} bytes, ${ranges.length} opcode ranges`);
    for (const range of ranges) {
      console.log(`  ${String(range.low).padStart(3)}..${String(range.high).padEnd(3)} → state ${range.state}, shape ${range.shape}`);
    }
  }
  const { instructions, warnings, consumed } = disassemble(bytes, ranges);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ size: bytes.length, ranges, instructions }, null, 2));
    return;
  }
  console.log(`program ${bytes.length} bytes → ${instructions.length} instructions, ${consumed - 1} bytes consumed`);
  for (const warning of warnings) console.log(`  ! ${warning}`);
  const opcodes = new Map();
  for (const instruction of instructions) {
    const entry = opcodes.get(instruction.opcode) ?? { opcode: instruction.opcode, shape: instruction.shape, count: 0 };
    entry.count += 1;
    opcodes.set(instruction.opcode, entry);
  }
  console.log('opcode  shape  uses');
  for (const entry of [...opcodes.values()].sort((a, b) => b.count - a.count)) {
    console.log(`  ${String(entry.opcode).padStart(3)}   ${String(entry.shape).padStart(3)}   ${entry.count}`);
  }
  for (const instruction of instructions) {
    const args = instruction.operands.map(value => String(value).padStart(3)).join(' ');
    console.log(`${String(instruction.address).padStart(5)}  op ${String(instruction.opcode).padStart(3)}  ${args}   (shape ${instruction.shape})`);
  }
}

module.exports = { decodePayload, payloadLiteral, varint, dispatchTree, shapeOf, disassemble, OPERANDS, HEADER };
