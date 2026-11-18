'use strict';
// Only synthetic functions run; the profile flag is explicit, never inferred
// from opcode number or from an unknown submitted wrapper.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('verified native LEN NOT POW candidates match Luau on synthetic values and metamethods', async () => {
  const py = [
    'import json',
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    "def op(n, **kw): return Instruction(S=OPNAMES.index(n), **kw)",
    "def build(n): return Chunk(Parameters=2, MaxStack=3, Instructions=[op(n,A=2,B=0,C=1),op('RETURN',A=2,B=2)])",
    "analyses=[analyse_proto(build(n),'main') for n in ('LEN','NOT','POW')]",
    'assert all(not reconstruct(a).source for a in analyses)',
    'print(json.dumps([reconstruct(a,native_len_not_pow=True).source for a in analyses]))',
  ].join('\n');
  const python = spawnSync(process.env.HERCULES_PYTHON || process.env.PYTHON_BIN || 'python3', ['-c', py], {
    cwd: path.resolve(__dirname, '../../Hercules/deobfuscator'), encoding: 'utf8', timeout: 10000,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(python.status, 0, python.stderr);
  const [len, not, pow] = JSON.parse(python.stdout);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const source = `
local len = ${len}
local negate = ${not}
local pow = ${pow}
local function referenceLen(x) return #x end
local function referenceNot(x) return not x end
local function referencePow(a,b) return a^b end
assert(len('abc') == referenceLen('abc'))
assert(len({1,2,3}) == referenceLen({1,2,3}))
for _, pair in ipairs({{false}, {0}, {''}, {true}}) do assert(negate(pair[1]) == referenceNot(pair[1])) end
assert(negate(nil) == referenceNot(nil))
assert(pow(-2,3) == referencePow(-2,3) and pow(3,0) == referencePow(3,0))
local count = 0
local object = setmetatable({}, {__pow=function() count += 1; return 42 end, __len=function() count += 1; return 9 end})
assert(pow(object,2) == 42 and len(object) == 9 and count == 2)
`;
    await state.loadstring(source, '=trusted-hercules-operator-regression', true)();
  } finally { state.destroy(); }
});
