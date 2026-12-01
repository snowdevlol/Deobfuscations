#!/usr/bin/env node
'use strict';
// Reads a chunk whose control flow is one flat `while S do if S < N then … end` tree
// over a register machine, and hands back the pieces a person can actually use:
//
//   * the string pool, decoded (the chunk carries it as base85 with a rotation);
//   * the tree itself as states — every leaf with its statements, the strings it
//     touches and the states it can jump to;
//   * the chunk with a `--[[ "text" ]]` comment after every pool lookup, and with
//     the obfuscation preamble (rotation + base85) removed and the pool already
//     decoded, so the constants are readable in place and the file still runs.
//
// Nothing here guesses semantics: a leaf is reported exactly as it is written,
// and a lookup is only annotated when the number indexes this chunk's own pool.
//
//   node scripts/dispatch-tree-read.js <chunk.lua> [--strings f] [--annotated f]
//                                      [--destrings f] [--states f] [--json f]
const fs = require('node:fs');
const path = require('node:path');
const luaparse = require('luaparse');

const HELP = `Usage: node scripts/dispatch-tree-read.js <chunk.lua> [options]

  --strings <f>     write the decoded string pool, one \`index<TAB>text\` per line
  --annotated <f>   write the chunk with \`--[[ "text" ]]\` after each pool lookup
  --destrings <f>   write the chunk with the pool already decoded (preamble dropped)
  --states <f>      write the state map: every leaf, its statements and targets
  --json <f>        write the same map as JSON
  --help            this text
`;

/** A literal number, including the negative form (`-61787` is a unary minus). */
function numericValue(node) {
  if (!node) return null;
  if (node.type === 'NumericLiteral') return node.value;
  if (node.type === 'UnaryExpression' && node.operator === '-' && node.argument.type === 'NumericLiteral') {
    return -node.argument.value;
  }
  return null;
}

/** Every node of a luaparse tree, parents included. */
function nodesOf(ast) {
  const out = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const child of node) walk(child); return; }
    if (node.type) out.push(node);
    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'range' || key === 'loc') continue;
      walk(node[key]);
    }
  };
  walk(ast);
  return out;
}

/** Parse the Lua table literal at `at` (which must be `{`) as a list of strings. */
function parseStringTable(source, at) {
  let i = at + 1;
  const items = [];
  const simple = {
    n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\', '"': '"', "'": "'", '\n': '\n',
  };
  while (i < source.length) {
    const c = source[i];
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === ',' || c === ';') { i += 1; continue; }
    if (c === '}') return items;
    if (c !== '"' && c !== "'") throw new Error(`unexpected ${JSON.stringify(c)} in the pool at ${i}`);
    const quote = c;
    let text = '';
    i += 1;
    for (; i < source.length; i += 1) {
      const ch = source[i];
      if (ch === '\\') {
        const next = source[i + 1];
        if (next in simple) { text += simple[next]; i += 1; continue; }
        const dec = /^\\(\d{1,3})/.exec(source.slice(i));
        if (dec) { text += String.fromCharCode(Number(dec[1])); i += dec[1].length; continue; }
        if (next === 'x') { text += String.fromCharCode(parseInt(source.slice(i + 2, i + 4), 16)); i += 3; continue; }
        text += next;
        i += 1;
        continue;
      }
      if (ch === quote) break;
      text += ch;
    }
    items.push(text);
    i += 1;
  }
  throw new Error('unterminated pool');
}

/**
 * Decode one base85 string the way this chunk does: `z` is four zero bytes, the
 * group is read big-endian with 85 as the base, characters are biased by 33, and
 * a short group is padded with `u` and yields `length - 1` bytes.
 */
function base85(text) {
  if (typeof text !== 'string') throw new Error('base85: expected text, got ' + typeof text);
  const out = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === 'z') { out.push(0, 0, 0, 0); i += 1; continue; }
    if (/\s/.test(ch)) { i += 1; continue; }
    const group = [];
    while (group.length < 5 && i < text.length) {
      const c = text[i];
      if (c === 'z' || /\s/.test(c)) break;
      group.push(c);
      i += 1;
    }
    const width = group.length;
    while (group.length < 5) group.push('u');
    let value = 0;
    for (const c of group) value = value * 85 + (c.charCodeAt(0) - 33);
    for (let shift = 3; shift > 3 - (width - 1); shift -= 1) {
      out.push(Math.floor(value / (256 ** shift)) % 256);
    }
  }
  return Buffer.from(out);
}

/** The rotation the chunk applies to its pool before decoding: three reversals. */
function rotationOf(ast, source) {
  const ranges = [];
  for (const node of nodesOf(ast)) {
    if (node.type !== 'CallExpression') continue;
    if (!(node.base && node.base.type === 'Identifier' && node.base.name === 'ipairs')) continue;
    const table = node.arguments[0];
    if (!table || table.type !== 'TableConstructorExpression') continue;
    const outer = table.fields;
    if (!outer || !outer.length) continue;
    for (const field of outer) {
      const inner = field.value;
      if (!inner || inner.type !== 'TableConstructorExpression') continue;
      const numbers = inner.fields.map(f => f.value && f.value.value).filter(v => typeof v === 'number');
      if (numbers.length === 2) ranges.push(numbers);
    }
    if (ranges.length) return ranges;
  }
  return ranges;
}

/** Where the pool lives: `local <name> = { … }` holding nothing but strings. */
function poolOf(source) {
  const ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true, comments: false });
  const nodes = nodesOf(ast);
  let best = null;
  for (const node of nodes) {
    if (node.type !== 'LocalStatement') continue;
    for (let index = 0; index < node.variables.length; index += 1) {
      const value = node.init[index];
      if (!value || value.type !== 'TableConstructorExpression') continue;
      const fields = value.fields;
      if (fields.length < 16) continue;
      if (!fields.every(f => f.type === 'TableValue' && f.value.type === 'StringLiteral')) continue;
      const size = value.range[1] - value.range[0];
      if (!best || size > best.size) {
        best = {
          size,
          name: node.variables[index].name,
          at: value.range[0],
          end: value.range[1],
          // Read the literals out of the text rather than from luaparse's value:
          // a `\ddd` escape is a byte here, and luaparse drops what it cannot
          // decode, which would silently shorten the pool.
          strings: parseStringTable(source, value.range[0]),
        };
      }
    }
  }
  if (!best) throw new Error('no string pool (a table of literals) in this chunk');
  best.rotation = rotationOf(ast, source);
  return { pool: best, ast };
}

/** The name of the function that reads the pool: `local function c(n) return I[n + K] end`. */
function accessorNameOf(ast, pool) {
  for (const node of nodesOf(ast)) {
    const body = node.type === 'FunctionDeclaration' ? node.body : null;
    if (!body || body.length !== 1 || body[0].type !== 'ReturnStatement') continue;
    const arg = body[0].arguments[0];
    if (!arg || arg.type !== 'IndexExpression' || !arg.base || arg.base.name !== pool.name) continue;
    return node.identifier ? node.identifier.name : null;
  }
  return null;
}

/** The offset the pool accessor adds to a lookup: `I[n + 63133]`. */
function poolOffsetOf(ast, source, pool) {
  for (const node of nodesOf(ast)) {
    if (node.type !== 'ReturnStatement' || node.arguments.length !== 1) continue;
    const arg = node.arguments[0];
    if (arg.type !== 'IndexExpression' || !arg.base || arg.base.name !== pool.name) continue;
    if (arg.index.type !== 'BinaryExpression' || arg.index.operator !== '+') continue;
    const right = arg.index.right;
    if (right.type === 'NumericLiteral') return right.value;
  }
  return null;
}

/** Decode the pool in place: rotate, then base85, exactly as the chunk does. */
function decodePool(pool) {
  const strings = pool.strings.slice();
  for (const [from, to] of pool.rotation) {
    const slice = strings.slice(from - 1, to).reverse();
    strings.splice(from - 1, to - from + 1, ...slice);
  }
  // Bytes, not text: a pool string is whatever the script's own runtime created
  // (`string.char` builds them), and re-emitting one byte-per-character is the
  // only way the deobfuscated copy stays identical.
  return strings.map(text => base85(text));
}

/** A pool string as text, for a comment or a listing. Invalid bytes stay visible. */
function textOf(buffer) {
  return buffer.toString('utf8');
}

/** A Lua string literal that reproduces these bytes exactly. */
function luaString(buffer) {
  let out = '"';
  for (const byte of buffer) {
    if (byte === 0x22) out += '\\"';
    else if (byte === 0x5c) out += '\\\\';
    else if (byte === 0x0a) out += '\\n';
    else if (byte === 0x0d) out += '\\r';
    else if (byte === 0x09) out += '\\t';
    else if (byte >= 32 && byte <= 126) out += String.fromCharCode(byte);
    else out += '\\' + String(byte).padStart(3, '0');
  }
  return out + '"';
}

/** The largest `while <name> do … end` — the flat dispatch of this chunk. */
function machineOf(ast) {
  let best = null;
  for (const node of nodesOf(ast)) {
    if (node.type !== 'WhileStatement') continue;
    const size = node.range[1] - node.range[0];
    if (!best || size > best.size) best = { size, node };
  }
  if (!best) throw new Error('no dispatch loop (`while <state> do`) in this chunk');
  const condition = best.node.condition;
  if (condition.type !== 'Identifier') throw new Error('the dispatch loop is not driven by a single variable');
  return best.node;
}

/**
 * Split the dispatch into states. The tree compares `<state> < N`, so every leaf
 * serves the half-open interval the comparisons along its path picked out — that
 * interval is the leaf's identity, and it is how a jump number finds its block.
 */
function statesOf(source, machine) {
  const stateName = machine.condition.name;
  const isTest = test => test && test.type === 'BinaryExpression' && test.operator === '<'
    && test.left.type === 'Identifier' && test.left.name === stateName
    && test.right.type === 'NumericLiteral';

  const leaves = [];
  const visit = (block, low, high) => {
    if (!block || !block.length) return;
    const head = block[0];
    const opens = head.type === 'IfStatement' && head.clauses.length && isTest(head.clauses[0].condition);
    if (!opens) {
      leaves.push({ low, high, statements: block });
      return;
    }
    let lower = low;
    let closed = false;
    for (const clause of head.clauses) {
      if (clause.type === 'ElseClause') { visit(clause.body, lower, high); closed = true; break; }
      const bound = clause.condition.right.value;
      if (isTest(clause.condition)) {
        visit(clause.body, lower, Math.min(high, bound));
        lower = Math.max(lower, bound);
      } else {
        leaves.push({ low: lower, high, statements: clause.body });
        closed = true;
        break;
      }
    }
    if (!closed) visit([], lower, high);
    // A flattened machine never falls through the dispatch, so statements after
    // it belong to no state; they are reported rather than silently dropped.
    if (block.length > 1) leaves.push({ low, high, statements: block.slice(1), trailing: true });
  };
  visit(machine.body, -Infinity, Infinity);
  return { leaves, stateName };
}

/** The jump this leaf performs: the constants it may continue at. */
function targetsOf(source, leaf, stateName) {
  const targets = [];
  for (const st of leaf.statements) {
    if (st.type !== 'AssignmentStatement') continue;
    if (st.variables.length !== 1 || st.variables[0].type !== 'Identifier') continue;
    if (st.variables[0].name !== stateName) continue;
    const walk = node => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const child of node) node = walk(child); return; }
      const value = numericValue(node);
      if (value !== null && value > 0) targets.push(value);
      for (const key of Object.keys(node)) {
        if (key === 'type' || key === 'range' || key === 'loc') continue;
        walk(node[key]);
      }
    };
    walk(st.init[0]);
  }
  return [...new Set(targets)];
}

/** Pool lookups in the source, with the number and the text it names. */
function lookupsOf(source, ast, poolName, offset, pool) {
  const found = [];
  for (const node of nodesOf(ast)) {
    if (node.type !== 'CallExpression') continue;
    if (!(node.base.type === 'Identifier' && node.base.name === poolName)) continue;
    if (node.arguments.length !== 1) continue;
    const value = numericValue(node.arguments[0]);
    if (value === null) continue;
    // `I[n + offset]` is a one-based Lua index into the pool; the array here is
    // zero-based, so the position is one less. Getting this wrong shifts every
    // literal by one — which reads fine and behaves differently.
    const index = value + offset - 1;
    if (index < 0 || index >= pool.length) continue;
    found.push({ at: node.range[0], end: node.range[1], index, node, text: textOf(pool[index]) });
  }
  return found;
}

/**
 * Every node's parent, so a scope can be asked what it declares. Rewriting a
 * lookup into a literal is only safe where the accessor still means the accessor:
 * a `c` that a function took as a parameter, or a `local c`, is another function
 * entirely.
 */
function parentMapOf(ast) {
  const parents = new Map();
  const walk = (node, parent) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const child of node) walk(child, parent); return; }
    if (node.type) parents.set(node, parent);
    for (const key of Object.keys(node)) {
      if (key === 'type' || key === 'range' || key === 'loc') continue;
      walk(node[key], node);
    }
  };
  walk(ast, null);
  return parents;
}

/** Names a node introduces (parameters, `local`s, loop variables). */
function declaredNames(node) {
  const names = [];
  if (node.type === 'FunctionDeclaration' && node.parameters) {
    for (const parameter of node.parameters) if (parameter.type === 'Identifier') names.push(parameter.name);
  }
  if (node.type === 'LocalStatement') for (const variable of node.variables) if (variable.name) names.push(variable.name);
  if (node.type === 'ForNumericStatement' && node.variable) names.push(node.variable.name);
  if (node.type === 'ForGenericStatement') for (const variable of node.variables) names.push(variable.name);
  return names;
}

/** True when any enclosing scope declares `name`. */
function shadowedAt(node, name, parents) {
  for (let current = parents.get(node); current; current = parents.get(current)) {
    if (declaredNames(current).includes(name)) return true;
  }
  return false;
}

/** The chunk with every safe pool lookup replaced by the literal it names. */
function inlinePool(source, lookups, parents, accessorName, pool) {
  const safe = lookups.filter(lookup => !shadowedAt(lookup.node, accessorName, parents));
  let out = source;
  for (const lookup of [...safe].sort((a, b) => b.at - a.at)) {
    out = out.slice(0, lookup.at) + luaString(pool[lookup.index]) + out.slice(lookup.end);
  }
  return { text: out, inlined: safe.length, skipped: lookups.length - safe.length };
}

/** Lua source text for a decoded string, safe for a `--[[ ]]` comment. */
function commentText(text) {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '?')
    .replace(/\]\]/g, '] ]')
    .slice(0, 300);
}

function annotate(source, lookups) {
  let out = source;
  for (const lookup of [...lookups].sort((a, b) => b.at - a.at)) {
    out = out.slice(0, lookup.end) + `--[[ ${JSON.stringify(commentText(lookup.text))} ]]` + out.slice(lookup.end);
  }
  return out;
}

/** The chunk with its preamble gone and its pool already decoded. */
function destring(source, ast, pool, decoded, offset, options = {}) {
  const nodes = nodesOf(ast);
  const cuts = [];
  // The pool itself.
  cuts.push({
    at: pool.at,
    end: pool.end,
    text: options.dropPool ? '{}' : `{${decoded.map(luaString).join(',')}}`,
  });
  // The rotation and the base85 pass: pure obfuscation, replaced by nothing.
  for (const node of nodes) {
    if (node.type !== 'ForGenericStatement' && node.type !== 'ForNumericStatement' && node.type !== 'DoStatement') continue;
    const text = source.slice(node.range[0], node.range[1]);
    if (node.type === 'ForGenericStatement' && /ipairs\(\{\{/.test(text) && /I\[J\[1\]\],I\[J\[2\]\]/.test(text.replace(/\s/g, ''))) {
      cuts.push({ at: node.range[0], end: node.range[1], text: '--[[ pool rotation removed: the pool below is already in final order ]]' });
    }
    if (node.type === 'DoStatement' && /string\.char\(0,0,0,0\)/.test(text.replace(/\s/g, '')) && /#c,1/.test(text.replace(/\s/g, ''))) {
      cuts.push({ at: node.range[0], end: node.range[1], text: '--[[ base85 pass removed: the pool below is already decoded ]]' });
    }
  }
  let out = source;
  for (const cut of [...cuts].sort((a, b) => b.at - a.at)) {
    out = out.slice(0, cut.at) + cut.text + out.slice(cut.end);
  }
  return { text: out, cuts: cuts.length };
}

function read(file) {
  const source = fs.readFileSync(file, 'utf8');
  const { pool, ast } = poolOf(source);
  const decoded = decodePool(pool);
  const offset = poolOffsetOf(ast, source, pool);
  const machine = machineOf(ast);
  const { leaves, stateName } = statesOf(source, machine);
  const states = leaves.map((leaf, id) => ({
    id,
    low: leaf.low,
    high: leaf.high,
    trailing: Boolean(leaf.trailing),
    statements: leaf.statements.map(st => source.slice(st.range[0], st.range[1])),
    targets: targetsOf(source, leaf, stateName),
  }));
  const accessor = accessorNameOf(ast, pool);
  const lookups = offset === null || !accessor ? [] : lookupsOf(source, ast, accessor, offset, decoded);
  return { source, pool: { ...pool, decoded }, offset, accessor, machine, stateName, states, lookups, ast };
}

function main(argv) {
  const options = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { process.stdout.write(HELP); return 0; }
    if (arg.startsWith('--')) { options[arg.slice(2)] = argv[i + 1]; i += 1; continue; }
    positional.push(arg);
  }
  if (!positional.length) { process.stdout.write(HELP); return 2; }
  const result = read(positional[0]);
  const strings = result.pool.decoded;

  if (options['strings']) {
    fs.writeFileSync(options['strings'], strings
      .map((buffer, index) => `${index}\t${textOf(buffer).replace(/\r?\n/g, '\\n')}`).join('\n') + '\n');
  }
  if (options['annotated']) {
    fs.writeFileSync(options['annotated'], annotate(result.source, result.lookups));
  }
  if (options['destrings']) {
    fs.writeFileSync(options['destrings'], destring(result.source, result.ast, result.pool, strings, result.offset).text);
  }
  if (options['inlined']) {
    // Two mechanical passes, each one checkable on its own: first the pool is
    // decoded in place (so the text parses with real strings in it), then every
    // lookup that still means the accessor is replaced by its literal. The pool
    // table is only dropped when nothing had to be skipped.
    const step1 = destring(result.source, result.ast, result.pool, strings, result.offset).text;
    const again = poolOf(step1);
    // The pool in that text is already decoded — running base85 over it again is
    // exactly the kind of second pass that produces garbage literals that still
    // run. The bytes are re-read as bytes, nothing else.
    const againDecoded = again.pool.strings.map(text => Buffer.from(text, 'latin1'));
    const againOffset = poolOffsetOf(again.ast, step1, again.pool);
    const againAccessor = accessorNameOf(again.ast, again.pool);
    const againLookups = againOffset === null || !againAccessor
      ? []
      : lookupsOf(step1, again.ast, againAccessor, againOffset, againDecoded);
    const inlined = inlinePool(step1, againLookups, parentMapOf(again.ast), againAccessor, againDecoded);
    let finalText = inlined.text;
    if (inlined.skipped === 0 && process.env.KEEP_POOL !== '1') {
      // Nothing refers to the pool any more, so the table and its accessor are
      // dead weight: the ranges are re-read from the text that now holds the
      // literals, which is why this is a third pass and not a patch of the first.
      const third = poolOf(finalText);
      finalText = destring(finalText, third.ast, third.pool, third.pool.strings.map(t => Buffer.from(t, 'latin1')), 0, { dropPool: true }).text;
    }
    fs.writeFileSync(options['inlined'], finalText);
    process.stderr.write(`inlined ${inlined.inlined} lookups, skipped ${inlined.skipped}\n`);
  }
  if (options['states'] || options['json']) {
    const map = result.states.map(state => ({
      id: state.id,
      range: [state.low, state.high],
      targets: state.targets,
      statements: state.statements.map(text => ({
        text,
        strings: [...text.matchAll(/\bc\((-?\d+)\)/g)]
          .map(hit => Number(hit[1]) + result.offset - 1)
          .filter(index => index >= 0 && index < strings.length)
          .map(index => textOf(strings[index])),
      })),
    }));
    if (options.json) fs.writeFileSync(options.json, JSON.stringify({ offset: result.offset, states: map }));
    if (options.states) {
      const lines = [`# ${path.basename(positional[0])}: ${map.length} states, ${strings.length} pool strings, offset ${result.offset}`];
      for (const state of map) {
        lines.push('', `state ${state.id}  J in [${state.range[0]}, ${state.range[1]})  ->  ${state.targets.join(', ') || '(no jump)'}`);
        for (const line of state.statements) lines.push(`    ${line.text}${line.strings.length ? `   --[[ ${line.strings.map(t => JSON.stringify(commentText(t))).join(' | ')} ]]` : ''}`);
      }
      fs.writeFileSync(options.states, lines.join('\n') + '\n');
    }
  }
  process.stdout.write(JSON.stringify({
    bytes: result.source.length,
    poolStrings: strings.length,
    offset: result.offset,
    states: result.states.length,
    annotatedLookups: result.lookups.length,
  }) + '\n');
  return 0;
}

if (require.main === module) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (error) {
    console.error(error.stack || error.message || error);
    process.exit(1);
  }
}

module.exports = { base85, decodePool, luaString, textOf, parseStringTable, poolOf, accessorNameOf, machineOf, statesOf, targetsOf, annotate, destring, inlinePool, parentMapOf, shadowedAt, commentText };
