'use strict';

/**
 * What a build's machine holds, in the terms the emitter needs.
 *
 * Reading a 2.x chunk gives two different things and they have been conflated:
 * the instructions a run *dispatched*, and the instruction tables the machine
 * *holds*. A run only touches the hot path — on `2.0.5-beta` that was 37 of the
 * 41 instructions of the body it entered — while the tables are complete the
 * first time the machine fetches one, because the decoder builds a table before
 * it executes from it. `program.dump` has been returning both since the `G`
 * probe was added; this module is what reads the second one.
 *
 * It reports, per build: how many instruction tables there are and how big, and
 * which opcodes they use — the number, the shape the decoder gives that opcode,
 * and how many times it appears. That is the work list for naming a build. The
 * emitter's table is `2.0.5-beta`'s numbers (see `emit.js`); a number that table
 * happens to contain is not evidence about another build, so the report says
 * which numbers are *known to this table* and never that they are right for the
 * file at hand. Naming another build's opcodes is a separate measurement: the
 * action state each opcode reaches, and the register layout its body implies
 * (on `2.0.12-beta` an action reads `m[0xcdd3] - 0x31`, so its register numbers
 * are biased by `0x31` while `2.0.5-beta` writes them as they are).
 *
 * Usage:
 *   node src/moonveil-v2/opcodes.js <chunk.lua> [--json]
 */

const { forSource } = require('./profiles');

/**
 * One entry per opcode, from the instruction tables.
 *
 * Whether an opcode is "known" is a question about *this* build's emitter table,
 * not about the default one: 2.x numbers are drawn per build, so a name in
 * another build's table is at best a coincidence. 2.0.12 uses 48, 70 and 216,
 * which 2.0.5's table calls FORLOOP, JUMP and CLOSE — and none of those three
 * is what this build does with them.
 */
function opcodeTable(bodies, rules = {}) {
  const opcodes = new Map();
  for (const [body, entries] of bodies) {
    for (const entry of entries) {
      if (!opcodes.has(entry.opcode)) {
        opcodes.set(entry.opcode, { opcode: entry.opcode, shapes: new Set(), count: 0, bodies: new Set() });
      }
      const record = opcodes.get(entry.opcode);
      record.count += 1;
      record.bodies.add(body);
      if (entry.shape !== null && entry.shape !== undefined) record.shapes.add(entry.shape);
    }
  }
  return [...opcodes.values()]
    .sort((a, b) => a.opcode - b.opcode)
    .map(record => ({
      opcode: record.opcode,
      count: record.count,
      shapes: [...record.shapes].sort((a, b) => a - b),
      bodies: record.bodies.size,
      // The emitter's table is one build's numbering; see the note above.
      knownToEmitter: rules[record.opcode] ?? null,
    }));
}

/**
 * The whole report for one chunk. `program` may be a `program.dump` result so a
 * caller that already ran the machine does not run it twice.
 */
function inventory(source, options = {}) {
  const dumped = options.program ?? require('./program').dump(source, options);
  const bodies = dumped.bodies instanceof Map ? dumped.bodies : new Map();
  // A body is a Lua table, so its identity is a pointer that moves between runs.
  // The report numbers the tables instead: the numbers are what a test can pin
  // and what a person can refer to.
  const tables = [...bodies.entries()]
    .map(([body, entries]) => ({
      body,
      count: entries.length,
      first: entries[0]?.index ?? null,
      last: entries[entries.length - 1]?.index ?? null,
    }))
    .sort((a, b) => b.count - a.count)
    .map((table, position) => ({ ...table, label: `table ${position + 1}` }));
  const detected = forSource(source);
  const rules = detected.profile?.ops ?? {};
  const opcodes = opcodeTable(bodies, rules);
  const held = tables.reduce((sum, table) => sum + table.count, 0);
  return {
    version: require('./v2').versionOf(source),
    // Which build's table was used to call an opcode known, and how that build
    // was identified — a report that mixes two tables has to say so.
    profile: {
      version: detected.version,
      label: detected.profile?.label ?? null,
      complete: detected.profile?.complete ?? false,
      evidence: detected.evidence,
      rules: Object.keys(rules).length,
      measured: detected.profile?.actions ?? null,
    },
    // What ran, and what the machine holds. They are different numbers and the
    // difference is the part of the program no run can prove.
    executed: dumped.instructions.length,
    held,
    bodies: tables,
    opcodes,
    known: opcodes.filter(entry => entry.knownToEmitter),
    unknown: opcodes.filter(entry => !entry.knownToEmitter),
  };
}

if (require.main === module) {
  const fs = require('node:fs');
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node src/moonveil-v2/opcodes.js <chunk.lua> [--json]');
    process.exit(2);
  }
  const report = inventory(fs.readFileSync(file, 'utf8'));
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`${report.version || 'unknown build'}: ${report.held} instructions in ${report.bodies.length} table(s), ${report.executed} dispatched by the run`);
    for (const table of report.bodies) console.log(`  ${table.label}: ${table.count} instructions, ${table.first}..${table.last}`);
    console.log(`  ${report.opcodes.length} opcodes, ${report.known.length} in the emitter's table, ${report.unknown.length} not:`);
    for (const entry of report.opcodes) {
      const name = entry.knownToEmitter ?? '-';
      console.log(`    op ${String(entry.opcode).padStart(3)}  ${String(entry.count).padStart(3)}x  shapes ${entry.shapes.join(',') || '-'}  ${name}`);
    }
  }
}

module.exports = { inventory, opcodeTable };
