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

/** States of the dispatch chain: number → trimmed statements. */
function statesOf(source) {
  const states = new Map();
  let current = null;
  for (const line of source.split('\n')) {
    const head = /^\s*elseif (\w+) == (\d+) then\s*$/.exec(line);
    if (head) {
      current = [];
      states.set(head[2], current);
      continue;
    }
    if (current && /^\s*end\s*,\s*\w+\s*=\s*function/.test(line)) current = null;
    if (current) current.push(line.trim());
  }
  for (const body of states.values()) {
    while (body.length && /^(end|else)$/.test(body[body.length - 1])) body.pop();
  }
  return states;
}

/** The state that fetches an instruction: `m = g[j]` then `n = m[<opcode key>]`. */
function dispatchOf(states) {
  for (const [number, body] of states) {
    const text = body.join(' ');
    const read = /(\w+) = (\w+)\[(\w+)\]/.exec(text);
    if (/\w+ = \w+\[\w+\]/.test(text) && /(\w+) = (\w+)\[[\w.]+\]/.test(body[0] || '') && read) {
      const fetch = /^(\w+) = (\w+)\[(\w+)\]$/.exec(body[0] || '');
      const opcode = /^(\w+) = (\w+)\[(\d+)\]$/.exec(body[1] || '');
      if (fetch && opcode) {
        return { state: Number(number), descriptor: fetch[1], instructions: fetch[2], index: fetch[3], opcode: opcode[1], key: opcode[3] };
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
      const zeroed = new RegExp(`^${target}\\[(\\d+)\\] = \\w+$`).exec(line);
      if (!zeroed) continue;
      slots.push(zeroed[1]);
    }
    if (slots.length < 2) continue;
    return { state: Number(number), descriptor: target, opcodeVariable: write[1], slots };
  }
  throw new Error('no decoder block (one that builds the instruction descriptor)');
}

/** The variable a state sets to a number just before jumping into the decoder. */
function shapeVariableOf(states, decoder, dispatch) {
  for (const body of states.values()) {
    if (!body.some(line => new RegExp(`^b = \\(?${decoder.state}\\)?$`).test(line.replace(/ /g, ' ')))) continue;
    const assign = body.map(line => /^(\w+) = (\d+)$/.exec(line)).find(Boolean);
    if (assign) return assign[1];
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

/** Instrument a chunk: one probe per decoded instruction, one per operand store. */
function probe(source) {
  const states = statesOf(source);
  const dispatch = dispatchOf(states);
  const decoder = decoderOf(states, dispatch);
  const shapeVariable = shapeVariableOf(states, decoder, dispatch);
  const slotSet = new Set(decoder.slots);
  const entry = `      elseif b == ${decoder.state} then\n`;
  if (!source.includes(entry)) throw new Error(`decoder state ${decoder.state} is not in the expected shape`);
  if (!source.includes(`      elseif b == ${dispatch.state} then\n`)) throw new Error(`dispatch state ${dispatch.state} is not in the expected shape`);

  // The descriptor is complete by the time the dispatcher reads it, so that is
  // where the operands are worth printing: opcode, shape and every slot value.
  const at = `      elseif b == ${dispatch.state} then\n`;
  const loaded = `${at}        ${dispatch.descriptor} = ${dispatch.instructions}[${dispatch.index}]\n        ${dispatch.opcode} = ${dispatch.descriptor}[${dispatch.key}]\n`;
  if (!source.includes(loaded)) throw new Error('the dispatch state does not fetch the instruction before reading its opcode');
  const slots = decoder.slots.map(key => ` .. "\\t" .. ${typeOf(`${dispatch.descriptor}[${key}]`)}`).join('');
  // The opcode travels with the values: the descriptors are printed when the
  // machine *runs* an instruction, which is not the order it decodes them in.
  // The instruction array is printed too: one program can hold several function
  // bodies, and an index only means something inside the body it came from.
  const descriptorProbe = '        print("P\\t" .. tostring(' + dispatch.instructions + ') .. "\\t" .. tostring('
    + dispatch.index + ') .. "\\t" .. tostring(' + dispatch.opcode + ')' + slots + ')\n'
    // Every instruction of a body, not only the ones that ran: the machine
    // decodes lazily, but the body it is decoding is already a table, and that
    // table is the program. Without this a branch that never executed would be
    // missing from the lift and nothing would say so.
    + '        if __body ~= ' + dispatch.instructions + ' then __body = ' + dispatch.instructions + '\n'
    + '          for __i, __d in pairs(' + dispatch.instructions + ') do print("G\\t" .. tostring(' + dispatch.instructions + ') .. "\\t" .. tostring(__i) .. "\\t" .. tostring(__d['
    + dispatch.key + '])' + decoder.slots.map(key => ` .. "\\t" .. ${typeOf(`__d[${key}]`)}`).join('') + ') end\n'
    + '        end\n'
    + '        do local bf = {} for k, v in pairs(' + REGISTERS + ') do bf[#bf + 1] = tostring(k) .. "=" .. type(v) .. ":" .. tostring(v) end '
    + 'table.sort(bf) print("D\\t" .. tostring(' + dispatch.index + ') .. "\\t" .. table.concat(bf, "\\1")) end\n';

  // Operand order: one probe per store, in the order the decoder performs them.
  // The descriptor is only readable after the dispatcher has fetched it, so the
  // probe goes after those two lines rather than at the top of the state.
  let instrumented = source
    .replace(loaded, loaded + descriptorProbe)
    .replace(entry, `${entry}        print("I\\t" .. tostring(${decoder.opcodeVariable}) .. "\\t" .. tostring(${shapeVariable}))\n`);

  for (const [number, body] of states) {
    // The block that builds the descriptor writes the slots too — with zeros,
    // before any operand is read. Those writes are not operands.
    if (Number(number) === decoder.state) continue;
    const stores = body.filter(line => {
      const store = /^\w+\[(\d+)\] = \w+$/.exec(line);
      return store && slotSet.has(store[1]);
    });
    if (!stores.length) continue;
    const head = `      elseif b == ${number} then\n`;
    if (!instrumented.includes(head)) continue;
    const probes = stores.map(line => {
      const store = /^\w+\[(\d+)\] = (\w+)$/.exec(line);
      return `        print("O\\t${store[1]}\\t" .. ${typeOf(store[2])})\n`;
    }).join('');
    instrumented = instrumented.replace(head, `${head}${probes}`);
  }
  // `__body` remembers which instruction array has been dumped, so the probe
  // prints each body once instead of on every instruction it runs.
  const declaration = /(\n\s*local [\w, ]+\n)/.exec(instrumented.slice(0, instrumented.indexOf('while true do')));
  const instrumentedWithState = declaration
    ? instrumented.replace(declaration[0], `${declaration[0]}  local __body\n`, 1)
    : instrumented;
  return { instrumented: instrumentedWithState, dispatch, decoder, shapeVariable };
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
  const { instrumented, decoder } = probe(source);
  const probePath = path.join(options.tmpDir || os.tmpdir(), `moonveil-program-${process.pid}.lua`);
  fs.writeFileSync(probePath, instrumented, { mode: 0o600 });
  let stdout;
  try {
    const binary = options.LUAU_BIN || process.env.LUAU_BIN || 'luau';
    const run = spawnSync(binary, [probePath], {
      encoding: 'utf8',
      timeout: options.timeoutMs || 180000,
      maxBuffer: 128 * 1024 * 1024,
    });
    if (run.error) throw new Error(`could not run ${binary}: ${run.error.message}`);
    stdout = run.stdout || '';
  } finally {
    fs.rmSync(probePath, { force: true });
  }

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
