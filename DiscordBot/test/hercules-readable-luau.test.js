'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
function generate(script) {
  const result = spawnSync(process.env.HERCULES_PYTHON || process.env.PYTHON_BIN || 'python3', ['-c', script], {
    cwd: path.resolve(__dirname, '../../Hercules/deobfuscator'), encoding: 'utf8', timeout: 30000,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('compacted dispatch matches baseline on synthetic loops, joins, closures and open returns', async () => {
  const script = generate([
    'from deobfhercules.deserializer import Chunk, Instruction',
    'from deobfhercules.hercules_opcode import OPNAMES',
    'from deobfhercules.vm_analysis import analyse_proto',
    'from deobfhercules.vm_reconstruction import reconstruct',
    'def op(n, **kw): return Instruction(S=OPNAMES.index(n), **kw)',
    "get=Chunk(Upvals=1, MaxStack=1, Instructions=[op('GETUPVAL', A=0, B=0), op('RETURN', A=0, B=2)])",
    "root=Chunk(Parameters=3, MaxStack=6, Protos=[get], Instructions=[op('NEWTABLE', A=4), op('FORPREP', A=0, f=4), op('CLOSURE', A=5, F=0), op('MOVE', B=3), op('SETTABLE', A=4, B=3, C=5), op('CLOSE', A=3), op('FORLOOP', A=0, f=-5), op('RETURN', A=4, B=2)])",
    "inst=[]\nfor _ in range(16): inst += [op('TEST', A=0, C=1), op('JMP', f=1), op('MOVE', A=3, B=1)]\ninst += [op('CALL', A=2, B=1, C=0), op('RETURN', A=2, B=0)]",
    'joins=Chunk(Parameters=3, MaxStack=4, Instructions=inst)',
    'print("local __herc_vm_tonumber, __herc_vm_abs, __herc_vm_select, __herc_vm_unpack = tonumber, math.abs, select, unpack")',
    'for name,chunk in [("loop", root),("join", joins)]:\n for compact in [False, True]:\n  r=reconstruct(analyse_proto(chunk,"main"), connect_closures=True, compact_dispatch=compact)\n  assert r.source, r.reason\n  print("local " + name + ("_compact" if compact else "_base") + " = " + r.source)',
  ].join('\n')) + `
local a,b=loop_base(1,3,1),loop_compact(1,3,1)
for i=1,3 do assert(a[i]() == i and b[i]() == a[i]()) end
local calls=0
local function producer() calls+=1; return false,nil,9,nil end
local function snap(...) local t={n=select('#',...),...}; return t.n,t[1],t[2],t[3],t[4] end
for _,v in {true,false} do
 local n,x,y,z,w=snap(join_base(v,1,producer))
 local n2,x2,y2,z2,w2=snap(join_compact(v,1,producer))
 assert(n==n2 and x==x2 and y==y2 and z==z2 and w==w2)
end
assert(calls==4)
`;
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-synthetic', true)(); }
  finally { state.destroy(); }
});

test('unknown 2142 candidate compiles as Luau, without execution', { skip: !process.env.HERCULES_2142_SAMPLE }, async () => {
  const code = generate([
    'import os',
    'from pathlib import Path',
    'from deobfhercules import deobfuscate',
    'from deobfhercules.readable_preview import readable_preview',
    "r=deobfuscate(Path(os.environ['HERCULES_2142_SAMPLE']).read_text())",
    'code,reason=readable_preview(r.chunk)',
    'assert code, reason',
    'print(code)',
  ].join('\n'));
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try { assert.equal(typeof state.loadstring(code, '=unknown-syntax-only', true), 'function'); }
  finally { state.destroy(); }
});
