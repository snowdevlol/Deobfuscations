'use strict';
// Compare generated code against the documented TFOR operation using trusted
// synthetic iterators. No protected input is executed.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { decompile } = require('../decompiler.js');
const body = [5, 0, 5, 1, 5, 2, 53, 2, 25, 6, 5, 6, 4, 5, 3, 5, 4, 5, 5, 30, 2, 34, 1, 32, 6, 34, 5, 31, 0];
const wrap = C => ({ K: [], code: [35, 1, 31, 1], protos: [{ nParams: 4, C }] });
const result = decompile(wrap(body));
assert.strictEqual(result.success, true, result.reason);
const bad = body.slice();
bad[26] = 4; // cleanup must remove the iterator triple and both results
assert.strictEqual(decompile(wrap(bad)).success, false);
if (!process.env.LUAU_EXECUTABLE && !process.env.LUAU_COMPILE_EXECUTABLE) {
  console.log('Generic-loop differential test: Luau not configured (skipped)');
  process.exit(0);
}
function makeProgram(n) {
  const code = [5, 0, 5, 1, 5, 2, 53, n, 0];
  for (let i = n - 1; i >= 0; i--) code.push(6, 4 + i);
  code.push(5, 3);
  for (let i = 0; i < n; i++) code.push(5, 4 + i);
  code.push(30, n, 34, 1, 32, 6);
  code[8] = code.length;
  code.push(34, n + 3, 31, 0);
  const r = decompile(wrap(code));
  assert.strictEqual(r.success, true, r.reason);
  return r.output;
}
const variants = [1, 2, 3, 4].map(makeProgram);
const declarations = variants.map((out, i) => `local actual${i + 1} = (function(...)\n${out}\nend)()`).join('\n');
const prepCode = [5, 0, 6, 2, 56, 2, 3, 4, 5, 2, 5, 3, 5, 4];
const head = prepCode.length;
prepCode.push(53, 2, 0, 6, 6, 6, 5, 5, 1, 5, 5, 5, 6, 30, 2, 34, 1, 32, head);
prepCode[head + 2] = prepCode.length;
prepCode.push(34, 5, 31, 0);
const prepResult = decompile({ K: [], code: [35, 1, 31, 1], protos: [{ nParams: 2, C: prepCode }] });
assert.strictEqual(prepResult.success, true, prepResult.reason);

// ITER_PREP does not replace the preexisting state/control with extra
// __iter results in the verified VM. Exercise non-nil and false initial values.
const prepTriple=[56,0,1,2,5,0,5,1,5,2];
const tripleHead=prepTriple.length;
prepTriple.push(53,2,0,6,5,6,4,5,3,5,4,5,5,30,2,34,1,32,tripleHead);
prepTriple[tripleHead+2]=prepTriple.length;
prepTriple.push(34,5,31,0);
const tripleResult=decompile({K:[],code:[35,1,31,1],protos:[{nParams:4,C:prepTriple}]});
assert.equal(tripleResult.success,true,tripleResult.reason);

const harness = `
local actual = (function(...)
${result.output}
end)()
${declarations}
local prepared = (function(...)
${prepResult.output}
end)()
local preparedTriple = (function(...)
${tripleResult.output}
end)()
local function reference(iter, state, control, consume)
  while true do
    local results = table.pack(iter(state, control))
    if results[1] == nil then break end
    control = results[1]
    consume(results[1], results[2])
  end
end
local function run(loop, callable)
  local events = {}
  local function iterator(state, control)
    table.insert(events, "iter:" .. tostring(control))
    if control == nil then return false, state[1] end
    if control == false then return 0, nil end
    return nil, "tail"
  end
  local it = iterator
  if callable then it = setmetatable({}, {__call = function(_, state, control) return iterator(state, control) end}) end
  loop(it, {"first"}, nil, function(k, v) table.insert(events, "body:" .. tostring(k) .. ":" .. tostring(v)) end)
  return table.concat(events, ",")
end
for _, callable in ipairs({false, true}) do
  local a, b = run(actual, callable), run(reference, callable)
  assert(a == b, a .. " ~= " .. b)
  assert(a == "iter:nil,body:false:first,iter:false,body:0:nil,iter:0")
end
local loops = {actual1, actual2, actual3, actual4}
local function runN(loop, n, callable)
  local events = {}
  local function iterator(state, control)
    table.insert(events, "iter:" .. tostring(control))
    if control == nil then return false, state[1], nil, "four" end
    if control == false then return 0, nil, "three", nil end
    return nil, "tail"
  end
  local it = iterator
  if callable then it = setmetatable({}, {__call = function(_, state, control) return iterator(state, control) end}) end
  local function consume(...)
    local values = table.pack(...)
    local parts = {tostring(values.n)}
    for i = 1, values.n do table.insert(parts, tostring(values[i])) end
    table.insert(events, table.concat(parts, ":"))
  end
  loop(it, {"first"}, nil, consume)
  return table.concat(events, ",")
end
for n, loop in ipairs(loops) do
  for _, callable in ipairs({false, true}) do
    local function expected(iter, state, control, consume)
      while true do
        local values = table.pack(iter(state, control))
        if values[1] == nil then break end
        control = values[1]
        consume(table.unpack(values, 1, n))
      end
    end
    local a, b = runN(loop, n, callable), runN(expected, n, callable)
    assert(a == b, a .. " ~= " .. b)
  end
end
local values = {}
prepared({x = 4, y = 5}, function(k, v) values[k] = v end)
assert(values.x == 4 and values.y == 5)
local iterCalls = 0
local withIter = setmetatable({}, {__iter = function(t)
  iterCalls += 1
  return function(_, key) if key == nil then return 5, "ok" end return nil end
end})
local log = {}
prepared(withIter, function(k, v) table.insert(log, tostring(k) .. ":" .. v) end)
assert(iterCalls == 1 and table.concat(log) == "5:ok")
local callable = setmetatable({}, {__call = function(_, _, key)
  if key == nil then return 9, "call" end
  return nil
end})
log = {}
prepared(callable, function(k, v) table.insert(log, tostring(k) .. ":" .. v) end)
assert(table.concat(log) == "9:call")
-- Opcode 56 takes only the first __iter result, and prioritizes __iter over __call.
local protocolLog = {}
local both = setmetatable({}, {
  __iter = function(t)
    table.insert(protocolLog, "prepare")
    return function(state, control)
      table.insert(protocolLog, tostring(state) .. ":" .. tostring(control))
      if control == nil then return false, "first" end
      return nil
    end, "ignored-state", "ignored-control"
  end,
  __call = function() error("__call must not win") end,
})
prepared(both, function(k, v) table.insert(protocolLog, tostring(k) .. ":" .. v) end)
assert(table.concat(protocolLog, ",") == "prepare,nil:nil,false:first,nil:false")
local tripleTrace={}
local triple = setmetatable({}, {__iter=function()
 return function(state,control)
  table.insert(tripleTrace, tostring(state)..":"..tostring(control))
  if control==false then return 0,nil end
  return nil
 end, "not-the-state", "not-the-control"
end})
preparedTriple(triple, "original-state", false, function(k,v) table.insert(tripleTrace,tostring(k)..":"..tostring(v)) end)
assert(table.concat(tripleTrace,",")=="original-state:false,0:nil,original-state:0")
-- A protected metatable is not inspected by the VM; it falls back to next.
local hidden = setmetatable({visible=12}, {__metatable="locked", __iter=function() error("hidden") end})
local protectedValues={}; prepared(hidden, function(k,v) protectedValues[k]=v end)
assert(protectedValues.visible==12)
-- VM resolves mutable global next at the time of iterator preparation.
local env=getfenv(); local originalNext=env.next; local calls=0
env.next=function(t,k) calls+=1; return originalNext(t,k) end
local modified={}; prepared({one=1}, function(k,v) modified[k]=v end)
env.next=originalNext
assert(modified.one==1 and calls==2)
print("generic loop differential: OK")
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-tfor-'));
try {
  const file = path.join(dir, 'trusted.luau');
  fs.writeFileSync(file, harness);
  for (const [executable, args] of [
    [process.env.LUAU_COMPILE_EXECUTABLE, ['--null', file]],
    [process.env.LUAU_EXECUTABLE, [file]],
  ]) {
    if (!executable) continue;
    const run = spawnSync(executable, args, { encoding: 'utf8', timeout: 10000 });
    assert.strictEqual(run.status, 0, run.stderr || run.stdout || String(run.error));
  }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('Generic-loop Luau differential: OK');
