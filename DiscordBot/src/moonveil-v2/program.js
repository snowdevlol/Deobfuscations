'use strict';
// The program, as instructions with named operands.
//
// The disassembler reads the instruction *stream*; this reads the instruction
// *descriptors* the machine builds for it, which is where the operands stop
// being four bytes and become values. The decoder fills one table per
// instruction and the machine then reads it by key:
//
//     p = {}                 -- the descriptor
//     p[734] = m             -- the opcode, under the key the machine calls 734
//     p[14676] = 0 …         -- nine operand slots, zeroed
//
//     m = g[j]               -- dispatch: the descriptor of instruction j
//     n = m[734]             -- its opcode
//
// Nothing here is specific to one build. The opcode key is found by reading the
// dispatch (`n = m[<key>]`), the slot keys are the ones that same decoder zeroes
// in the block that writes `[<key>] = <the opcode variable>`, and the *order* of
// the slots is observed — the decoder stores them one at a time, in operand
// order, so a probe on each store records the order rather than assuming it:
//
//     shape 196 (two operands)  → 14676, 61336        = A, B
//     shape 141 (four)          → 14676, 61336, 60458, 24972 = A, B, C, D
//     shape 251 (three)         → 14676, 61336, 24972  = A, B, D
//
// The last line is why this is measured and not guessed: a three-operand shape
// is not A, B, C here.
//
// Reading the descriptors means running the machine, which is what the MoonVeil
// engine already does and what an operator opts into. Nothing from the probe is
// executed on the host; the probe only prints, and the run is bounded.
//
// Usage: node moonveil-program.js <deobfuscated.lua> [--json]

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// A state head is a comparison against a literal, in either of the two shapes
// these builds use. A linear chain names a state by equality (`elseif b == 951
// then`); a binary search names it by range (`elseif b < 951 then`, and on some
// builds `b <= 951` or `b > 951`). It is the same machine either way — the
// descriptor, the decoder and the instruction bodies are written the same — so
// both are read here. The equality form keeps its number as the key; the range
// form gets `#n`, because a range is not a state number until the machine says
// which value it was entered with.
const NUMBER = String.raw`(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)`;
const HEAD_RE = new RegExp(`^(\\s*)(if|elseif)\\s+([\\w.]+)\\s*(==|~=|<=|>=|<|>)\\s*(${NUMBER})\\s+then\\s*$`);

/** A literal the machine wrote: hex, binary or decimal, as a number. */
function numberOf(text) {
  const value = String(text);
  if (/^0[xX]/.test(value)) return Number.parseInt(value.slice(2), 16);
  if (/^0[bB]/.test(value)) return Number.parseInt(value.slice(2), 2);
  return Number(value);
}

/** States of the dispatch chain: number (or `#n`) → trimmed statements. */
function statesOf(source) {
  const states = new Map();
  let current = null;
  let offset = 0;
  let unnamed = 0;
  for (const line of String(source ?? '').split('\n')) {
    const head = HEAD_RE.exec(line);
    if (head) {
      current = [];
      // Where the block starts, in characters: a probe is spliced by position,
      // not by a `      elseif b == N then` string that only one shape has.
      current.head = line;
      current.start = offset;
      current.bodyStart = offset + line.length + 1;
      current.variable = head[3];
      current.operator = head[4];
      current.value = numberOf(head[5]);
      current.raw = [];
      states.set(head[4] === '==' ? head[5] : `#${++unnamed}`, current);
    } else if (current && /^\s*end\s*,\s*\w+\s*=\s*function/.test(line)) {
      current = null;
    } else if (current) {
      current.push(line.trim());
      current.raw.push(line);
    }
    offset += line.length + 1;
  }
  for (const body of states.values()) {
    while (body.length && /^(end|else)$/.test(body[body.length - 1])) {
      body.pop();
      if (body.raw.length) body.raw.pop();
    }
  }
  return states;
}

/** The indent a probe inside this block takes: the head's own plus two. */
function indentOf(body) {
  return `${/^(\s*)/.exec(body?.head ?? '')[1]}  `;
}

/** The state that fetches an instruction: `m = g[j]` then `n = m[<opcode key>]`. */
function dispatchOf(states) {
  for (const [number, body] of states) {
    const text = body.join(' ');
    const read = /(\w+) = (\w+)\[(\w+)\]/.exec(text);
    if (/\w+ = \w+\[\w+\]/.test(text) && read) {
      const fetch = /^(\w+) = (\w+)\[(\w+)\]$/.exec(body[0] || '');
      const opcode = new RegExp(`^(\\w+) = (\\w+)\\[(${NUMBER})\\]$`).exec(body[1] || '');
      if (fetch && opcode) {
        return {
          state: /^\d+$/.test(number) ? Number(number) : number,
          key: String(numberOf(opcode[3])),
          descriptor: fetch[1],
          instructions: fetch[2],
          index: fetch[3],
          opcode: opcode[1],
          body,
        };
      }
    }
  }
  throw new Error('no dispatch state (one that reads an instruction and its opcode)');
}

/**
 * The decoder block: it starts the descriptor as `{}`, writes the opcode under
 * the same key the dispatcher reads, and zeroes every operand slot.
 */
function decoderOf(states, dispatch) {
  for (const [number, body] of states) {
    const init = body.findIndex(line => /^\w+ = \{\}$/.test(line));
    if (init < 0) continue;
    const target = /^(\w+) = \{\}$/.exec(body[init])[1];
    const write = new RegExp(`^${target}\\[${dispatch.key}\\] = (\\w+)$`).exec(body[init + 1] || '');
    if (!write) continue;
    const slots = [];
    for (const line of body.slice(init + 2)) {
      const zeroed = new RegExp(`^${target}\\[(${NUMBER})\\] = \\w+$`).exec(line);
      if (!zeroed) continue;
      slots.push(String(numberOf(zeroed[1])));
    }
    if (slots.length < 2) continue;
    return {
      state: /^\d+$/.test(number) ? Number(number) : number,
      descriptor: target,
      opcodeVariable: write[1],
      slots,
      variable: body.variable || 'b',
      body,
    };
  }
  throw new Error('no decoder block (one that builds the instruction descriptor)');
}

/** The variable a state sets to a number just before jumping into the decoder. */
function shapeVariableOf(states, decoder, dispatch, stateNumber = decoder.state) {
  const stateVar = decoder.variable || 'b';
  const target = String(stateNumber ?? '');
  if (target) {
    const jump = new RegExp(`^${stateVar} = \\(?${target}\\)?$`);
    for (const body of states.values()) {
      const at = body.findIndex(line => jump.test(line));
      if (at < 0) continue;
      // The shape is the number that was put somewhere just before the jump.
      for (let index = at - 1; index >= 0; index -= 1) {
        const assign = /^(\w+) = (\d+)$/.exec(body[index]);
        if (assign && assign[1] !== stateVar) return assign[1];
      }
      const assign = body.map(line => /^(\w+) = (\d+)$/.exec(line)).find(hit => hit && hit[1] !== stateVar);
      if (assign) return assign[1];
    }
  }
  // Fall back to the dispatcher's own opcode variable name: some builds keep the
  // shape in the same register the opcode was read into.
  return dispatch.opcode;
}

/** Slot keys → A, B, C… in order of first appearance, smallest shape first. */
function letterSlots(orders) {
  const sorted = [...orders.entries()].sort((a, b) => a[1].length - b[1].length);
  const names = new Map();
  let letter = 'A'.charCodeAt(0);
  for (const [, keys] of sorted) {
    for (const key of keys) {
      if (names.has(key)) continue;
      names.set(key, String.fromCharCode(letter));
      letter += 1;
    }
  }
  return names;
}

/**
 * The state number of the decoder, when the chunk does not spell it in the head.
 *
 * A range `elseif b < 52132 then` addresses a set of values, not a state, so the
 * number is not in the text. It is in the machine: one probe at that block's
 * door prints the state variable the first time the decoder runs, and that is
 * the number every jump into it uses.
 */
function stateNumberOf(source, decoder, options = {}) {
  if (/^\d+$/.test(String(decoder.state))) return String(decoder.state);
  const body = decoder.body;
  if (!body || typeof body.bodyStart !== 'number') return null;
  const indent = indentOf(body);
  const probeText = `${indent}print("S\\t" .. tostring(${decoder.variable || 'b'}))\n`;
  const instrumented = source.slice(0, body.bodyStart) + probeText + source.slice(body.bodyStart);
  let stdout = '';
  try {
    stdout = runChunkText(instrumented, options);
  } catch {
    return null;
  }
  for (const line of String(stdout).split('\n')) {
    const hit = /^S\t(-?\d+)\r?$/.exec(line);
    if (hit) return hit[1];
  }
  return null;
}

/** Run one instrumented chunk under `luau` and hand back what it printed. */
function runChunkText(text, options = {}) {
  const probePath = path.join(options.tmpDir || os.tmpdir(), `moonveil-program-${process.pid}.lua`);
  fs.writeFileSync(probePath, text, { mode: 0o600 });
  try {
    const binary = options.LUAU_BIN || process.env.LUAU_BIN || 'luau';
    const run = spawnSync(binary, [probePath], {
      encoding: 'utf8',
      timeout: options.timeoutMs || 180000,
      maxBuffer: 128 * 1024 * 1024,
    });
    if (run.error) throw new Error(`could not run ${binary}: ${run.error.message}`);
    return run.stdout || '';
  } finally {
    fs.rmSync(probePath, { force: true });
  }
}

/** Apply `{ at, text }` edits to a string, right to left so offsets hold. */
function splice(text, edits) {
  let out = text;
  for (const edit of [...edits].sort((a, b) => b.at - a.at)) {
    out = out.slice(0, edit.at) + edit.text + out.slice(edit.at);
  }
  return out;
}

/**
 * Instrument a chunk: one probe per decoded instruction, one per operand store.
 *
 * Everything is spliced by character offset, because the probes have to land in
 * blocks that only exist in one shape of the dispatch: a `      elseif b == N
 * then` marker is not there when the same block is reached through `b < N`.
 */
function probe(source, options = {}) {
  const states = statesOf(source);
  const dispatch = dispatchOf(states);
  const decoder = decoderOf(states, dispatch);
  const stateNumber = options.stateNumber ?? (String(decoder.state).startsWith('#') ? null : String(decoder.state));
  if (!stateNumber) throw new Error('the decoder state has no number (this chunk addresses states by range)');
  if (!dispatch.body || typeof dispatch.body.bodyStart !== 'number') throw new Error('the dispatch state has no body to probe');
  if (!decoder.body || typeof decoder.body.bodyStart !== 'number') throw new Error('the decoder state has no body to probe');
  const shapeVariable = shapeVariableOf(states, decoder, dispatch, stateNumber);
  const slotSet = new Set(decoder.slots);
  const edits = [];

  // The descriptor is complete by the time the dispatcher reads it, so that is
  // where the operands are worth printing: opcode, shape and every slot value.
  const dispatchIndent = indentOf(dispatch.body);
  const slots = decoder.slots.map(key => ` .. "\t" .. ${typeOf(`${dispatch.descriptor}[${key}]`)}`).join('');
  const descriptorProbe = `${dispatchIndent}print("P\t" .. tostring(${dispatch.instructions}) .. "\t" .. tostring(${dispatch.index}) .. "\t" .. tostring(${dispatch.opcode})${slots})\n`
    // Every instruction of a body, not only the ones that ran: the machine
    // decodes lazily, but the body it is decoding is already a table, and that
    // table is the program. Without this a branch that never executed would be
    // missing from the lift and nothing would say so.
    + `${dispatchIndent}if __body ~= ${dispatch.instructions} then __body = ${dispatch.instructions}\n`
    + `${dispatchIndent}  for __i, __d in pairs(${dispatch.instructions}) do print("G\t" .. tostring(${dispatch.instructions}) .. "\t" .. tostring(__i) .. "\t" .. tostring(__d[${dispatch.key}])`
    + decoder.slots.map(key => ` .. "\t" .. ${typeOf(`__d[${key}]`)}`).join('') + ') end\n'
    + `${dispatchIndent}end\n`
    + `${dispatchIndent}do local bf = {} for k, v in pairs(${REGISTERS}) do bf[#bf + 1] = tostring(k) .. "=" .. type(v) .. ":" .. tostring(v) end `
    + `table.sort(bf) print("D\t" .. tostring(${dispatch.index}) .. "\t" .. table.concat(bf, "\\1")) end\n`;
  // The descriptor is only readable after the dispatcher has fetched it, so the
  // probe goes after those two lines rather than at the top of the state.
  const fetched = (dispatch.body.raw?.[0]?.length ?? 0) + (dispatch.body.raw?.[1]?.length ?? 0) + 2;
  edits.push({ at: dispatch.body.bodyStart + fetched, text: descriptorProbe });

  // The decoder's door: which instruction is being decoded, and in which shape.
  edits.push({
    at: decoder.body.bodyStart,
    text: `${indentOf(decoder.body)}print("I\t" .. tostring(${decoder.opcodeVariable}) .. "\t" .. tostring(${shapeVariable}))\n`,
  });

  // Operand order: one probe per store, in the order the decoder performs them.
  // The block that builds the descriptor writes the slots too — with zeros,
  // before any operand is read. Those writes are not operands.
  for (const [number, body] of states) {
    if (String(number) === String(decoder.state) || body === decoder.body) continue;
    if (typeof body.bodyStart !== 'number') continue;
    const stores = body.filter(line => {
      const store = new RegExp(`^\\w+\\[(${NUMBER})\\] = \\w+$`).exec(line);
      return store && slotSet.has(String(numberOf(store[1])));
    });
    if (!stores.length) continue;
    const indent = indentOf(body);
    const probes = stores.map(line => {
      const store = new RegExp(`^\\w+\\[(${NUMBER})\\] = (\\w+)$`).exec(line);
      return `${indent}print("O\t${numberOf(store[1])}\t" .. ${typeOf(store[2])})\n`;
    }).join('');
    edits.push({ at: body.bodyStart, text: probes });
  }
  let instrumented = splice(source, edits);

  // `__body` remembers which instruction array has been dumped, so the probe
  // prints each body once instead of on every instruction it runs. It goes in
  // the declaration of the function that holds the dispatch — the one that
  // declares the state variable — not in whichever `local` comes first.
  const stateVar = decoder.variable || 'b';
  const declaration = /(^[ \t]*local ([\w, ]+)$)/gm;
  let match;
  let chosen = null;
  while ((match = declaration.exec(instrumented)) !== null) {
    if (match.index > decoder.body.start) break;
    const names = match[2].split(',').map(name => name.trim());
    if (names.includes(stateVar)) chosen = { index: match.index, text: match[1] };
  }
  if (chosen) {
    const after = chosen.index + chosen.text.length;
    instrumented = `${instrumented.slice(0, after)}\n  local __body${instrumented.slice(after)}`;
  }
  return { instrumented, dispatch, decoder, shapeVariable, stateNumber };
}

/** The register file the instruction bodies read and write. */
const REGISTERS = 'd';

/** A value with its type, so a string constant and a number stay distinct. */
function typeOf(expression) {
  return `tostring(type(${expression})) .. ":" .. tostring(${expression})`;
}

function decodeValue(text) {
  const split = /^([a-z]+):([\s\S]*)$/.exec(text);
  if (!split) return text;
  const [, kind, value] = split;
  if (kind === 'number') return Number(value);
  if (kind === 'nil') return null;
  if (kind === 'boolean') return value === 'true';
  return value;
}

/**
 * Run the probe and read back: the operand order of every shape, and every
 * instruction the machine decoded with its operands resolved.
 */
function dump(file, options = {}) {
  const source = typeof file === 'string' && file.includes('\n') ? file : fs.readFileSync(file, 'utf8');
  // A chunk that addresses states by range does not carry the decoder's number
  // in its text, and the probe needs it to find the shape. The machine is asked
  // for that one number first; everything else is read in the same run as before.
  const states = statesOf(source);
  const found = decoderOf(states, dispatchOf(states));
  const stateNumber = stateNumberOf(source, found, options);
  if (!stateNumber) throw new Error('the decoder state has no number (this chunk addresses states by range)');
  const { instrumented, decoder } = probe(source, { stateNumber });
  const stdout = runChunkText(instrumented, options);

  const orders = new Map();
  const decoded = new Map();
  const instructions = [];
  // Every instruction of every body the machine entered, decoded or not.
  const complete = new Map();
  let pending = null;
  const finish = () => {
    if (!pending) return;
    if (pending.slots.length && !orders.has(pending.shape)) orders.set(pending.shape, pending.slots.slice());
    decoded.set(`${pending.opcode}`, pending.shape);
    pending = null;
  };
  for (const line of stdout.split('\n')) {
    if (!line.includes('\t')) continue;
    const parts = line.split('\t');
    if (parts[0] === 'I') {
      finish();
      pending = { opcode: Number(parts[1]), shape: Number(parts[2]), slots: [] };
      continue;
    }
    if (parts[0] === 'O' && pending) { pending.slots.push(parts[1]); continue; }
    if (parts[0] === 'G') {
      const body = parts[1];
      const index = Number(parts[2]);
      if (!complete.has(body)) complete.set(body, new Map());
      const values = parts.slice(4).map(decodeValue);
      const operands = new Map();
      decoder.slots.forEach((key, position) => operands.set(key, values[position]));
      complete.get(body).set(index, { opcode: Number(parts[3]), operands });
      continue;
    }
    if (parts[0] === 'D') {
      // A snapshot of the register file as this instruction starts.
      const registers = new Map();
      for (const entry of (parts[2] ?? '').split('\u0001')) {
        if (!entry) continue;
        const split = entry.indexOf('=');
        if (split < 0) continue;
        registers.set(entry.slice(0, split), decodeValue(entry.slice(split + 1)));
      }
      if (instructions.length) instructions[instructions.length - 1].registers = registers;
      continue;
    }
    if (parts[0] === 'P') {
      const values = parts.slice(4).map(decodeValue);
      const byKey = new Map();
      decoder.slots.forEach((key, index) => byKey.set(key, values[index]));
      instructions.push({ body: parts[1], index: Number(parts[2]), opcode: Number(parts[3]), operands: byKey });
    }
  }
  finish();

  const names = letterSlots(orders);
  const roles = new Map();
  for (const [shape, keys] of orders) roles.set(shape, keys.map(key => names.get(key)));

  const named = instructions.map(entry => {
    const shape = decoded.get(`${entry.opcode}`) ?? null;
    const shapeRoles = roles.get(shape) ?? [];
    const operands = {};
    for (const key of decoder.slots) {
      const name = names.get(key);
      if (!name) continue;
      operands[name] = entry.operands.has(key) ? entry.operands.get(key) : null;
    }
    const ordered = shapeRoles.map(role => operands[role] ?? null);
    return {
      body: entry.body,
      index: entry.index,
      opcode: entry.opcode,
      shape,
      operands: Object.fromEntries(shapeRoles.map(role => [role, operands[role] ?? null])),
      // The operands in the order the decoder read them. A template wants a
      // position, not a letter: the letters are this build's, the order is the
      // machine's.
      args: ordered,
    };
  });

  const registers = instructions.map(entry => entry.registers ?? new Map());
  const out = named.map((entry, index) => ({ ...entry, registers: registers[index] }));
  const bodies = new Map();
  for (const [body, entries] of complete) {
    const list = [];
    for (const [index, entry] of [...entries].sort((a, b) => a[0] - b[0])) {
      const shape = decoded.get(`${entry.opcode}`) ?? null;
      const shapeRoles = roles.get(shape) ?? [];
      const operands = {};
      for (const [key, value] of entry.operands) {
        const name = names.get(key);
        if (name) operands[name] = value;
      }
      list.push({ body, index, opcode: entry.opcode, shape, operands, args: shapeRoles.map(role => operands[role] ?? null) });
    }
    bodies.set(body, list);
  }
  return { slots: Object.fromEntries(names), roles, instructions: out, decoded: instructions, slotKeys: decoder.slots, bodies };
}

if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node moonveil-program.js <deobfuscated.lua> [--json]');
    process.exit(2);
  }
  const result = dump(file);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ slots: result.slots, roles: [...result.roles], instructions: result.instructions }, null, 2));
  } else {
    console.log(`${result.instructions.length} instructions decoded, ${result.roles.size} shapes`);
    console.log('slots:', Object.entries(result.slots).map(([key, name]) => `${name}=${key}`).join(' '));
    for (const [shape, roles] of [...result.roles].sort((a, b) => a[0] - b[0])) {
      console.log(`  shape ${String(shape).padEnd(4)} operands ${roles.join(',')}`);
    }
    for (const entry of result.instructions.slice(0, 12)) {
      const operands = Object.entries(entry.operands).map(([name, value]) => `${name}=${JSON.stringify(value)}`).join(' ');
      console.log(`  ${String(entry.index).padStart(4)}  op ${String(entry.opcode).padStart(3)}  ${operands}`);
    }
  }
}

module.exports = { dump, probe, statesOf, dispatchOf, decoderOf, letterSlots };
