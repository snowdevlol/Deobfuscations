'use strict';

// "Luau support" has to mean the language is parsed and executed, not that the
// input is passed through untouched. Each sample below is Luau-only: a Lua 5.1
// parser rejects every one of them.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { parseLuau, detectLuauConstructs, isLuauOnly } = require('../src/luau-syntax');

const SAMPLES = {
  continue: 'for i = 1, 3 do if i == 2 then continue end end',
  'compound assignment': 'local n = 0\nn += 1\nn //= 2',
  'type annotation': 'type Point = { x: number }\nlocal p: Point = { x = 1 }',
  'if expression': 'local v = if true then 1 else 2',
  'string interpolation': 'local name = "a"\nlocal s = `hi {name}`',
};

// tree-sitter nodes expose no descendant-by-type helper in this binding, so the
// subtree is walked directly.
function findNode(node, type) {
  if (node.type === type) return node;
  for (let i = 0; i < node.childCount; i += 1) {
    const hit = findNode(node.child(i), type);
    if (hit) return hit;
  }
  return null;
}

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'luau-syntax-'));
}

test('every Luau-only sample parses as Luau', () => {
  for (const [label, source] of Object.entries(SAMPLES)) {
    const { tree } = parseLuau(source);
    assert.ok(tree, `${label}: no tree`);
    assert.strictEqual(tree.rootNode.hasError, false, `${label}: parse errors`);
  }
});

test('each Luau-only sample is identified by the construct it uses', () => {
  // detectLuauConstructs returns the reported label; LUAU_NODE_TYPES maps the
  // real tree-sitter node name onto it. Both sides are asserted so a rename on
  // either side fails here instead of silently reporting nothing.
  const expected = {
    continue: ['continue_statement', 'continue'],
    'compound assignment': ['update_statement', 'compound assignment'],
    'type annotation': ['type_definition', 'type alias'],
    'if expression': ['if_expression', 'if-expression'],
    'string interpolation': ['interpolation', 'string interpolation'],
  };
  for (const [label, [nodeType, reported]] of Object.entries(expected)) {
    const tree = parseLuau(SAMPLES[label]).tree;
    assert.ok(findNode(tree.rootNode, nodeType), `${label}: no ${nodeType} in the tree`);
    const found = detectLuauConstructs(tree);
    assert.ok(found.includes(reported), `${label}: expected ${reported}, got ${JSON.stringify(found)}`);
  }
});

test('plain Lua is not silently classified as Luau', () => {
  assert.strictEqual(isLuauOnly('local x = 1\nreturn x\n', null), false);
});

test('the Luau runtime executes Luau-only syntax that the legacy runtime rejects', async () => {
  const { runDump } = require('../src/tools');
  const dir = scratch();
  const input = path.join(dir, 'sample.luau');
  // The `.luau` extension is accepted, and the body needs no Lua 5.1 rewrite.
  // A statement after the samples keeps the runtime trace non-empty; without it
  // the dump is legitimately refused as carrying no observation.
  fs.writeFileSync(input, Object.values(SAMPLES).join('\n') + '\nprint("ok")\n');

  const luauOut = path.join(dir, 'luau.out.luau');
  const result = await runDump(input, luauOut, { runtime: 'luau' });
  assert.ok(result.size > 0, 'Luau run should produce output');

  await assert.rejects(
    () => runDump(input, path.join(dir, 'legacy.out.lua'), { runtime: 'legacy' }),
    (error) => error.code === 'SYNTAX_INVALID',
  );
});
