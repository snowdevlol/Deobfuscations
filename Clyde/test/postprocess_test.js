'use strict';
// Static tests use trusted snippets/fixtures. Never execute protected payloads.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { lex, WATERMARK, renameBindings, removeUnusedClydeHelpers } = require('../ClydeDecomplier');
const { restoreClydeOutput, MAX_SOURCE_BYTES } = require('../clyde/postprocess');
const { simplifyFunctionFallbacks } = require('../clyde/function-truthiness');
const { deobfuscateClyde } = require('../clyde_static_deob');
const { validateLift } = require('../clyde/inner_vm/validate');

const tokenPairs = source => lex(source).filter(t => t.type !== 'eof').map(t => [t.type, t.value]);
const examples = [
  'local x=1\nreturn x\n',
  // The restorer's default simplifier turns this into false, changing nil.
  'local x = false\nreturn x or nil\n',
  'local s = "-- not a comment"\nreturn s\n',
  'local function __clyde_vm_op68(a, b) return a + b end\nreturn __clyde_vm_op68(2, 3)\n',
  'local t = {1, 2}\nlocal function f() return t end\n;(f()).x = 3\nreturn t.x\n',
];
for (const source of examples) {
  const result = restoreClydeOutput(source);
  assert.strictEqual(result.applied, true, result.reason);
  assert.ok(result.output.startsWith(WATERMARK + '\n'));
  assert.deepStrictEqual(tokenPairs(result.output), tokenPairs(source));
  assert.strictEqual(validateLift(result.output).ok, true);
}
const preserved = restoreClydeOutput('local x = 1; return x');
assert.strictEqual(preserved.mode, 'preserved');
assert.strictEqual(preserved.output, WATERMARK + '\nlocal x = 1; return x');
for (const source of ['--!strict\nreturn 1\n', 'return 1 -- keep this comment\n', 'return (\n', ' '.repeat(MAX_SOURCE_BYTES + 1) + 'return 1']) {
  const result = restoreClydeOutput(source);
  assert.strictEqual(result.applied, false);
  assert.strictEqual(result.output, source);
}
// Both larger arithmetic helpers and a returned closure survive the formatter.
for (const file of ['stack-v2-nested.lua', 'stack-v2-site-maximum.lua', 'stack-v2-protecth.lua']) {
  const input = fs.readFileSync(path.join(__dirname, 'fixtures', file), 'utf8');
  const lifted = deobfuscateClyde(input);
  assert.strictEqual(lifted.success, true, lifted.error);
  const result = restoreClydeOutput(lifted.output);
  assert.strictEqual(result.applied, true, file + ': ' + result.reason);
  const expected = simplifyFunctionFallbacks(removeUnusedClydeHelpers(renameBindings(lifted.output).output).output).output;
  assert.deepStrictEqual(tokenPairs(result.output), tokenPairs(expected));
}


// Naming is inferred, not original-name recovery. References, shadows,
// captures, globals, member keys, strings and comments must remain distinct.
const complex = `-- keep v0, p2 and the watermark untouched
local v0 = 3
local number = 100
local t6 = { Running = true, Tick = 0, Cache = {}, History = {} }
local function v1(p2, ...)
  local v0 = p2
  local function v3() v0 += 1; return v0, ... end
  return v3
end
return t6, v1, v0, number, "v0"`;
// Nested varargs do not belong to the child; use a valid closure instead.
const shadowing = complex.replace('return v0, ... end', 'return v0 end');
const renamed = renameBindings(shadowing);
assert.ok(renamed.renamed >= 5);
assert.match(renamed.output, /local state = \{ Running/);
assert.match(renamed.output, /-- keep v0, p2 and the watermark untouched/);
assert.match(renamed.output, /"v0"/);
assert.match(renamed.output, /\.Tick|Tick =/);
const namedFunctions = renameBindings(`
local function v10(p11, p12)
  if type(p11) ~= 'table' then return p11 end
  p12 = p12 or {}; local v13 = {}; p12[p11] = v13
  for v21, v22 in pairs(p11) do v13[v10(v21, p12)] = v10(v22, p12) end
  return setmetatable(v13, getmetatable(p11))
end
local function v36(p28)
  local v29 = p28 or 0
  return { Increment = function() v29 += 1 end, Decrement = function() v29 -= 1 end, Get = function() return v29 end }
end
return v10, v36`).output;
assert.match(namedFunctions, /local function deepCopy\(/);
assert.match(namedFunctions, /local function createCounter\(/);
for (const source of [
  'local v1=4; return `x {v1}`',
  'local v1=4; type T = typeof(v1); return v1',
  'local v1=4; return v1 :: number',
]) assert.strictEqual(renameBindings(source).output, source, 'opaque syntax must remain unchanged');
const helperSource = `local function __clyde_vm_dead2() return 99 end
local function __clyde_vm_dead() return __clyde_vm_dead2() end
local function __clyde_vm_op69(a,b)
  local mt = getmetatable(a)
  if mt and mt.__sub then return mt.__sub(a,b) end
  return a-b
end
local v1 = setmetatable({}, {__sub=function() return "meta" end})
return __clyde_vm_op69(v1, 2)`;
const cleaned = restoreClydeOutput(helperSource);
assert.strictEqual(cleaned.applied, true, cleaned.reason);
assert.equal(cleaned.removed, 2);
assert.doesNotMatch(cleaned.output, /__clyde_vm_dead/);
assert.match(cleaned.output, /local function __clyde_vm_op69/);
assert.match(cleaned.output, /return __clyde_vm_op69\(/);
const withComment = 'local function __clyde_vm_dead() -- keep\n return 1 end\nreturn 2';
assert.equal(removeUnusedClydeHelpers(withComment).output, withComment);
const withAttribute = '@native local function __clyde_vm_dead() return 1 end\nreturn 2';
assert.equal(removeUnusedClydeHelpers(withAttribute).output, withAttribute);
const incomplete = restoreClydeOutput('local __stack149 = nil\nreturn __stack149, v0');
assert.equal(incomplete.applied, true); // Review is a separate, earlier stage.


// Trusted reference derived from the user's original program, deliberately
// written with generated binding names. It exercises service calls, captured
// state, counters, deep cloning with cycles, player health, a pipeline,
// coroutine yields, protected calls, and VM metamethod dispatch. This tests
// only the restorer; it is not a claim that an absent protected input lifts.
const nebulaReference = `
local function __clyde_vm_getmm(obj, name)
  local ok, mt = pcall(getmetatable, obj)
  if ok and type(mt) == 'table' then return rawget(mt, name) end
end
local function __clyde_vm_op69(a,b)
  if type(a) == 'number' and type(b) == 'number' then return a-b end
  local mm = __clyde_vm_getmm(a, '__sub') or __clyde_vm_getmm(b, '__sub')
  if mm then return mm(a,b) end
  return a-b
end
local v0 = { calls = 0 }
function v0:GetPlayers() self.calls = self.calls + 1; return { 'A', 'B' } end
local settings = { Debug = true, Multiplier = 1.75 }
local t6 = { Running = true, Tick = 0, Cache = {}, History = {} }
local function v10(p11, p12)
  if type(p11) ~= 'table' then return p11 end
  p12 = p12 or {}; if p12[p11] then return p12[p11] end
  local v13 = {}; p12[p11] = v13
  for v21, v22 in pairs(p11) do v13[v10(v21, p12)] = v10(v22, p12) end
  return setmetatable(v13, getmetatable(p11))
end
local function v36(p28)
  local v29 = p28 or 0
  return { Increment = function(p31) v29 = v29 + (p31 or 1); return v29 end,
    Decrement = function(p32) v29 = __clyde_vm_op69(v29, p32 or 1); return v29 end,
    Get = function() return v29 end }
end
local function v154(p136)
  local v138 = p136.Character and p136.Character:FindFirstChildOfClass('Humanoid')
  if not v138 then return nil, 'Character unavailable' end
  local v139, v140 = v138.Health, v138.MaxHealth
  local t151 = { Name=p136.Name, UserId=p136.UserId, Health=v139, MaxHealth=v140,
    Percentage=v140 > 0 and v139 / v140 * 100 or 0, Alive=v139 > 0 }
  t6.Cache[p136.UserId] = t151
  return t151
end
local function v210(...)
  local v195 = {...}
  return function(p196)
    local v197 = p196
    for _, v205 in ipairs(v195) do v197 = v205(v197) end
    return v197
  end
end
local function v223(p218)
  local v219, v220, v221 = 1, 0, 0
  return coroutine.create(function()
    while v221 < p218 do
      coroutine.yield(v220); v220, v219 = v219, v220 + v219; v221 = v221 + 1
    end
  end)
end
local function v246(p231, p232)
  local v234
  for v235=1,p232 do
    local v239,v240 = pcall(p231,v235)
    if v239 then return v240,v235 end
    v234 = v240
  end
  return nil,v234
end
local t42 = {Health=60, MaxHealth=80}
local t43 = {FindFirstChildOfClass=function(self, name) assert(name == 'Humanoid'); return t42 end}
local t44 = {Name='Ada', UserId=7, Character=t43}
local t45 = v154(t44); assert(t45.Percentage == 75 and t45.Alive and t6.Cache[7] == t45)
local t46, t47 = v154({}); assert(t46 == nil and t47 == 'Character unavailable')
local t48 = v36(10); assert(t48.Increment(3) == 13 and t48.Decrement(4) == 9 and t48.Get() == 9)
local t49 = {}; t49.self = t49; local t50 = v10(t49); assert(t50 ~= t49 and t50.self == t50)
local t51 = v210(function(x) return x*settings.Multiplier end, function(x) return x+25 end, math.floor)
assert(t51(10) == 42)
local t52 = v223(5); local t53 = {}
while coroutine.status(t52) ~= 'dead' do
  local ok, value = coroutine.resume(t52); assert(ok); if value ~= nil then table.insert(t53, value) end
end
assert(table.concat(t53, ',') == '0,1,1,2,3')
local t54, t55 = v246(function(attempt) if attempt < 2 then error('temporary') end return 'done' end, 3)
assert(t54 == 'done' and t55 == 2)
local t56 = setmetatable({}, {__sub=function() return 'metamethod' end})
assert(__clyde_vm_op69(t56, 3) == 'metamethod')
local function v342() return #v0:GetPlayers() end
assert(v342() == 2 and v0.calls == 1)
local t57 = pcall(function() return v246(function() end, nil) end)
assert(t57 == false)
return t45.Percentage, t48.Get(), table.concat(t53, ','), t54, t55, v0.calls
`;
const nebulaRestored = restoreClydeOutput(nebulaReference);
assert.equal(nebulaRestored.applied, true, nebulaRestored.reason);
assert.ok(nebulaRestored.renamed >= 15, 'expected useful names throughout the reference');
assert.match(nebulaRestored.output, /local function deepCopy\(/);
assert.match(nebulaRestored.output, /local function createCounter\(/);
assert.match(nebulaRestored.output, /local function getPlayerHealth\(/);
assert.match(nebulaRestored.output, /__clyde_vm_op69\(/, 'live metamethod helper must remain');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-restorer-'));
try {
  const cli = path.join(__dirname, '../cli.js');
  const fixture = path.join(__dirname, 'fixtures/stack-v2-site-maximum.lua');
  const out = path.join(dir, 'restored.lua'), original = path.join(dir, 'original.lua');
  const call = args => spawnSync(process.execPath, [cli, fixture, ...args], { encoding: 'utf8', timeout: 30000 });
  const run = call(['-o', out, '--vm-exact']);
  assert.strictEqual(run.status, 0, run.stderr);
  assert.match(run.stdout, /Clyde restorer: (formatted|restored|preserved|cleaned)/);
  assert.ok(fs.readFileSync(out, 'utf8').startsWith(WATERMARK + '\n'));
  const raw = call(['-o', original, '--no-restore']);
  assert.strictEqual(raw.status, 0, raw.stderr);
  const expected = deobfuscateClyde(fs.readFileSync(fixture, 'utf8'));
  assert.strictEqual(fs.readFileSync(original, 'utf8'), expected.output);
  const expectedClean = simplifyFunctionFallbacks(removeUnusedClydeHelpers(renameBindings(expected.output).output).output).output;
  assert.deepStrictEqual(tokenPairs(fs.readFileSync(out, 'utf8')), tokenPairs(expectedClean));
  // The supplied standalone CLI remains usable for already decrypted output.
  const standalone = path.join(dir, 'standalone.lua');
  const child = spawnSync(process.execPath, [path.join(__dirname, '../ClydeDecomplier.js'), original,
    '-o', standalone, '--keep-vm', '--no-guess'], { encoding: 'utf8', timeout: 30000 });
  assert.strictEqual(child.status, 0, child.stderr);
  assert.ok(fs.readFileSync(standalone, 'utf8').startsWith(WATERMARK + '\n'));


  const safeFile = path.join(dir, 'safe-input.luau'), safeOut = path.join(dir, 'safe-output.luau');
  fs.writeFileSync(safeFile, '-- user comment\n' + helperSource);
  const safeRun = spawnSync(process.execPath, [path.join(__dirname, '../ClydeDecomplier.js'), safeFile,
    '--safe-clean', '-o', safeOut], { encoding: 'utf8', timeout: 10000 });
  assert.strictEqual(safeRun.status, 0, safeRun.stderr);
  assert.ok(fs.readFileSync(safeOut, 'utf8').startsWith('-- user comment\n'));
  assert.doesNotMatch(fs.readFileSync(safeOut, 'utf8'), /__clyde_vm_dead/);
  // The standalone tool can also process a realistic already-lifted input
  // without calling Clyde, and preserves the same verified references.
  fs.writeFileSync(safeFile, nebulaReference);
  const nebulaRun = spawnSync(process.execPath, [path.join(__dirname, '../ClydeDecomplier.js'), safeFile,
    '--safe-clean', '-o', safeOut], { encoding: 'utf8', timeout: 10000 });
  assert.strictEqual(nebulaRun.status, 0, nebulaRun.stderr);
  assert.deepStrictEqual(tokenPairs(fs.readFileSync(safeOut, 'utf8')), tokenPairs(nebulaRestored.output));

  // Differential execution uses only the handcrafted snippets above.
  let executions = 0;
  for (const exe of [process.env.LUAU_EXECUTABLE, process.env.LUA_EXECUTABLE]) {
    if (!exe) continue;
    for (const source of examples.concat([
      helperSource,
      nebulaReference,
      `local v0=3; local function v1(p2) local v0=p2; return function() v0+=1; return v0 end end
       local t3=v1(5); local t4=v1(10); return t3(),t4(),t3(),v0`,
      `local v0={}; local function v1(p2, ...) table.insert(v0,p2); return ... end
       local a,b,c=v1('call',1,nil,3); return table.concat(v0),a,b,c`,
      `local t6={Running=true,Tick=0,Cache={},History={}}; for v2=1,4 do
        t6.Tick+=v2; t6.Cache[v2]=t6.Tick end; return t6.Tick,t6.Cache[3]`,
    ])) {
      const transformed = restoreClydeOutput(source).applied
        ? restoreClydeOutput(source).output : removeUnusedClydeHelpers(renameBindings(source).output).output;
      const harness = `local function pack(...) return {n=select('#', ...), ...} end\nlocal function before()\n${source}\nend\nlocal function after()\n${transformed}\nend\nlocal a,b=pack(before()),pack(after()); assert(a.n==b.n); for i=1,a.n do assert(a[i]==b[i]) end\n`;
      const file = path.join(dir, 'trusted.lua'); fs.writeFileSync(file, harness);
      const result = spawnSync(exe, [file], { encoding: 'utf8', timeout: 10000 });
      assert.strictEqual(result.status, 0, result.stderr || result.stdout || String(result.error));
      executions++;
    }
  }
  console.log(`Clyde postprocessor: OK${executions ? ` (${executions} runtime comparisons)` : ' (runtime not configured)'}`);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
