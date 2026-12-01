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
const sandbox = require('./luau-sandbox');

/** Split on commas that are not inside brackets or a string literal. */
function splitTop(text, separator = ',') {
  const parts = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (const char of String(text)) {
    if (quote) { current += char; if (char === quote) quote = null; continue; }
    if (char === '"' || char === "'") { quote = char; current += char; continue; }
    if ('({['.includes(char)) depth += 1;
    if (')}]'.includes(char)) depth -= 1;
    if (char === separator && depth === 0) { parts.push(current.trim()); current = ''; continue; }
    current += char;
  }
  parts.push(current.trim());
  return parts;
}

// A state head is a comparison against a literal, in either of the two shapes
// these builds use. A linear chain names a state by equality (`elseif b == 951
// then`); a binary search names it by range (`elseif b < 951 then`, and on some
// builds `b <= 951` or `b > 951`). It is the same machine either way — the
// descriptor, the decoder and the instruction bodies are written the same — so
// both are read here. The equality form keeps its number as the key; the range
// form gets `#n`, because a range is not a state number until the machine says
// which value it was entered with.
const NUMBER = String.raw`(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+)`;

/** A literal the machine wrote: hex, binary or decimal, as a number. */
function numberOf(text) {
  const value = String(text);
  if (/^0[xX]/.test(value)) return Number.parseInt(value.slice(2), 16);
  if (/^0[bB]/.test(value)) return Number.parseInt(value.slice(2), 2);
  return Number(value);
}

// The machine is read from the chunk's own text, not from its line breaks. A
// build may write one statement per line and the next may squash a whole
// dispatch into one; both are the same program, so a token scan is what finds
// the blocks, and positions are what the probes splice by.

const TWO_CHAR = ['==', '~=', '<=', '>=', '..', '::', '//'];
const KEYWORDS = new Set(['local', 'if', 'elseif', 'else', 'end', 'for', 'while',
  'repeat', 'until', 'do', 'return', 'function', 'break']);

/** Tokens with positions: words, numbers and punctuation; strings are skipped. */
function tokensOf(text) {
  const source = String(text ?? '');
  const tokens = [];
  let index = 0;
  const longBracket = () => {
    // `[[` or `[==[`: how many `=` sits between the brackets.
    const level = /^\[(=*)\[/.exec(source.slice(index));
    if (!level) return null;
    const close = `]${level[1]}]`;
    const end = source.indexOf(close, index + level[0].length);
    return end < 0 ? source.length : end + close.length;
  };
  while (index < source.length) {
    const char = source[index];
    if (/\s/.test(char)) { index += 1; continue; }
    if (char === '-' && source[index + 1] === '-') {
      if (source[index + 2] === '[') {
        const levelMatch = /^--\[(=*)\[/.exec(source.slice(index));
        if (levelMatch) {
          const close = `]${levelMatch[1]}]`;
          const end = source.indexOf(close, index + levelMatch[0].length);
          index = end < 0 ? source.length : end + close.length;
          continue;
        }
      }
      const newline = source.indexOf('\n', index);
      index = newline < 0 ? source.length : newline;
      continue;
    }
    if (char === '"' || char === "'") {
      let cursor = index + 1;
      while (cursor < source.length) {
        if (source[cursor] === '\\') { cursor += 2; continue; }
        if (source[cursor] === char) { cursor += 1; break; }
        cursor += 1;
      }
      index = cursor;
      continue;
    }
    if (char === '[') {
      const end = longBracket();
      if (end !== null) { index = end; continue; }
    }
    const word = /^[A-Za-z_]\w*/.exec(source.slice(index));
    if (word) {
      tokens.push({ kind: 'word', value: word[0], start: index, end: index + word[0].length });
      index += word[0].length;
      continue;
    }
    const number = /^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)/.exec(source.slice(index));
    if (number) {
      tokens.push({ kind: 'number', value: number[0], start: index, end: index + number[0].length });
      index += number[0].length;
      continue;
    }
    const pair = TWO_CHAR.includes(source.slice(index, index + 2)) ? source.slice(index, index + 2) : null;
    const value = pair ?? char;
    tokens.push({ kind: 'symbol', value, start: index, end: index + value.length });
    index += value.length;
  }
  return tokens;
}

/**
 * The statements of a block, with the offsets they occupy.
 *
 * A body is a run of assignments and calls with no blocks of its own, so a
 * statement begins at a keyword (`local`, `return`, `if`…), at a `;`, or at
 * `name` / `a, b` followed by a real `=` — and nowhere else. That is what lets
 * `d[o] = r s = 1` be two statements without a line break to say so.
 */
function statementsOf(text) {
  const source = String(text ?? '');
  const tokens = tokensOf(source);
  const out = [];
  let from = 0;
  let depth = 0;
  /** The lvalue list of an assignment starting here, or -1. */
  const assignmentAt = index => {
    let cursor = index;
    let last = index;
    for (;;) {
      if (tokens[cursor]?.kind !== 'word') return -1;
      cursor += 1;
      for (;;) {
        if (tokens[cursor]?.value === '.') { cursor += 2; continue; }
        if (tokens[cursor]?.value === '[') {
          let balance = 0;
          while (cursor < tokens.length) {
            if (tokens[cursor].value === '[') balance += 1;
            if (tokens[cursor].value === ']') { balance -= 1; cursor += 1; if (!balance) break; continue; }
            cursor += 1;
          }
          continue;
        }
        break;
      }
      last = cursor - 1;
      if (tokens[cursor]?.value === '=') return last;
      if (tokens[cursor]?.value === ',' && tokens[cursor + 1]?.kind === 'word') { cursor += 1; continue; }
      return -1;
    }
  };
  const flush = index => {
    if (index <= from) return;
    const start = tokens[from].start;
    const end = tokens[index - 1].end;
    const body = source.slice(start, end).replace(/;$/, '').trim();
    if (body) out.push({ text: body, flat: body.replace(/\s+/g, ' '), start, end });
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.value === ';' && depth === 0) {
      flush(index);
      from = index + 1;
      continue;
    }
    if (depth === 0) {
      const keyword = token.kind === 'word' && KEYWORDS.has(token.value);
      const assigned = token.kind === 'word' ? assignmentAt(index) : -1;
      if (keyword || assigned >= 0) {
        // The lvalue list of a multi-assignment is consumed as one: `q` in
        // `q, o, r = …` is the start of the statement, not a statement.
        flush(index);
        from = index;
        if (assigned > index) index = assigned;
        continue;
      }
    }
    if (token.value === '(' || token.value === '[' || token.value === '{') depth += 1;
    if (token.value === ')' || token.value === ']' || token.value === '}') depth = Math.max(0, depth - 1);
  }
  flush(tokens.length);
  return out;
}

/**
 * The states of every dispatch chain in the chunk.
 *
 * A state is an `if`/`elseif` branch whose head compares one variable against a
 * literal. Its body is the text between that `then` and the `elseif`, `else` or
 * `end` that closes the branch — found by walking the chunk's blocks, so a
 * nested `if` inside a state is that state's code and not a state of its own.
 *
 * Keys are the equality literal where the head is equality, and `#n` where it
 * is a range: the number of a range state is what the machine puts in the
 * variable, and it is measured, not read.
 */
function statesOf(source) {
  const text = String(source ?? '');
  const tokens = tokensOf(text);
  const states = new Map();
  const blocks = [];
  const functions = [];
  let unnamed = 0;
  let opened = 0;
  const headAt = index => {
    const [variable, operator, value, then] = [tokens[index + 1], tokens[index + 2], tokens[index + 3], tokens[index + 4]];
    if (variable?.kind !== 'word') return null;
    if (!operator || !['==', '~=', '<=', '>=', '<', '>'].includes(operator.value)) return null;
    if (value?.kind !== 'number') return null;
    if (then?.kind !== 'word' || then.value !== 'then') return null;
    return { variable: variable.value, operator: operator.value, value: numberOf(value.value), then };
  };
  const openState = (head, keyword) => {
    const body = [];
    // The head starts at its own keyword, not at the start of the line: a chunk
    // that is one line long would otherwise hand back the whole file as indent.
    body.head = text.slice(keyword.start, head.then.end);
    body.start = keyword.start;
    body.bodyStart = head.then.end;
    body.bodyEnd = null;
    body.variable = head.variable;
    body.operator = head.operator;
    body.value = head.value;
    body.state = head.operator === '==' ? head.value : null;
    // Which function this state belongs to: a chunk can inline several machines
    // into one file, and a probe meant for one of them must not land in another.
    body.floor = functions.length ? functions[functions.length - 1] : null;
    return body;
  };
  // The `else` of a state's own `if` is a state as well: a binary search ends in
  // two leaves, and the second one has no head of its own to compare. It is
  // addressed by whatever value the machine was carrying, so it has no number —
  // but it is where the decoder, the stores and the fetches can be.
  const openElse = token => {
    const body = [];
    body.head = text.slice(token.start, token.end);
    body.start = token.start;
    body.bodyStart = token.end;
    body.bodyEnd = null;
    body.variable = null;
    body.operator = null;
    body.value = null;
    body.state = null;
    body.anon = true;
    body.floor = functions.length ? functions[functions.length - 1] : null;
    return body;
  };
  const closeState = (body, at) => {
    if (!body || body.bodyEnd !== null) return;
    body.bodyEnd = at;
    body.text = text.slice(body.bodyStart, at);
    body.statements = statementsOf(body.text).map(statement => ({
      text: statement.text,
      flat: statement.flat,
      start: statement.start + body.bodyStart,
      end: statement.end + body.bodyStart,
    }));
    // The state is also its own statement list, so a body reads as the lines it
    // had before the layout stopped mattering.
    body.length = 0;
    body.push(...body.statements.map(statement => statement.flat));
    body.body = body;
    // A body that holds another block is a branch of the search, not a state of
    // the machine: its text is the code below it. Reading a state means reading
    // a leaf, and probing one means the same.
    body.leaf = !body.statements.some(statement => /^(if|elseif|else|for|while|repeat|do)\b/.test(statement.flat));
    const base = body.state === null ? `#${++unnamed}` : String(body.state);
    const key = states.has(base) ? `${base}~${states.size + 1}` : base;
    body.id = key;
    states.set(key, body);
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind !== 'word') {
      continue;
    }
    if (token.value === 'function') {
      blocks.push({ kind: 'function' });
      functions.push(++opened);
      continue;
    }
    if (token.value === 'if') {
      const head = headAt(index);
      const block = { kind: 'if', open: null, headed: Boolean(head) };
      blocks.push(block);
      if (head) {
        block.open = openState(head, token);
        index += 4;
      }
      continue;
    }
    if (token.value === 'elseif') {
      const block = blocks[blocks.length - 1];
      if (block?.kind !== 'if') continue;
      if (block.open) closeState(block.open, token.start);
      block.open = null;
      const head = headAt(index);
      if (head) {
        block.open = openState(head, token);
        index += 4;
      }
      continue;
    }
    if (token.value === 'else') {
      const block = blocks[blocks.length - 1];
      if (block?.kind !== 'if') continue;
      if (block.open) closeState(block.open, token.start);
      block.open = block.headed ? openElse(token) : null;
      continue;
    }
    if (token.value === 'for' || token.value === 'while') {
      blocks.push({ kind: 'loop' });
      continue;
    }
    if (token.value === 'do') {
      const block = blocks[blocks.length - 1];
      if (block?.kind === 'loop' && !block.done) { block.done = true; continue; }
      blocks.push({ kind: 'do' });
      continue;
    }
    if (token.value === 'repeat') {
      blocks.push({ kind: 'repeat' });
      continue;
    }
    if (token.value === 'until') {
      if (blocks[blocks.length - 1]?.kind === 'repeat') blocks.pop();
      continue;
    }
    if (token.value === 'end') {
      const block = blocks.pop();
      if (block?.kind === 'if' && block.open) closeState(block.open, token.start);
      if (block?.kind === 'function') functions.pop();
      continue;
    }
  }
  // A chunk that ends inside a block still hands back what it read.
  for (const block of blocks) {
    if (block.kind === 'if' && block.open) closeState(block.open, text.length);
  }
  return states;
}

/** The indent a probe inside this block takes: the head's own plus two. */
function indentOf(body) {
  return `${/^(\s*)/.exec(body?.head ?? '')[1]}  `;
}

/**
 * `a, b = x, y` as pairs.
 *
 * A build may write the dispatch as two statements (`m = g[j]` then `n =
 * m[734]`) or as one (`l = g[j]` then `n, m = 1, l[0x29a]`); both say the same
 * thing, so the pairs are read rather than the line.
 */
function pairsOf(line) {
  const split = /^([^=<>~]+?)\s*=\s*(.+)$/.exec(String(line).trim());
  if (!split) return [];
  const left = splitTop(split[1]);
  const right = splitTop(split[2]);
  if (left.length !== right.length) return [];
  return left.map((name, index) => [name.trim(), right[index].trim()]);
}

/**
 * Every place the chunk reads an instruction's opcode: a table fetched by index
 * (`m = g[j]`), and a key read off it (`n = m[734]`) — written either as two
 * statements or as one pair line (`n, m = 1, l[0x29a]`).
 */
function dispatchCandidatesOf(states) {
  const read = new RegExp(`^(\\w+)\\s*\\[\\s*(${NUMBER})\\s*\\]$`);
  const fetch = /^(\w+)\s*\[\s*(\w+)\s*\]$/;
  const candidates = [];
  for (const [number, body] of states) {
    let found = null;
    const statements = body.statements ?? [];
    for (let position = 0; position < statements.length; position += 1) {
      const statementEnd = statements[position].end;
      for (const [target, value] of pairsOf(statements[position].flat)) {
        const readOpcode = read.exec(value);
        if (readOpcode && found && found.descriptor === readOpcode[1]) {
          candidates.push({
            state: /^\d+$/.test(number) ? Number(number) : number,
            id: body.id,
            key: String(numberOf(readOpcode[2])),
            descriptor: found.descriptor,
            instructions: found.instructions,
            index: found.index,
            opcode: target,
            // The descriptor is complete at the end of this statement, so that
            // is where the probe that reads it goes.
            readEnd: statementEnd,
            body,
          });
          continue;
        }
        const readInstruction = fetch.exec(value);
        if (readInstruction && !readOpcode) {
          found = { descriptor: target, instructions: readInstruction[1], index: readInstruction[2] };
        }
      }
    }
  }
  return candidates;
}

/** The state that fetches an instruction and reads its opcode. */
function dispatchOf(states, wantedKey = null) {
  return pickDispatch(dispatchCandidatesOf(states), wantedKey);
}

/**
 * The best dispatcher among the ones a chunk spelled out.
 *
 * A branch of the search holds the states below it, so its text can contain a
 * fetch and a read that belong to different states. The state that actually
 * dispatches is a leaf, and the smallest leaf when more than one qualifies.
 */
function pickDispatch(candidates, wantedKey = null) {
  const matching = wantedKey === null
    ? candidates
    : candidates.filter(candidate => String(candidate.key) === String(wantedKey));
  if (!matching.length) throw new Error('no dispatch state (one that reads an instruction and its opcode)');
  const leaves = matching.filter(candidate => candidate.body.leaf !== false);
  const pool = leaves.length ? leaves : matching;
  pool.sort((a, b) => (a.body.statements?.length ?? 0) - (b.body.statements?.length ?? 0));
  return pool[0];
}

/**
 * The decoder block: it starts the descriptor as `{}`, writes the opcode under
 * one key, and zeroes every operand slot under the others.
 *
 * The key is read here rather than from the dispatcher, because a file can hold
 * more than one machine and more than one `{}` block: the pair is the decoder
 * and the block that reads the key it wrote, not the first of each.
 */
function decoderOf(states, dispatch = null) {
  const slotOf = target => new RegExp(`^${target}\\s*\\[\\s*(${NUMBER})\\s*\\]$`);
  const initOf = new RegExp(`^(\\w+)\\s*=\\s*\\{\\}$`);
  const found = [];
  for (const [number, body] of states) {
    const init = body.findIndex(line => initOf.test(line));
    if (init < 0) continue;
    const target = initOf.exec(body[init])[1];
    let slots = [];
    let opcodeKey = null;
    let opcodeVariable = null;
    // The block that builds a descriptor writes the opcode first and then zeroes
    // every operand slot under the keys the machine reads them by.
    for (const line of body.slice(init + 1)) {
      for (const [name, value] of pairsOf(line)) {
        const store = slotOf(target).exec(name);
        if (!store) continue;
        const key = String(numberOf(store[1]));
        if (opcodeKey === null) { opcodeKey = key; opcodeVariable = value.split(/\s/)[0]; continue; }
        if (!slots.includes(key)) slots.push(key);
      }
    }
    if (opcodeKey === null || slots.length < 2) continue;
    found.push({
      state: /^\d+$/.test(number) ? Number(number) : number,
      descriptor: target,
      key: opcodeKey,
      opcodeVariable,
      slots,
      variable: body.variable || 'b',
      body,
    });
  }
  if (!found.length) throw new Error('no decoder block (one that builds the instruction descriptor)');
  // A branch of the search can hold a descriptor block too, because its text is
  // the code below it. The decoder is the leaf that builds one.
  const leaves = found.filter(candidate => candidate.body.leaf !== false);
  const pool = leaves.length ? leaves : found;
  if (!dispatch) return pool[0];
  // The pair has to be the *same* machine: a block that builds a descriptor under
  // another key belongs to a helper, and pairing it with this dispatcher reads
  // the program through the wrong table.
  const match = pool.find(candidate => candidate.key === String(dispatch.key));
  if (!match) throw new Error('no decoder builds the descriptor key this dispatch reads');
  return match;
}

/** The variable a state sets to a number just before jumping into the decoder. */
function shapeVariableOf(states, decoder, dispatch, stateNumber = decoder.state) {
  const stateVar = decoder.variable || 'b';
  const target = String(stateNumber ?? '');
  if (target) {
    const jump = new RegExp(`^${stateVar}\\s*=\\s*\\(?${target}\\)?$`);
    for (const body of states.values()) {
      const at = body.findIndex(line => jump.test(line));
      if (at < 0) continue;
      // The shape is the number that was put somewhere just before the jump.
      for (let index = at - 1; index >= 0; index -= 1) {
        const assign = /^(\w+)\s*=\s*(\d+)$/.exec(body[index]);
        if (assign && assign[1] !== stateVar) return assign[1];
      }
      const assign = body.map(line => /^(\w+)\s*=\s*(\d+)$/.exec(line)).find(hit => hit && hit[1] !== stateVar);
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

/**
 * Run one instrumented chunk under `luau` and hand back what it printed.
 *
 * The chunk is the member's, so it runs behind `luau-sandbox`: `require`,
 * `debug`, `io`, `dofile` and `os.execute` are gone before its first line. The
 * preamble is only in this copy — the chunk written for the member is their own.
 */
function runChunkText(text, options = {}) {
  const probePath = path.join(options.tmpDir || os.tmpdir(), `moonveil-program-${process.pid}.lua`);
  fs.writeFileSync(probePath, sandbox.wrap(text), { mode: 0o600 });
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


/**
 * Where a local can be declared so that it outlives one state: the position
 * right after the parameter list of the function that holds `position`.
 *
 * The state variable is a local of that function on every build, but it is not
 * written on a line of its own once a chunk is minified, so the function is
 * found by walking the blocks instead of by matching a `local` line.
 */
/** `{ at, text }` for the declaration of the body cache, or null. */
function cacheDeclarationPoint(source, position) {
  const tokens = tokensOf(source);
  const atTopLevel = localDeclarationPoint(source, tokens, position);
  const open = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.start >= position) break;
    if (token.kind !== 'word') continue;
    if (token.value === 'function') { open.push(index); continue; }
    if (token.value === 'for' || token.value === 'while' || token.value === 'if' || token.value === 'repeat') {
      open.push(-1);
      continue;
    }
    if (token.value === 'do') {
      const last = open[open.length - 1];
      if (last === -1 || last === -2) { open[open.length - 1] = -2; continue; }
      open.push(-1);
      continue;
    }
    if (token.value === 'until') {
      if (open[open.length - 1] === -1 || open[open.length - 1] === -2) open.pop();
      continue;
    }
    if (token.value === 'end') { open.pop(); continue; }
  }
  // A chunk whose machine sits at the top level has no function to declare it
  // in, so the local that holds the state variable is where it goes — separated
  // by a `;`, because two declarations cannot simply follow each other.
  if (open.every(entry => entry < 0)) return atTopLevel === null ? null : { at: atTopLevel, text: '; local __body, __n; ' };
  for (let index = open.length - 1; index >= 0; index -= 1) {
    const start = open[index];
    if (start < 0) continue;
    // The parameter list of that `function`: the first `(` after it.
    let cursor = start + 1;
    if (tokens[cursor]?.kind === 'word') cursor += 1;
    while (cursor < tokens.length && tokens[cursor].value !== '(') {
      if (tokens[cursor].value === 'end') return null;
      cursor += 1;
    }
    let balance = 0;
    for (; cursor < tokens.length; cursor += 1) {
      if (tokens[cursor].value === '(') balance += 1;
      if (tokens[cursor].value === ')') { balance -= 1; if (!balance) return { at: tokens[cursor].end, text: ' local __body, __n ' }; }
    }
    return null;
  }
  return atTopLevel === null ? null : { at: atTopLevel, text: '; local __body, __n; ' };
}

/**
 * The end of the last `local` declaration before `position`, for a chunk whose
 * machine is not inside a function — a fragment pasted at the top level.
 *
 * The declaration is taken to its line break: a top-level chunk in this shape is
 * one statement per line, and guessing where a list of names ends would put the
 * declaration in the middle of the assignment that follows it.
 */
function localDeclarationPoint(source, tokens, position) {
  let end = null;
  for (const token of tokens) {
    if (token.start >= position) break;
    if (token.kind !== 'word' || token.value !== 'local') continue;
    const newline = source.indexOf('\n', token.end);
    end = newline < 0 ? source.length : newline;
  }
  return end;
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
  const decoder = options.decoder ?? decoderOf(states);
  const dispatch = options.dispatch ?? dispatchOf(states, decoder.key);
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
  // The counter is what bounds the rest of the probes: a chunk can run millions
  // of instructions, and printing a register file for every one of them is a
  // crash, not a reading. The instruction itself is always printed — the order
  // it ran in is part of what the program is.
  const descriptorProbe = `${dispatchIndent}__n = (__n or 0) + 1\n`
    + `${dispatchIndent}print("P\t" .. tostring(${dispatch.instructions}) .. "\t" .. tostring(${dispatch.index}) .. "\t" .. tostring(${dispatch.opcode})${slots})\n`
    // Every instruction of a body, not only the ones that ran: the machine
    // decodes lazily, but the body it is decoding is already a table, and that
    // table is the program. Without this a branch that never executed would be
    // missing from the lift and nothing would say so.
    + `${dispatchIndent}if (__n or 0) < ${PROBE_LIMIT} and __body ~= ${dispatch.instructions} then __body = ${dispatch.instructions}\n`
    + `${dispatchIndent}  for __i, __d in pairs(${dispatch.instructions}) do print("G\t" .. tostring(${dispatch.instructions}) .. "\t" .. tostring(__i) .. "\t" .. tostring(__d[${dispatch.key}])`
    + decoder.slots.map(key => ` .. "\t" .. ${typeOf(`__d[${key}]`)}`).join('') + ') end\n'
    + `${dispatchIndent}end\n`
    + `${dispatchIndent}if (__n or 0) < ${PROBE_LIMIT} then do local bf = {} for k, v in pairs(${REGISTERS}) do bf[#bf + 1] = tostring(k) .. "=" .. type(v) .. ":" .. tostring(v) end `
    + `table.sort(bf) print("D\t" .. tostring(${dispatch.index}) .. "\t" .. table.concat(bf, "\\1")) end end\n`;
  // The descriptor is only readable after the dispatcher has fetched it, so the
  // probe goes after those two lines rather than at the top of the state.
  edits.push({ at: dispatch.readEnd ?? dispatch.body.bodyStart, text: descriptorProbe });

  // The decoder's door: which instruction is being decoded, and in which shape.
  edits.push({
    at: decoder.body.bodyStart,
    text: ` ${indentOf(decoder.body)}print("I\t" .. tostring(${decoder.opcodeVariable}) .. "\t" .. tostring(${shapeVariable}))\n`,
  });

  // Operand order: one probe per store, in the order the decoder performs them.
  // The block that builds the descriptor writes the slots too — with zeros,
  // before any operand is read. Those writes are not operands.
  for (const [number, body] of states) {
    if (String(number) === String(decoder.state) || body === decoder.body) continue;
    if (typeof body.bodyStart !== 'number') continue;
    if ((body.floor ?? null) !== (decoder.body.floor ?? null)) continue;
    const storeOf = new RegExp(`^\\w+\\s*\\[\\s*(${NUMBER})\\s*\\]\\s*=\\s*(\\w+)$`);
    const stores = body.map(line => storeOf.exec(line))
      .filter(hit => hit && slotSet.has(String(numberOf(hit[1]))));
    if (!stores.length) continue;
    const indent = indentOf(body);
    const probes = stores.map(store => {
      return `${indent}if (__n or 0) < ${PROBE_LIMIT} then print("O\t${numberOf(store[1])}\t" .. ${typeOf(store[2])}) end\n`;
    }).join('');
    edits.push({ at: body.bodyStart, text: probes });
  }
  // Which state ran while an opcode was the current one: one probe per state,
  // each printing only its own name. That is what names an opcode without
  // assuming its number — the state that ran is read, and what it does is read
  // out of the state itself.
  const stateIds = new Map();
  if (options.traceStates) {
    let next = 0;
    for (const body of states.values()) {
      if (typeof body.bodyStart !== 'number') continue;
      const id = String(++next);
      stateIds.set(id, body);
      // The state's own number travels with its name: a range head does not
      // spell one, and the number is what a jump in the machine names.
      const stateVar = body.variable ?? decoder.variable ?? 'b';
      // The instruction the state belongs to travels with the name: this build
      // advances its pointer *inside* the action (`j = j + s`), so the pointer
      // read after the fetch is the instruction that is about to run.
      edits.push({ at: body.bodyStart, text: ` print("H\\t${id}\\t" .. tostring(${stateVar}) .. "\\t" .. tostring(${dispatch.index}) .. "\\t" .. tostring(${dispatch.opcode}))\n` });
    }
  }

  // `__body` remembers which instruction array has been dumped, so the probe
  // prints each body once instead of on every instruction it runs. It has to
  // live as long as the dispatch does, so it is declared in the function that
  // holds it — right after that function's parameter list, which is the one
  // place a chunk cannot put anything of its own. It goes in the same edit list
  // as the probes: every offset here is read from the chunk, not from text that
  // already has probes in it.
  // The fetch is the one state that reads the instruction the pointer names:
  // `m = g[j]`. A marker there is a boundary per instruction, which is what a
  // build that advances its pointer inside the action does not otherwise print.
  if (options.traceStates) {
    const fetch = new RegExp(`^\\s*${dispatch.descriptor}\\s*=\\s*${dispatch.instructions}\\s*\\[`);
    for (const body of states.values()) {
      if (!Array.isArray(body) || typeof body.bodyStart !== 'number') continue;
      if (!body.some(line => fetch.test(String(line)))) continue;
      edits.push({ at: body.bodyStart, text: ' print("B")\n' });
      break;
    }
  }

  const declaration = cacheDeclarationPoint(source, dispatch.body.bodyStart);
  if (declaration) edits.push(declaration);
  const instrumented = splice(source, edits);
  return { instrumented, dispatch, decoder, shapeVariable, stateNumber, stateIds };
}

/** The register file the instruction bodies read and write. */
const REGISTERS = 'd';

/** How many dispatched instructions the probes stay on for. */
const PROBE_LIMIT = 40000;
/** How much of one operand value a probe prints. */
const VALUE_LIMIT = 200;

/** A value with its type, so a string constant and a number stay distinct. */
function typeOf(expression) {
  // Truncated: a register can hold an entire encoded script, and the probe is
  // reading an operand, not storing the file in the log.
  return `tostring(type(${expression})) .. ":" .. string.sub(tostring(${expression}), 1, ${VALUE_LIMIT})`;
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
/** Every decoder in the file, paired with the block that reads its opcode key. */
function machinesOf(states) {
  // One machine per dispatcher. A file can carry helpers that also build `{}`,
  // and a chunk inlines more than one machine into the same function, so the
  // dispatchers are what is enumerated and the decoders are what is matched to
  // them — a decoder whose key no dispatcher reads belongs to a helper.
  const pairs = [];
  const seen = new Set();
  for (const candidate of dispatchCandidatesOf(states)) {
    let decoder;
    try {
      decoder = decoderOf(states, candidate);
    } catch {
      continue;
    }
    const id = `${decoder.key}:${decoder.state ?? decoder.body.head}`;
    if (seen.has(id)) continue;
    seen.add(id);
    pairs.push({ decoder, dispatch: candidate });
  }
  return pairs;
}

function dump(file, options = {}) {
  const source = typeof file === 'string' && file.includes('\n') ? file : fs.readFileSync(file, 'utf8');
  const states = statesOf(source);
  // A chunk can hold more than one machine — helpers that build descriptors too,
  // and one main dispatcher. Which is which is decided by running each: the one
  // that reports the program is the program's machine.
  const machines = machinesOf(states);
  if (!machines.length) {
    // Two different gaps hide behind one refusal, and the reply has to name the
    // one that happened: a chunk with no dispatcher at all, and a chunk whose
    // dispatcher reads a table whose opcode key nothing here fills.
    if (dispatchCandidatesOf(states).length) {
      throw new Error('the dispatcher was found, but no block builds the descriptor table it reads (its opcodes are written elsewhere)');
    }
    throw new Error('no dispatch state (one that reads an instruction and its opcode)');
  }
  let best = null;
  let failure = null;
  for (const machine of machines) {
    try {
      const stateNumber = stateNumberOf(source, machine.decoder, options);
      if (!stateNumber) throw new Error('the decoder state has no number (this chunk addresses states by range)');
      const { instrumented, decoder } = probe(source, {
        stateNumber, decoder: machine.decoder, dispatch: machine.dispatch,
      });
      const parsed = readProbe(runChunkText(instrumented, options), decoder);
      if (!best || parsed.instructions.length > best.instructions.length) best = parsed;
    } catch (error) {
      failure = failure ?? error;
    }
  }
  if (!best) throw failure ?? new Error('no machine in this chunk could be read');
  return best;
}

/** Everything the probe printed, read back into instructions. */
function readProbe(stdout, decoder) {
  const slotKeys = new Set(decoder.slots.map(String));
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
    if (parts[0] === 'O' && pending) {
      // One store per operand per decode: a decoder that stores a key it has
      // already stored is re-running a state, and a store of a key that is not
      // one of this decoder's slots is not an operand at all. Without both
      // rules a build whose decoders share a floor reports hundreds of operands
      // for one instruction, and every rule written against that is nonsense.
      const key = String(parts[1]);
      if (!slotKeys.has(key) || pending.slots.includes(key)) continue;
      pending.slots.push(key);
      continue;
    }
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
      instructions.push({
        body: parts[1],
        index: Number(parts[2]),
        opcode: Number(parts[3]),
        operands: byKey,
        // The order this instruction's operands were stored in, observed. That
        // is what the emitter needs, and it does not depend on the machine
        // naming its shapes.
        order: pending ? pending.slots.slice() : [],
      });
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
    // The operands in the order the decoder read them. A template wants a
    // position, not a letter: the letters are this build's, the order is the
    // shape's, and it is the order the first instruction of that shape showed.
    const ordered = shapeRoles.map(role => operands[role] ?? null);
    return {
      body: entry.body,
      index: entry.index,
      opcode: entry.opcode,
      shape,
      operands: Object.fromEntries(shapeRoles.map(role => [role, operands[role] ?? null])),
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
    // What the run dispatched and what the machine holds are two numbers: a
    // build whose dispatcher the probe cannot reach still has its tables, and
    // that is the part a lift has to cover.
    const held = [...result.bodies.values()].reduce((sum, entries) => sum + entries.length, 0);
    if (result.bodies.size) console.log(`  ${held} instructions held in ${result.bodies.size} table(s)`);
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

module.exports = { dump, probe, statesOf, dispatchOf, decoderOf, machinesOf, readProbe, runChunkText, stateNumberOf, letterSlots };
