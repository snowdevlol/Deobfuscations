'use strict';
// Syntax-check the optional pinned preview but only execute synthetic fixtures.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function generate(script) {
  const child = spawnSync(process.env.HERCULES_PYTHON || process.env.PYTHON_BIN || 'python3', ['-c', script], {
    cwd: path.resolve(__dirname, '../../Hercules/deobfuscator'), encoding: 'utf8', timeout: 30000,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(child.status, 0, child.stderr);
  return child.stdout;
}

test('synthetic candidate source runs with expected values on Luau', async () => {
  const source = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.candidate_source import candidate_source',
    'def op(n, **kw): return Instruction(S=OPNAMES.index(n), **kw)',
    "c=Chunk(Parameters=1, MaxStack=2, Instructions=[op('MOVE', A=1, B=0), op('RETURN', A=1, B=2)])",
    'print(candidate_source(c)[0])',
  ].join('\n'));
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    await state.loadstring(source + '\nlocal f=candidate_main(); assert(f(false)==false and f(12)==12)', '=synthetic-candidate', true)();
  } finally { state.destroy(); }
});

test('pinned unknown candidate preview passes Luau compilation without execution', { skip: !process.env.HERCULES_0122_SAMPLE }, async () => {
  const source = generate([
    'import os',
    'from pathlib import Path',
    'from deobfhercules import deobfuscate',
    'from deobfhercules.candidate_source import candidate_source',
    "result=deobfuscate(Path(os.environ['HERCULES_0122_SAMPLE']).read_text())",
    "assert result.status=='PARTIAL_SUCCESS'",
    'source,count,omitted=candidate_source(result.chunk)',
    'assert count==25 and len(omitted)==4',
    'print(source)',
  ].join('\n'));
  assert.match(source, /NOT THE RECOVERED PROGRAM/);
  assert.match(source, /local function candidate_main_P11_P3\(/);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    // loadstring compiles only; intentionally do not invoke the returned closure.
    assert.equal(typeof state.loadstring(source, '=static-candidate-preview', true), 'function');
  } finally { state.destroy(); }
});
