'use strict';
// Read the MoonVeil 2.x interpreter by making it talk.
//
// The interpreter is a Lua state machine of ~413 blocks, flattened by the
// obfuscator. It cannot be traced from the outside (Luau's CLI exposes no
// `debug.sethook` and the global table is read-only), but it *is* Lua that this
// repository already parses and lays out — so the probe is injected into the
// source: one `print` at the top of the dispatch loop. What comes back is the
// exact order of the blocks the machine runs, which, read next to each block's
// own statements, is the interpreter's behaviour.
//
// Milestone reached with it (2026-11, 2.0.5-beta):
//
//   state 5309   e, f, g, h = c[1][3], "B", c[2][3], c[3][3]
//   state 1891   e = e(f, g, h)          -- string.unpack("B", bytes, pc)
//                c[3][3], d = g + 1, e   -- pc = pc + 1, d = that byte
//   state 44793  if d == 1 then …        -- the header's version byte
//   state 15975  n = band(j, 127)        -- opcode = byte & 0x7F
//                m = a.c(m(n, o))        -- handler = decoder(opcode, flag * 7)
//
// So: the program is `base64 → LZSS → 1658 bytes`, read one byte at a time with
// `string.unpack("B", …)`, the low seven bits are the opcode and the high bit is
// a flag that selects between two handler tables through the chunk's own
// decoder.
//
// Usage: node moonveil-vmtrace.js <deobfuscated.lua> [--limit=200]

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const sandbox = require('./luau-sandbox');

const clean = require('./clean');

const { parse, walk } = clean;

/** The dispatch loop of the interpreter: the while whose chain has the most states. */
function dispatchOf(tree) {
  let best = null;
  walk(tree.rootNode, node => {
    if (node.type !== 'while_statement') return;
    const body = node.children.find(child => child.type === 'block');
    const head = body?.namedChildren?.[0];
    if (head?.type !== 'if_statement') return;
    let count = 0;
    let cursor = head;
    while (cursor) {
      if (cursor.type === 'if_statement' || cursor.type === 'elseif_statement') count += 1;
      cursor = cursor.children.find(child => child.type === 'elseif_statement');
    }
    if (!best || count > best.count) best = { node, head, count };
  });
  return best;
}

/** Every block of that chain, keyed by the state number in its test. */
function blocksOf(head) {
  const blocks = new Map();
  const visit = node => {
    if (node.type === 'else_statement') return;
    const condition = node.namedChildren[0];
    const block = node.namedChildren.find(child => child.type === 'block');
    const match = /(\w+) == (\d+)/.exec(condition?.text || '');
    if (match) blocks.set(match[2], { variable: match[1], statements: block?.namedChildren ?? [] });
    for (const child of node.children) {
      if (child.type === 'elseif_statement' || child.type === 'else_statement') visit(child);
    }
  };
  visit(head);
  return blocks;
}

function trace(file, options = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const lines = source.split('\n');
  const start = lines.findIndex(line => /^\s*(\w+) = function\(a, c\)$/.test(line) && lines.slice(lines.indexOf(line), lines.indexOf(line) + 45).some(next => next.trim() === 'while true do'));
  const probe = path.join(options.tmpDir || os.tmpdir(), `moonveil-vmtrace-${process.pid}.lua`);
  const tree = parse(source);
  if (!tree) throw new Error('the file does not parse');
  const dispatch = dispatchOf(tree);
  if (!dispatch) throw new Error('no dispatch loop found');
  const blocks = blocksOf(dispatch.head);
  const variable = [...blocks.values()][0]?.variable ?? 'b';
  const at = lines.findIndex((line, index) => index >= (start > 0 ? start : 0) && line.trim() === 'while true do' && lines.slice(index, index + 8).some(next => next.includes(`if ${variable} ==`)));
  const injectAt = at > 0 ? at : dispatch.node.startIndex;
  const instrumented = injectAt === at
    ? [...lines.slice(0, at + 1), `print("ST\\t" .. tostring(${variable}))`, ...lines.slice(at + 1)].join('\n')
    : `${source.slice(0, dispatch.node.startIndex + 10)}\nprint("ST\\t" .. tostring(${variable}))${source.slice(dispatch.node.startIndex + 10)}`;
  // The chunk is the member's: it runs behind `luau-sandbox`.
  fs.writeFileSync(probe, sandbox.wrap(instrumented), { mode: 0o600 });
  try {
    const binary = options.LUAU_BIN || process.env.LUAU_BIN || 'luau';
    const run = spawnSync(binary, [probe], {
      encoding: 'utf8',
      timeout: options.timeoutMs || 180000,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (run.error) throw new Error(`could not run ${binary}: ${run.error.message}`);
    const order = (run.stdout || '').split('\n').filter(line => line.startsWith('ST\t')).map(line => line.slice(3).trim());
    const limit = Number(options.limit) || 60;
    const seen = new Set();
    const listing = [];
    for (const state of order) {
      if (seen.has(state)) continue;
      const block = blocks.get(state);
      if (!block) continue;
      seen.add(state);
      listing.push({ state, statements: block.statements.map(statement => statement.text) });
      if (seen.size >= limit) break;
    }
    return { order, listing, blocks: blocks.size, stderr: run.stderr || '' };
  } finally {
    fs.rmSync(probe, { force: true });
  }
}

if (require.main === module) {
  const file = process.argv.slice(2).find(arg => !arg.startsWith('--'));
  const limit = Number((process.argv.find(arg => arg.startsWith('--limit=')) || '').slice(8)) || 40;
  if (!file) {
    console.error('usage: node moonveil-vmtrace.js <deobfuscated.lua> [--limit=N]');
    process.exit(2);
  }
  const result = trace(file, { limit });
  console.log(`${result.blocks} states in the chain, ${result.order.length} steps run, first ${result.listing.length} distinct states:`);
  for (const entry of result.listing) {
    console.log(`--- state ${entry.state}`);
    for (const statement of entry.statements) console.log(`    ${statement}`);
  }
}

module.exports = { trace, dispatchOf, blocksOf };
