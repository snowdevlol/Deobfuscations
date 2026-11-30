'use strict';
// What each opcode means.
//
// The decoder (`A`) says how an instruction is laid out; the executor (`r`) says
// what it does. The executor is a state machine too, and its dispatch starts at
// the state that fetches the descriptor:
//
//     m = g[j]        -- the instruction
//     n = m[734]      -- its opcode
//
// From there every state compares `n` against a constant and jumps one of two
// ways, so walking that tree with a value yields the *action* state for that
// opcode. An action state is a handful of assignments over temporaries that end
// in a write to the register file `d` — or in a jump:
//
//     o, q = m[14676], m[61336]
//     p = d[q]
//     d[o] = p            -- d[A] = d[B]           → move
//
// Reading those assignments in order, with the temporaries tracked, is what this
// module does: opcode → the expression it performs, plus the action state it came
// from, so every claim can be checked against one state.
//
// Usage: node moonveil-semantics.js <deobfuscated.lua>

const fs = require('fs');

/** The descriptor's slots, by the key the machine stores them under. */
const SLOTS = {
  14676: 'A', 61336: 'B', 60458: 'C', 24972: 'D', 7093: 'E',
  54930: 'F', 61561: 'G', 15334: 'H', 8077: 'I',
};

/** States of the dispatch chain, keyed by number, as trimmed lines. */
function statesOf(source) {
  const states = new Map();
  let current = null;
  for (const line of source.split('\n')) {
    const head = /^\s*elseif b == (\d+) then\s*$/.exec(line);
    if (head) {
      current = [];
      states.set(head[1], current);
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

/** A state that tests the dispatch variable, with its two targets. */
function comparison(body) {
  if (!body) return null;
  const constants = new Map();
  const targets = [];
  let test = null;
  for (const line of body) {
    let match;
    if (!line) continue;
    if ((match = /^([\w, ]+) = ([\w, +\-*/ ]+)$/.exec(line))) {
      const lefts = match[1].split(',').map(part => part.trim());
      const rights = match[2].split(',').map(part => part.trim());
      const isJump = lefts.length === 1 && lefts[0] === 'b';
      if (!isJump && lefts.length === rights.length) {
        lefts.forEach((name, i) => { if (/^\d+$/.test(rights[i])) constants.set(name, Number(rights[i])); });
        continue;
      }
    }
    if ((match = /^(\w+) = (\w+) (>=|<=|~=|==|>|<) (\w+)$/.exec(line))) {
      const left = constants.has(match[2]) ? constants.get(match[2]) : match[2];
      const right = constants.has(match[4]) ? constants.get(match[4]) : match[4];
      test = { variable: typeof left === 'number' ? right : left, operator: match[3], value: typeof left === 'number' ? left : right };
      continue;
    }
    for (const hit of line.match(/b\s*=\s*\(?\d+\)?/g) ?? []) targets.push(Number(hit.replace(/\D/g, '')));
  }
  const unique = [...new Set(targets)];
  if (!test || unique.length !== 2) return null;
  return { ...test, yes: unique[0], no: unique[1] };
}

/** The state that reads the instruction and its opcode. */
function dispatchEntry(source) {
  const states = statesOf(source);
  for (const [number, body] of states) {
    const text = body.join(' ');
    if (/m = \w+\[j\]/.test(text) && /n = m\[734\]/.test(text)) return { number: Number(number), states };
  }
  throw new Error('no dispatch entry found (a state that reads `m[734]`)');
}

/** Walk the comparison tree for one opcode value. */
function actionFor(opcode, entry, states, depth = 0) {
  if (depth > 80) return entry;
  const body = states.get(String(entry)) ?? [];
  const node = comparison(body);
  if (!node) {
    const hops = body.map(line => /^b\s*=\s*\(?(\d+)\)?$/.exec(line.replace(/ /g, ''))).filter(Boolean);
    if (hops.length === 1 && body.length <= 3) return actionFor(opcode, Number(hops[0][1]), states, depth + 1);
    return entry;
  }
  if (typeof node.value !== 'number') return entry;
  const go = {
    '>': opcode > node.value,
    '>=': opcode >= node.value,
    '<': opcode < node.value,
    '<=': opcode <= node.value,
    '==': opcode === node.value,
    '~=': opcode !== node.value,
  }[node.operator];
  return actionFor(opcode, go ? node.yes : node.no, states, depth + 1);
}

/** Track the temporaries of an action state and evaluate where it writes. */
function evaluate(body) {
  const env = new Map();
  let write = null;
  let jump = null;
  const value = text => {
    const src = text.trim();
    let match;
    if (!src) return src;
    if ((match = /^m\[(\d+)\]$/.exec(src))) return `m.${SLOTS[match[1]] ?? match[1]}`;
    if ((match = /^d\[(\w+)\]$/.exec(src))) return `R(${env.has(match[1]) ? env.get(match[1]) : match[1]})`;
    if ((match = /^d\[(\w+)\]\[(\w+)\]$/.exec(src))) {
      const a = env.has(match[1]) ? env.get(match[1]) : match[1];
      const b = env.has(match[2]) ? env.get(match[2]) : match[2];
      return `R(${a})[${b}]`;
    }
    if (/^\d+$/.test(src)) return src;
    if (/^nil$/.test(src)) return 'nil';
    if (/^\{\}$/.test(src)) return '{}';
    if (/^not\s+/.test(src)) return `not ${value(src.replace(/^not\s+/, ''))}`;
    if ((match = /^([\w.\[\]()+ -]+) (==|~=|\.\.|\+|-|\*|\/) ([\w.\[\]()+ -]+)$/.exec(src))) {
      return `${value(match[1])} ${match[2]} ${value(match[3])}`;
    }
    if ((match = /^(\w+)\((.*)\)$/.exec(src))) return `${match[1]}(${match[2].split(',').map(value).join(', ')})`;
    if ((match = /^(\w+)\[(\w+)\]$/.exec(src))) return `${env.has(match[1]) ? env.get(match[1]) : match[1]}[${match[2]}]`;
    if ((match = /^(\w+) \+ (\d+)$/.exec(src))) return `${value(match[1])} + ${match[2]}`;
    return env.has(src) ? env.get(src) : src;
  };
  for (const line of body) {
    if (/^b\s*=\s*\(?\d+\)?$/.test(line.replace(/ /g, ''))) continue;
    const assign = /^([\w, [\]]+) = (.+)$/.exec(line);
    if (!assign) continue;
    const lefts = assign[1].split(',').map(part => part.trim());
    const rights = assign[2].split(/,(?![^(]*\))/).map(part => part.trim());
    if (lefts.length !== rights.length) continue;
    lefts.forEach((name, i) => {
      if (name === 'b') return;
      if (name === 'j' && /^j \+ /.test(rights[i])) jump = value(rights[i].slice(4));
      const target = /^d\[(\w+)\]$/.exec(name);
      if (target) {
        const key = env.has(target[1]) ? env.get(target[1]) : target[1];
        write = `R(${key}) = ${value(rights[i])}`;
        return;
      }
      env.set(name, value(rights[i]));
    });
  }
  return { write, jump };
}

const KMAP = [
  [/^R\((\S+)\) = R\((\S+)\)$/, 'MOVE'],
  [/^R\((\S+)\) = not R\((\S+)\)$/, 'NOT'],
  [/^R\((\S+)\) = R\((\S+)\) == R\((\S+)\)$/, 'EQ'],
  [/^R\((\S+)\) = R\((\S+)\) ~= R\((\S+)\)$/, 'NE'],
  [/^R\((\S+)\) = R\((\S+)\) \+ R\((\S+)\)$/, 'ADD'],
  [/^R\((\S+)\) = R\((\S+)\) - R\((\S+)\)$/, 'SUB'],
  [/^R\((\S+)\) = R\((\S+)\) \* R\((\S+)\)$/, 'MUL'],
  [/^R\((\S+)\) = R\((\S+)\) \/ R\((\S+)\)$/, 'DIV'],
  [/^R\((\S+)\) = R\((\S+)\) \.\. R\((\S+)\)$/, 'CONCAT'],
  [/^R\((\S+)\) = \{\}$/, 'NEWTABLE'],
  [/^R\((\S+)\) = nil$/, 'LOADNIL'],
  [/^R\((\S+)\) = R\((\S+)\)\[/, 'GETTABLE'],
  [/^R\((\S+)\)\[/, 'SETTABLE'],
  [/^R\((\S+)\) = m\.I$/, 'JUMP'],
  [/^R\((\S+)\) = \w+\[/, 'GETGLOBAL'],
  [/^R\((\S+)\) = \w+\(/, 'CALL'],
];

const KINDS = {
  MOVE: 'move', NOT: 'unary', EQ: 'compare', NE: 'compare', ADD: 'arith', SUB: 'arith',
  MUL: 'arith', DIV: 'arith', CONCAT: 'concat', NEWTABLE: 'newtable', LOADNIL: 'constant',
  GETTABLE: 'index', SETTABLE: 'index', JUMP: 'jump', GETGLOBAL: 'global', CALL: 'call',
};

function classify(body) {
  const { write, jump } = evaluate(body);
  if (!write && jump) return { mnemonic: 'JUMP', kind: 'jump', expression: `pc += ${jump}` };
  if (!write) return { mnemonic: null, kind: 'control', expression: null };
  for (const [re, mnemonic] of KMAP) {
    if (re.test(write)) return { mnemonic, kind: KINDS[mnemonic], expression: write };
  }
  return { mnemonic: null, kind: 'unknown', expression: write };
}

/** The whole table: opcode → { mnemonic, kind, expression, action }. */
function semantics(source) {
  const { number: entry, states } = dispatchEntry(source);
  const byAction = new Map();
  for (let opcode = 0; opcode < 256; opcode += 1) {
    const action = actionFor(opcode, entry, states);
    if (!byAction.has(action)) byAction.set(action, []);
    byAction.get(action).push(opcode);
  }
  const table = new Map();
  for (const [action, opcodes] of byAction) {
    const info = classify(states.get(String(action)) ?? []);
    for (const opcode of opcodes) table.set(opcode, { ...info, action });
  }
  return { entry, table, actions: byAction.size };
}

if (require.main === module) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node moonveil-semantics.js <deobfuscated.lua>');
    process.exit(2);
  }
  const { entry, table, actions } = semantics(fs.readFileSync(file, 'utf8'));
  console.log(`dispatch at state ${entry}, ${actions} action states`);
  const grouped = new Map();
  for (const [opcode, info] of table) {
    const key = `${info.mnemonic ?? '?'} [${info.action}]`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(opcode);
  }
  for (const [key, opcodes] of [...grouped.entries()].sort()) {
    const sample = table.get(opcodes[0]);
    const list = opcodes.length > 12 ? `${opcodes.length} opcodes` : opcodes.join(',');
    console.log(`  ${key.padEnd(20)} ${list.padEnd(18)} ${sample?.expression ?? ''}`);
  }
}

module.exports = { semantics, statesOf, comparison, dispatchEntry, actionFor, evaluate, classify, SLOTS };
