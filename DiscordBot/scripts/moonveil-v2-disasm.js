#!/usr/bin/env node
'use strict';

/**
 * Write the listing for a MoonVeil 2.x program.
 *
 * The listing is what the machine holds, in the machine's own order: every body
 * table, and every instruction the decoder built. It is not a lift and does not
 * pretend to be one — an opcode that has been measured is printed with its name
 * and operands, and an opcode that has not is printed with its number and raw
 * arguments, so the two can never be confused.
 *
 * Usage: moonveil-v2-disasm.js <program.lua> [--out <file>]
 */

const fs = require('fs');
const path = require('path');

const { dump } = require('../src/moonveil-v2/program');
const { BUILDS, profileOf } = require('../src/moonveil-v2/profiles');

/** The names a build has measured, and only that build's. */
function namesOf(label) {
  const version = Object.keys(BUILDS).find(one => String(label).startsWith(one));
  return version ? profileOf(version)?.names ?? {} : {};
}

// The operands each measured opcode carries, as `letter = arg - bias` in the
// descriptor's slot order. Empty for the two that write no register.
const OPERANDS = {
  16: [['A', 2], ['B', 54], ['C', 57]],
  48: [],
  62: [['A', 11], ['B', 38]],
  70: [['A', 7]],
  73: [['A', 59]],
  83: [['A', 17]],
  96: [],
  109: [['A', 42], ['B', 25]],
  126: [['A', 31], ['B', 35]],
  216: [['A', 19], ['B', 22], ['C', 64]],
};

/** The constants an instruction carries past its operands, when it carries one. */
function constants(arguments_) {
  return arguments_
    .slice(0, 10)
    .filter(value => typeof value === 'string' && value.length > 0)
    .map(value => JSON.stringify(value))
    .join(' ');
}

function listing(source, label) {
  const NAMES = namesOf(label);
  const program = dump(source);
  const bodies = [...program.bodies.entries()]
    .map(([id, entries]) => ({ id, entries }))
    .sort((left, right) => right.entries.length - left.entries.length);

  const all = bodies.flatMap(body => body.entries);
  const opcodes = new Set(all.map(entry => entry.opcode));
  const named = [...opcodes].filter(opcode => NAMES[opcode]).sort((left, right) => left - right);

  const lines = [];
  lines.push(`; MoonVeil 2.x program, ${label}`);
  lines.push(`; ${bodies.length} body table(s), ${all.length} instructions decoded, ${opcodes.size} distinct opcodes`);
  lines.push(`; dispatches the trace saw in one run: ${program.instructions.length}`);
  lines.push(`; named by measurement: ${named.map(opcode => `${opcode} ${NAMES[opcode]}`).join(', ')}`);
  lines.push('; the rest are unnamed: their number is printed, with their raw arguments');
  lines.push('; columns: index  opcode  name  operands   "const" for the string an instruction carries');
  lines.push('');

  bodies.forEach((body, position) => {
    lines.push(`; table ${position + 1} — ${body.entries.length} instruction(s)`);
    for (const entry of body.entries) {
      const arguments_ = entry.args ?? [];
      const operands = OPERANDS[entry.opcode];
      const printed = operands
        ? operands.map(([letter, bias]) => `${letter}=${(arguments_[operands.findIndex(([l]) => l === letter)] ?? 0) - bias}`).join(' ')
        : arguments_.slice(0, 4).join(' ');
      const constant = constants(arguments_);
      lines.push(
        `${String(entry.index).padStart(5)}  ${String(entry.opcode).padStart(3)}  ${(NAMES[entry.opcode] ?? '?').padEnd(10)} ${printed}${constant ? `   const ${constant}` : ''}`,
      );
    }
    lines.push('');
  });
  // What each opcode's operands look like, over every instruction decoded. It is
  // the cheapest honest reading of an opcode that has no name yet: which
  // descriptor slots it uses, and how often it appears.
  const usage = new Map();
  for (const entry of all) {
    if (!usage.has(entry.opcode)) usage.set(entry.opcode, []);
    usage.get(entry.opcode).push(entry.args ?? []);
  }
  lines.push('; slot usage per opcode: which descriptor positions are non-zero, and how often the opcode appears');
  for (const [opcode, instances] of [...usage.entries()].sort((left, right) => right[1].length - left[1].length || left[0] - right[0])) {
    const slots = new Set();
    for (const instance of instances) {
      instance.forEach((value, position) => {
        if (value !== 0 && value !== '') slots.add(position);
      });
    }
    const name = NAMES[opcode] ? ` ${NAMES[opcode]}` : '';
    lines.push(`; ${String(opcode).padStart(4)}${name.padEnd(11)} n=${String(instances.length).padStart(3)}  slots ${[...slots].sort((left, right) => left - right).join(',') || '—'}`);
  }
  return `${lines.join('\n').replace(/\n+$/, '')}\n`;
}

if (require.main === module) {
  const arguments_ = process.argv.slice(2);
  const source = arguments_.find(argument => !argument.startsWith('--'));
  const out = arguments_.includes('--out') ? arguments_[arguments_.indexOf('--out') + 1] : null;
  if (!source) {
    console.error('usage: moonveil-v2-disasm.js <program.lua> [--out <file>]');
    process.exit(2);
  }
  const text = listing(fs.readFileSync(source, 'utf8'), path.basename(source, '.lua'));
  if (out) fs.writeFileSync(out, text);
  else process.stdout.write(text);
}

module.exports = { listing, OPERANDS, namesOf };
