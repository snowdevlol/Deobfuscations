'use strict';

/**
 * Which executor state runs an instruction, and what that state does.
 *
 * A 2.x chunk is two machines in one file: a decoder that turns the payload into
 * descriptors, and an executor that dispatches on the opcode. `program.dump`
 * reads the first. The second is where an opcode's *meaning* lives, and on
 * `2.0.5-beta` it can be read statically — the dispatch is a comparison tree and
 * every jump target is a literal, so walking it with an opcode lands on the
 * action state (see `semantics.js`). On `2.0.12-beta` that tree is gone: every
 * state computes its own successor with arithmetic (`b=n<o and 0x39b8f9aa/b or
 * 0x3439`), so there is nothing to walk and the meaning of an opcode must be
 * observed.
 *
 * Observed it is. The trace already prints, for every dispatch, the instruction
 * and every executor state that ran while it was current. What was missing is
 * the rule for *which* of those states is the action:
 *
 * - it is a **leaf** — a state whose body holds no further guard on the state
 *   variable, because this build nests the whole tree inside one function;
 * - it **writes the register file** — an assignment whose targets are `d[…]`,
 *   not a read of `d[…]` on the right-hand side (a test reads registers too);
 * - and it is the last such state before the machine fetches the next
 *   instruction, because the state after it is that fetch.
 *
 * The body is then read with the slot map the decoder gives *this* file: a slot
 * key is written in decimal, hex or binary, and it is replaced by the letter the
 * decoder's own slot order assigns it. Register numbers are biased per slot in
 * this build (`o=p-q` with `q,p=0b1011,m.A` means "register A minus 11"), so the
 * bias is measured per slot and reported rather than folded away silently.
 *
 * Nothing here guesses: an opcode whose dispatches do not agree on one action,
 * or whose action does not reduce to a write or a jump, is reported with
 * `meaning: null` and the states that were seen.
 *
 * Usage:
 *   node src/moonveil-v2/attribute.js <chunk.lua> [--json]
 */

const actions = require('./actions');
const { statesOf, machinesOf } = require('./program');
const { versionOf } = require('./v2');

/** The letter this decoder gives a slot key, and every spelling of that key. */
function slotLetters(decoder) {
  const forms = new Map();
  const letters = new Map();
  decoder.slots.forEach((key, index) => {
    const letter = String.fromCharCode(65 + index);
    const value = Number(key);
    letters.set(String(key), letter);
    for (const text of [String(value), `0x${value.toString(16)}`, `0x${value.toString(16).toUpperCase()}`, `0b${value.toString(2)}`]) {
      forms.set(text, letter);
    }
  });
  return { forms, letters };
}

/** `m[<slot>]` → `m.<letter>`; anything else in brackets is left alone. */
function nameSlots(line, forms, letters) {
  return String(line).replace(/\[\s*(0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)\s*\]/g, (whole, literal) => {
    const letter = forms.get(literal) ?? forms.get(String(Number(literal))) ?? letters.get(String(Number(literal)));
    return letter ? `.${letter}` : whole;
  });
}

/** The contents of each `[…]` group of a chain like `[a][b][c]`, or null. */
function bracketGroups(source) {
  const groups = [];
  let index = 0;
  while (index < source.length) {
    if (source[index] !== '[') return null;
    let depth = 0;
    const start = index + 1;
    for (; index < source.length; index += 1) {
      if (source[index] === '[') depth += 1;
      else if (source[index] === ']') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) return null;
    groups.push(source.slice(start, index));
    index += 1;
  }
  return groups.length ? groups : null;
}

/** Assignment targets on the left of the first top-level `=`, or null. */
function targetsOf(line) {
  const text = String(line).trim();
  // A statement that starts with a keyword has no assignment targets this
  // reader is interested in, and `if o==p then` would otherwise look like one.
  if (/^(?:if|elseif|else|end|then|do|while|repeat|for|return|local|function|break)\b/.test(text)) return null;
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth -= 1;
    else if (char === '=' && depth === 0) {
      // `==`, `~=`, `<=`, `>=` are comparisons, not assignments.
      const before = text[index - 1];
      const after = text[index + 1];
      if (before === '=' || before === '~' || before === '<' || before === '>' || after === '=') return null;
      return text.slice(0, index).split(',').map(part => part.trim()).filter(Boolean);
    }
  }
  return null;
}

/** A state that holds other states is the tree, not a leaf. */
function isLeaf(body) {
  return !(body ?? []).some(line => /^\s*(?:if|elseif)\s+b\b/.test(line));
}

/** Does the assignment write the register file (`d[…] = …`)? */
function writesRegisters(body) {
  return (body ?? []).some(line => {
    const targets = targetsOf(line);
    return Boolean(targets) && targets.some(target => /^d\s*\[/.test(target));
  });
}

/** Does the state only move the program counter? */
function jumpsOnly(body) {
  const lines = (body ?? []).filter(line => line && !/^\s*(?:if|elseif|else|end)\b/.test(line));
  if (!lines.length) return false;
  return lines.every(line => /^(?:b|j)\s*=/.test(line.trim()));
}

/**
 * Read one action body into the expression it performs, with temporaries
 * tracked. Returns `{ expression, jump, reads, biases }`.
 */
function readBody(body, options = {}) {
  const env = new Map();
  const reads = new Set();
  const biases = new Map();
  let expression = null;
  let jump = null;

  const value = text => {
    const source = String(text).trim();
    if (!source) return source;
    let match;
    // `m.A` is a slot: it names a register (biased in this build), not a value.
    if (/^m\.[A-Z]$/.test(source)) { reads.add(source); return source; }
    if ((match = /^d\[(\w+)\]$/.exec(source))) return `R(${env.get(match[1]) ?? match[1]})`;
    if ((match = /^d\[(\w+)\]\[(\w+)\]$/.exec(source))) {
      return `R(${env.get(match[1]) ?? match[1]})[${env.get(match[2]) ?? match[2]}]`;
    }
    if ((match = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)$/.exec(source))) return String(Number(match[1]));
    if (/^(nil|true|false)$/.test(source)) return source;
    if (/^\{\s*\}$/.test(source)) return '{}';
    if (/^".*"$/.test(source) || /^'.*'$/.test(source)) return source;
    if (/^not\s+/.test(source)) return `not ${value(source.replace(/^not\s+/, ''))}`;
    // `c[a][b][c]` is the chunk's constant tree: name the path, do not guess.
    if (/^c\s*\[/.test(source)) {
      const groups = bracketGroups(source.replace(/^c\s*/, ''));
      if (groups) return `K(${groups.map(group => value(group)).join(',')})`;
    }
    if (source.includes('..')) {
      // Concatenation never folds: its operands are registers or constants.
      return source.split('..').map(part => value(part)).join('..');
    }
    if ((match = /^([\w.\[\]]+)\s*([+\-*/])\s*([\w.\[\]]+)$/.exec(source))) {
      const left = value(match[1]);
      const right = value(match[3]);
      if (/^\d+$/.test(left) && /^\d+$/.test(right)) {
        const a = Number(left);
        const b = Number(right);
        const result = match[2] === '+' ? a + b : match[2] === '-' ? a - b : match[2] === '*' ? a * b : (b !== 0 ? a / b : NaN);
        if (Number.isFinite(result)) return String(result);
      }
      return `${left} ${match[2]} ${right}`;
    }
    if ((match = /^(\w+)\((.*)\)$/.exec(source))) {
      return `${match[1]}(${match[2].split(',').filter(Boolean).map(value).join(', ')})`;
    }
    if ((match = /^(\w+)\[(.+)\]$/.exec(source))) {
      const base = env.get(match[1]) ?? match[1];
      return `${base}[${value(match[2])}]`;
    }
    if (env.has(source)) return env.get(source);
    return source;
  };

  for (const raw of body ?? []) {
    const line = String(raw).trim();
    if (!line || /^(?:if|elseif|else|end)\b/.test(line)) continue;
    const targets = targetsOf(line);
    if (!targets) continue;
    const text = String(line).trim();
    const rightStart = text.indexOf('=');
    const rights = text.slice(rightStart + 1).split(/,(?![^([]*[)\]])/).map(part => part.trim());
    // A jump target is arithmetic on `b`; it is a control fact, not a value.
    if (targets.length === 1 && targets[0] === 'j' && /^j\s*\+/.test(line)) { jump = value(rights[0].trim().slice(3)); continue; }
    if (targets.includes('b') && rights.length === 1 && /^(?:b|j)\b/.test(targets[0])) { jump = jump ?? rights[0]; }
    // Lua reads the whole right-hand side before it writes any target:
    // `p,o=m.E,p-q` sets `o` from the *old* `p`.
    const values = targets.map((target, index) => value(rights[index] ?? rights[rights.length - 1]));
    targets.forEach((target, index) => {
      if (target === 'b') return;
      const right = values[index];
      const register = /^d\s*\[(\w+)\]$/.exec(target);
      if (register) {
        const where = value(`d[${register[1]}]`);
        const slot = /^R\((m\.[A-Z])(?: - (\d+))?\)$/.exec(where);
        // "register A minus 11": the bias belongs to the slot, and it is measured.
        if (slot) biases.set(slot[1].slice(2), Number(slot[2] ?? 0));
        expression = `${where} = ${right}`;
        return;
      }
      const indexed = /^d\s*\[(\w+)\]\[(\w+)\]$/.exec(target);
      if (indexed) {
        const base = /^R\((m\.[A-Z])(?: - (\d+))?\)$/.exec(value(`d[${indexed[1]}]`));
        if (base) biases.set(base[1].slice(2), Number(base[2] ?? 0));
        expression = `${value(`d[${indexed[1]}]`)}[${value(indexed[2])}] = ${right}`;
        return;
      }
      env.set(target, right);
    });
  }
  // Every register the expression names carries its own offset, reads included:
  // `R(m.A - 2) = R(m.B - 54)..R(m.C - 57)` is three operands and three offsets.
  // A slot that arrives without a subtraction is a slot holding a value, not a
  // register, and is not given an offset it never had.
  if (expression) {
    for (const match of expression.matchAll(/m\.([A-Z])(?:\s*-\s*(\d+))?/g)) {
      const [, letter, offset] = match;
      if (offset !== undefined) biases.set(letter, Number(offset));
    }
  }
  return { expression, jump, reads: [...reads].sort(), biases: Object.fromEntries([...biases].sort()) };
}

/** Every dispatch, with the states that ran while it was current. */
function pathsOf(stdout) {
  // Grouped by the fetch marker when the trace carries one: `B` is printed where
  // the machine reads the instruction its pointer names, so the states after it
  // belong to that instruction, and the two extra columns name which one.
  const paths = [];
  let current = null;
  let boundary = false;
  for (const line of String(stdout).split('\n')) {
    const parts = line.split('\t');
    // `B` closes the instruction that was running; the dispatch line right after
    // it names the one that takes its place.
    if (parts[0] === 'B') { current = null; boundary = true; continue; }
    if (parts[0] === 'P') {
      if (boundary) { current = { opcode: Number(parts[3]), index: Number(parts[2]), states: [] }; paths.push(current); boundary = false; }
      continue;
    }
    if (parts[0] !== 'H') continue;
    if (current) current.states.push({ id: parts[1], number: parts[2] });
  }
  return paths;
}

/**
 * The report: one entry per opcode that ran, with the action state its
 * dispatches agree on and the expression that state performs.
 */
function attribute(source, options = {}) {
  const traced = options.traced ?? actions.visitedOf(source);
  const states = traced.states ?? statesOf(source);
  const decoder = traced.decoder ?? machinesOf(states)[0]?.decoder;
  if (!decoder) throw new Error('this chunk has no decoder to read slot names from');
  const { forms, letters } = slotLetters(decoder);
  const paths = pathsOf(traced.stdout);

  const byOpcode = new Map();
  for (const path of paths) {
    const leaves = path.states.filter(state => {
      const body = traced.ids.get(state.id);
      return isLeaf(body) && writesRegisters(body);
    });
    // The register write comes before the fetch that follows it, so the last
    // leaf that writes is the action. A leaf that only moves the program
    // counter is not offered as a meaning: this build spreads identical
    // "compare and jump" leaves through the tree, so a jump says nothing about
    // which opcode ran — only that something did.
    const picked = leaves[leaves.length - 1] ?? null;
    if (!byOpcode.has(path.opcode)) byOpcode.set(path.opcode, { states: new Set(), picked: [], indices: [] });
    const entry = byOpcode.get(path.opcode);
    entry.indices.push(path.index);
    if (picked) { entry.states.add(picked.number); entry.picked.push(picked.id); }
  }

  const report = [];
  for (const opcode of [...byOpcode.keys()].sort((a, b) => a - b)) {
    const entry = byOpcode.get(opcode);
    const ids = [...new Set(entry.picked)];
    const bodies = ids.map(id => (traced.ids.get(id) ?? []).map(line => nameSlots(line, forms, letters)));
    const readings = ids.map((id, index) => readBody(bodies[index]));
    const same = new Set(readings.map(reading => reading.expression ?? `jump:${reading.jump}`));
    const consistent = ids.length > 0 && same.size === 1;
    report.push({
      opcode,
      dispatches: entry.indices.length,
      states: [...entry.states],
      // One opcode, one action: two different readings is no reading.
      consistent,
      meaning: consistent ? (readings[0].expression ?? (readings[0].jump !== null ? `pc += ${readings[0].jump}` : null)) : null,
      reads: consistent ? readings[0].reads : [],
      biases: consistent ? readings[0].biases : {},
      body: ids.length ? bodies[0].filter(Boolean) : [],
    });
  }
  return { version: versionOf(source), opcodes: report, slots: Object.fromEntries(letters) };
}

if (require.main === module) {
  const fs = require('node:fs');
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if (!file) {
    console.error('usage: node src/moonveil-v2/attribute.js <chunk.lua> [--json]');
    process.exit(2);
  }
  const report = attribute(fs.readFileSync(file, 'utf8'));
  if (process.argv.includes('--json')) { console.log(JSON.stringify(report, null, 2)); process.exit(0); }
  const named = report.opcodes.filter(entry => entry.meaning).length;
  console.log(`${report.version || 'unknown build'}: ${report.opcodes.length} opcodes dispatched, ${named} with one action`);
  for (const entry of report.opcodes) {
    const meaning = entry.meaning ?? '(no single action)';
    console.log(`  op ${String(entry.opcode).padStart(3)}  ${meaning}`);
    if (Object.keys(entry.biases).length) console.log(`        biases ${JSON.stringify(entry.biases)}  reads ${entry.reads.join(',')}`);
  }
}

module.exports = { attribute, readBody, nameSlots, slotLetters, targetsOf, isLeaf, writesRegisters, jumpsOnly, pathsOf };
