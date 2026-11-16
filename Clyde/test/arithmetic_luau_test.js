'use strict';
// Executes only trusted microprograms and the isolated, structurally verified
// VM helper/handler bodies. The ProtectH payload itself is never executed here.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const c = require('../clyde_static_deob');
const { liftProgram } = require('../clyde/lift2');
const { extractHandlers } = require('../clyde/inner_vm/handlers');
const { OPS } = require('../clyde/inner_vm/arithmetic');
const source = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-protecth.lua'), 'utf8');
const maskedSource = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-attached-maximum.lua'), 'utf8');
const masked = c.peelCipher(c.peelNested(c.peelStub(maskedSource).inner).inner).inner;
const fixtureCases = [
  { name: 'live', src: source, handlers: c.handlerBodies(source, c.vmAliases(source).htab), mode: 'live' },
  { name: 'captured', src: masked, handlers: extractHandlers(masked, c.bodyFrom).bodies, mode: 'captured' },
];
const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function declaration(src, name, named) {
  const re = named ? new RegExp('local\\s+function\\s+' + esc(name) + '\\s*\\(([^)]*)\\)')
    : new RegExp('local\\s+' + esc(name) + '\\s*=\\s*function\\s*\\(([^)]*)\\)');
  const match = re.exec(src);
  assert.ok(match, name);
  const body = c.bodyFrom(src, match.index + match[0].length);
  assert.notStrictEqual(body, null);
  return match[0] + body + ' end\n';
}
function decoded(s) { return s.replace(/\\(\d{1,3})/g, (_, n) => String.fromCharCode(Number(n))); }
function findHandlers(bodies) {
  const out = {};
  for (const body of Object.values(bodies)) {
    const m = body.match(/(\w+)\(a,b,(\w+),"((?:[^"\\]|\\.)*)"\)/);
    if (m && OPS[decoded(m[3])]) out[decoded(m[3])] = { helper: m[1], operator: m[2] };
  }
  return out;
}
function factory(op, mode) {
  const result = liftProgram({ K: [], code: [35, 1, 31, 1], protos: [{ C:[40, 2, op, 31, 1], K:[], P:[], U:[], nParams:0 }], jumpKey:0, ctxBits:null, arithmeticMode:mode });
  assert.strictEqual(result.bad, null, result.bad);
  return result.out;
}
function generated(op, mode, n = 2, discarded = false) {
  const code = [40, n, op, ...(op === 76 ? [n] : []), ...(discarded ? [34, 1, 4, 0, 31, 1] : [31, 1])];
  const result = liftProgram({ K: discarded ? ['done'] : [], code, protos: [], jumpKey: 0, ctxBits: null, arithmeticMode: mode });
  assert.strictEqual(result.bad, null, result.bad);
  return result.out;
}
const tests = [];
for (const f of fixtureCases) {
  const found = findHandlers(f.handlers);
  assert.strictEqual(Object.keys(found).length, 8, f.name);
  const globals = {};
  c.tagEnvGlobals(f.src, globals);
  for (const m of f.src.matchAll(/\blocal\s+(\w+)\s*=\s*\w+\["((?:[^"\\]|\\.)*)"\]\["((?:[^"\\]|\\.)*)"\]/g)) {
    if (decoded(m[2]) === 'math' && decoded(m[3]) === 'floor') globals[m[1]] = 'math.floor';
  }
  const aliases = Object.entries(globals).filter(([, v]) => ['type', 'pcall', 'getmetatable', 'rawget', 'math.floor'].includes(v))
    .map(([k, v]) => `local ${k} = ${v}\n`).join('');
  const helpers = [...new Set(Object.values(found).map(x => x.helper))];
  const getmm = new Set();
  for (const h of helpers) {
    const def = declaration(f.src, h, true);
    const m = def.match(/local\s+mm\s*=\s*(\w+)\(a,name\)/);
    assert.ok(m, h); getmm.add(m[1]);
  }
  let defs = aliases;
  for (const n of getmm) defs += declaration(f.src, n, true);
  for (const n of helpers) defs += declaration(f.src, n, true);
  for (const n of new Set(Object.values(found).map(x => x.operator))) defs += declaration(f.src, n, false);
  let funcs = '';
  for (const [meta, [id]] of Object.entries(OPS)) {
    const { helper, operator } = found[meta];
    funcs += `local function ref${id}(a,b) return ${helper}(a,b,${operator},"${meta}") end\n`;
    funcs += `local function lift${id}(...)\n${generated(id, f.mode)}\nend\n`;
    funcs += `local function factory${id}()\n${factory(id, f.mode)}\nend\nlocal once${id}=factory${id}()\n`;
  }
  funcs += `local function liftDiscard(...)\n${generated(69, f.mode, 2, true)}\nend\n`;
  funcs += `local function makeCaptured()\n${factory(74, f.mode)}\nend\nlocal liftedOnce = makeCaptured()\n`;
  const compare = Object.values(OPS).map(([id]) => `compare(ref${id}, lift${id}, ${id})`).join('\n');
  const compareBuiltins = Object.values(OPS).map(([id]) => `compareBuiltinEffects(ref${id}, once${id}, ${id})`).join('\n');
  tests.push(`do\n${defs}\n${funcs}\n${String.raw`
local function eq(ref, lifted, a, b, msg)
  local ok1, result1 = pcall(ref, a, b)
  local ok2, result2 = pcall(lifted, a, b)
  assert(ok1 == ok2, msg .. ' status')
  if ok1 then assert(result1 == result2 or (result1 ~= result1 and result2 ~= result2), msg .. ' result') end
end
local tags = { [68]='__add', [69]='__sub', [70]='__mul', [71]='__div', [72]='__mod', [73]='__pow', [74]='__concat', [75]='__idiv' }
local function compare(ref, lifted, op)
  local tag = tags[op]
  eq(ref, lifted, 9, 2, tag .. ' numbers')
  eq(ref, lifted, '12', '2', tag .. ' strings')
  eq(ref, lifted, setmetatable({}, {[tag] = function() return 'left' end}), 2, tag .. ' left')
  eq(ref, lifted, 2, setmetatable({}, {[tag] = function() return 'right' end}), tag .. ' right')
  eq(ref, lifted, setmetatable({}, {[tag] = function() return 'real' end, __metatable = {[tag] = function() return 'spoof' end}}), 2, tag .. ' protected table')
  eq(ref, lifted, setmetatable({}, {[tag] = function() return 'real' end, __metatable = false}), 2, tag .. ' protected false')
  eq(ref, lifted, {}, {}, tag .. ' missing')
end
`}${compare}\n${String.raw`
local function compareBuiltinEffects(ref, lift, id)
  local env, oldType, oldMath = getfenv(), type, math
  local trace = {}
  env.type = function(value) table.insert(trace, 'type:' .. oldType(value)); return oldType(value) end
  env.math = setmetatable({floor=function(value) table.insert(trace, 'floor:' .. tostring(value)); return oldMath.floor(value) end}, {__index=oldMath})
  local ok1, result1 = pcall(ref, 9, 2); local log1 = table.concat(trace, ','); table.clear(trace)
  local ok2, result2 = pcall(lift, 9, 2); local log2 = table.concat(trace, ',')
  env.type, env.math = oldType, oldMath
  assert(ok1 == ok2 and result1 == result2 and log1 == log2, 'observable builtins op ' .. id .. ': ' .. log1 .. ' vs ' .. log2)
end
`}${compareBuiltins}\n${String.raw`
local a = setmetatable({}, {__sub = function() return 'native' end, __metatable = {__sub = function() return 'proxy' end}})
assert(a - 1 == 'native')
assert(lift69(a, 1) == 'proxy') -- proves native operator replacement would be wrong
local divider = setmetatable({}, {__div = function() return 7.25 end, __idiv = function() return 3 end, __metatable = {}})
assert(divider // 2 == 3 and lift75(divider, 2) == 7 and ref75(divider, 2) == 7)
assert(lift75(-9, 2) == -5)
local count = 0
local x = setmetatable({}, {__sub = function() count += 1; return 7 end})
assert(liftDiscard(x, 1) == 'done' and count == 1)
-- Change the global after both VM and lifted closures were initialized. Live
-- helpers consult it dynamically; captured helpers keep the original alias.
local environment, oldType = getfenv(), type
local calls = {}
environment.type = function(value) table.insert(calls, oldType(value)); return oldType(value) end
local left = setmetatable({}, {__concat = function() return 'custom' end})
local first = ref74(left, 'x'); local trace1 = table.concat(calls, ','); table.clear(calls)
local second = liftedOnce(left, 'x'); local trace2 = table.concat(calls, ',')
environment.type = oldType
assert(first == second and trace1 == trace2, 'live vs captured global alias timing')
` }\nend`);
}
// The original CONCAT_MULTI handler consumes the top first and combines from
// right to left, unlike the separate canonical tostring-based opcode 44.
const v = c.vmAliases(source), multi = fixtureCases[0].handlers[8];
const multiDefs = declaration(source, '__lI0w', true) + declaration(source, '_l_0I_y', true) + declaration(source, '__O0_16', false);
const multiVars = `local ${v.code}={3}; local ${v.ip}=1; local ${v.stack}={}; local ${v.top}=0\nlocal function ${v.pop}() local x=${v.stack}[${v.top}]; ${v.stack}[${v.top}]=nil; ${v.top}=${v.top}-1; return x end\nlocal function ${v.push}(x) ${v.top}=${v.top}+1; ${v.stack}[${v.top}]=x end\n`;
tests.push(`do\n${multiDefs}\n${multiVars}\nlocal function reference(a,b,c) ${v.code}[1]=3; ${v.ip}=1; ${v.top}=0; ${v.push}(a); ${v.push}(b); ${v.push}(c); (function() ${multi} end)(); return ${v.pop}() end\nlocal function lifted(...)\n${generated(76, 'live', 3)}\nend\n${String.raw`
local log = {}
local mt = {__concat = function(a,b) table.insert(log, a.id .. b.id); return setmetatable({id='(' .. a.id .. b.id .. ')'}, getmetatable(a)) end}
local a,b,c = setmetatable({id='a'},mt),setmetatable({id='b'},mt),setmetatable({id='c'},mt)
local r1 = reference(a,b,c); local trace1=table.concat(log, ','); table.clear(log)
local r2 = lifted(a,b,c); local trace2=table.concat(log, ',')
assert(r1.id == r2.id and trace1 == trace2 and trace1 == 'bc,a(bc)')
` }\nend`);
// Canonical opcode 44 has different semantics: tostring is called while
// popping right-to-left, and n=0 still produces table.concat({}).
const multiZero = liftProgram({ K:[], code:[40,1,76,0,31,1], protos:[], jumpKey:0, ctxBits:null, arithmeticMode:'live' });
const multiOne = liftProgram({ K:[], code:[40,1,76,1,31,1], protos:[], jumpKey:0, ctxBits:null, arithmeticMode:'live' });
assert.strictEqual(multiZero.bad, null, multiZero.bad);
assert.strictEqual(multiOne.bad, null, multiOne.bad);
tests.push(`do\nlocal function zero(...)\n${multiZero.out}\nend\nlocal function one(...)\n${multiOne.out}\nend\nassert(zero(123)==123 and one(123)==123)\nend`);
const canonicalThree = liftProgram({ K:[], code:[40,3,44,3,31,1], protos:[], jumpKey:0, ctxBits:null });
const canonicalZero = liftProgram({ K:[], code:[44,0,31,1], protos:[], jumpKey:0, ctxBits:null });
assert.strictEqual(canonicalThree.bad, null, canonicalThree.bad);
assert.strictEqual(canonicalZero.bad, null, canonicalZero.bad);
tests.push(`do\nlocal function concat3(...)\n${canonicalThree.out}\nend\nlocal function concat0()\n${canonicalZero.out}\nend\n${String.raw`
local log={}
local mt={__tostring=function(v) table.insert(log,v.id); return v.id end}
local a,b,c=setmetatable({id='a'},mt),setmetatable({id='b'},mt),setmetatable({id='c'},mt)
assert(concat3(a,b,c)=='abc')
assert(table.concat(log,',')=='c,b,a')
assert(concat0()=='')
`}\nend`);
if (!process.env.LUAU_EXECUTABLE && !process.env.LUAU_COMPILE_EXECUTABLE) {
  console.log('Arithmetic Luau differential: Luau not configured (skipped)');
  process.exit(0);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-arithmetic-'));
try {
  const file = path.join(dir, 'trusted.luau');
  fs.writeFileSync(file, tests.join('\n'));
  for (const [exe, args] of [[process.env.LUAU_COMPILE_EXECUTABLE, ['--null', file]], [process.env.LUAU_EXECUTABLE, [file]]]) {
    if (!exe) continue;
    const run = spawnSync(exe, args, { encoding: 'utf8', timeout: 10000 });
    assert.strictEqual(run.status, 0, run.stderr || run.stdout || String(run.error));
  }
} finally { fs.rmSync(dir, {recursive: true, force: true}); }
console.log('Original VM arithmetic helpers vs lifted trusted Luau programs: OK');
