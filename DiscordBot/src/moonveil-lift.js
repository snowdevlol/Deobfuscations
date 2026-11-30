'use strict';
// What each instruction did, checked against what it was supposed to do.
//
// The executor's action states say what an opcode means; the register snapshots
// say what an instruction actually did. Putting them side by side turns a claim
// into a check — a template that disagrees with the run is wrong, and an opcode
// with no template is reported as unmapped instead of guessed at:
//
//     opcode  template            state it was read from
//     95      r[A] = r[B]         65232   o, q = m[14676], m[61336]
//                                         p = d[q]; d[o] = p
//     42      r[A] = (B ~= 0)     44501   p = q == 1; d[o] = p
//
// Templates take operands by *position*, not by letter: the letters in a program
// dump are this build's slot names, while the order is the machine's.
//
// Usage: node moonveil-lift.js <deobfuscated.lua> [--report]

/** The tables the machine keeps outside the register file. */
const GLOBALS = 'c[11][3]';

/**
 * Templates, by opcode. `run(args, read)` returns the writes it predicts, or
 * `null` when the instruction cannot be settled from the snapshot alone — a
 * global lookup needs the globals table, which is not a register.
 *
 * `checkable` says whether the prediction is a claim about register values; a
 * template that only describes a jump has nothing to compare, and is not
 * counted either way.
 */
const TEMPLATES = new Map([
  // MOVE — state 65232: o, q = m[14676], m[61336]; p = d[q]; d[o] = p
  [95, { name: 'MOVE', checkable: true, source: 65232, run: ([A, B], read) => ({ [A]: read(B) }) }],
  // LOADK — the constant operand arrives resolved, so the write is a copy of it
  [248, { name: 'LOADK', checkable: true, source: null, run: ([A, K]) => ({ [A]: K }) }],
  // LOADBOOL — state 44501: r = 1; p = q == r; d[o] = p  (q is the B operand)
  [42, { name: 'LOADBOOL', checkable: true, source: 44501, run: ([A, B]) => ({ [A]: Number(B) !== 0 }) }],
  // NEWTABLE — state 30886: q = {}; p = q; d[o] = p
  [0, { name: 'NEWTABLE', checkable: false, source: 30886, run: ([A]) => ({ [A]: {} }) }],
  // GETGLOBAL — state 56037: q, r = c[11][3], m[7093]; p = q[r]; d[o] = p
  [251, { name: 'GETGLOBAL', checkable: false, source: 56037, run: ([A, name]) => ({ [A]: `${GLOBALS}[${JSON.stringify(name)}]` }) }],
  // JUMP — state 38959: o = m[8077]; j = j + o
  [70, { name: 'JUMP', checkable: false, source: 38959, run: ([, offset]) => ({ jump: offset }) }],
  // CALL — state 23529 branches on B == 0 (tail call); operands are A, B, C, G
  [32, { name: 'CALL', checkable: false, source: 23529, run: ([A, B, C]) => ({ call: { base: A, results: C, arguments: B } }) }],
  // RETURN — state 63413: s = (B - 1) == -1
  [77, { name: 'RETURN', checkable: false, source: 63413, run: ([A, B]) => ({ returnFrom: A, count: B }) }],
  // SETLIST — states 38289/36152 walk the table operand; kept as a copy
  [125, { name: 'SETLIST', checkable: false, source: 38289, run: ([A, B, C]) => ({ setlist: { table: A, from: B, count: C } }) }],
]);

/**
 * Writes between two snapshots: registers whose printed value changed, which is
 * what the probe records. A value written as the same string did not change as
 * far as anything here can tell.
 */
function delta(before, after) {
  const writes = new Map();
  const keys = new Set([...before.keys(), ...after.keys()]);
  for (const key of keys) {
    const from = before.has(key) ? before.get(key) : undefined;
    const to = after.has(key) ? after.get(key) : undefined;
    if (String(from) === String(to)) continue;
    writes.set(key, to);
  }
  return writes;
}

/** Apply one template, or null when its prediction is not a register value. */
function apply(template, args, registers) {
  const read = register => (registers.has(String(register)) ? registers.get(String(register)) : undefined);
  const out = template.run(args, read, registers);
  if (!out) return null;
  for (const [register, value] of Object.entries(out)) {
    // A described write (a global, an index) is not a value to compare.
    if (typeof value === 'string' && !/^table:|^function:|^number:/.test(value) && registers.has(register) === false && Number.isNaN(Number(value))) {
      if (!/^\d+$/.test(register)) return null;
    }
  }
  return out;
}

/** Check every instruction of a captured program against the templates. */
function verify(program) {
  const instructions = program.instructions;
  const results = [];
  const unmapped = new Set();
  let checked = 0;
  let agreed = 0;
  for (let index = 0; index < instructions.length; index += 1) {
    const entry = instructions[index];
    const template = TEMPLATES.get(entry.opcode);
    if (!template) { unmapped.add(entry.opcode); results.push({ ...entry, status: 'unmapped' }); continue; }
    if (!template.checkable) { results.push({ ...entry, status: 'described', name: template.name }); continue; }
    const before = entry.registers;
    const after = instructions[index + 1]?.registers;
    if (!before || !after) { results.push({ ...entry, status: 'no-snapshot', name: template.name }); continue; }
    const predicted = apply(template, entry.args ?? Object.values(entry.operands), before);
    if (!predicted) { results.push({ ...entry, status: 'undecided', name: template.name }); continue; }
    const observed = delta(before, after);
    checked += 1;
    let mismatch = null;
    for (const [register, value] of Object.entries(predicted)) {
      if (!/^\d+$/.test(register)) continue;
      if (String(observed.get(register)) !== String(value)) { mismatch = { register, predicted: value, observed: observed.get(register) }; break; }
    }
    if (mismatch) results.push({ ...entry, status: 'mismatch', name: template.name, mismatch });
    else { agreed += 1; results.push({ ...entry, status: 'agrees', name: template.name }); }
  }
  const named = [...TEMPLATES].filter(([, template]) => template.checkable).length;
  return { results, checked, agreed, unmapped: [...unmapped].sort((a, b) => a - b), checkableOpcodes: named };
}

if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node moonveil-lift.js <deobfuscated.lua> [--report]');
    process.exit(2);
  }
  const program = require('./moonveil-program').dump(file);
  const report = verify(program);
  console.log(`${program.instructions.length} instructions; ${report.checked} checked, ${report.agreed} agree`);
  const counts = new Map();
  for (const entry of report.results) counts.set(entry.status, (counts.get(entry.status) ?? 0) + 1);
  console.log('status:', [...counts].map(([status, count]) => `${status} ${count}`).join(', '));
  console.log(`opcodes with no template: ${report.unmapped.join(', ') || 'none'}`);
  if (process.argv.includes('--report')) {
    for (const entry of report.results) {
      if (entry.status === 'agrees' || entry.status === 'described') continue;
      const args = (entry.args ?? []).map(value => JSON.stringify(value)).join(' ');
      console.log(`  ${entry.status.padEnd(11)} ${String(entry.index).padStart(3)} op ${String(entry.opcode).padStart(3)} [${args}]${entry.mismatch ? `  predicted r${entry.mismatch.register}=${JSON.stringify(entry.mismatch.predicted)} saw ${JSON.stringify(entry.mismatch.observed)}` : ''}`);
    }
  }
}

module.exports = { verify, delta, apply, TEMPLATES };
