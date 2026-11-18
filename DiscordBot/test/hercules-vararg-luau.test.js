'use strict';
// Executes only the synthetic chunks and reference programs embedded here;
// neither public corpus samples nor submitted scripts are ever run.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('synthetic Hercules VARARG and open-call chains match Luau reference behavior', async () => {
  const root = path.resolve(__dirname, '../..');
  const py = [
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'import json',
    'def op(name, **kw): return Instruction(S=OPNAMES.index(name), **kw)',
    "fixed = Chunk(Parameters=1, MaxStack=4, Instructions=[op('VARARG', A=1, B=3), op('RETURN', A=0, B=5)])",
    "chain = Chunk(Parameters=4, MaxStack=5, Instructions=[op('VARARG', A=4, B=0), op('CALL', A=2, B=0, C=0), op('CALL', A=0, B=0, C=0), op('RETURN', A=0, B=0)])",
    "items = [reconstruct(analyse_proto(x,'main')) for x in (fixed,chain)]",
    'assert all(x.source for x in items), [x.reason for x in items]',
    'print(json.dumps([x.source for x in items]))',
  ].join('\n');
  const python = spawnSync(process.env.HERCULES_PYTHON || process.env.PYTHON_BIN || 'python3', ['-c', py], {
    cwd: path.join(root, 'Hercules/deobfuscator'), encoding: 'utf8', timeout: 10000,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(python.status, 0, python.stderr);
  const [fixed, chain] = JSON.parse(python.stdout);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const source = `
local __herc_vm_select, __herc_vm_unpack = select, table.unpack
local fixed = ${fixed}
local chain = ${chain}
local function expectedFixed(first, ...) local a,b,c = ...; return first,a,b,c end
local function expectedChain(final, a, middle, b, ...) return final(a, middle(b, ...)) end
local function snap(...) local t=table.pack(...);local s=tostring(t.n);for i=1,t.n do s=s..'|'..type(t[i])..':'..tostring(t[i]) end;return s end
local function middle(...) return select('#', ...), ... end
local function final(...) return select('#', ...), ... end
local function checkFixed(...) assert(snap(fixed(...))==snap(expectedFixed(...))) end
local function checkChain(...) assert(snap(chain(final,'a',middle,'b',...))==snap(expectedChain(final,'a',middle,'b',...))) end
checkFixed(); checkFixed('x'); checkFixed('x',false,nil,0,nil)
checkChain(); checkChain(nil); checkChain(false,nil,0,nil)
`;
    await state.loadstring(source, '=trusted-hercules-vararg-regression', true)();
  } finally { state.destroy(); }
});
