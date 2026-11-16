'use strict';
// Differential tests execute only the trusted programs below, never payloads.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { decompile } = require('../ClydeDecomplier');
const cases = [
  ['metamethod loop', `
local log = {}
local mt = {
  __le=function(a,b) return a.n <= b.n end,
  __add=function(a,b) a.n += b; return a end
}
local bound = setmetatable({n=3}, mt)
local v0 = setmetatable({n=1}, mt)
while v0 <= bound do table.insert(log, 'hit'); v0 += 1 end
return table.concat(log, ',')`, 'hit,hit,hit'],
  ['vararg signature', `
local function f(...) return 3 end
local n, variadic = debug.info(f, 'a')
return tostring(n) .. ':' .. tostring(variadic)`, '0:true'],
  ['colon and dot order', `
local log={}
local obj={ tag='receiver' }
function obj:method(a,b) table.insert(log,self.tag .. a .. b); return 'a',nil,'c' end
local function arg(n) table.insert(log,n); return n end
local a,b,c=obj:method(arg('1'),arg('2'))
local x,y,z=obj.method(obj,'3','4')
return table.concat(log,',')..':'..a..tostring(b)..c..x..tostring(y)..z`, '1,2,receiver12,receiver34:anilcanilc'],
  ['closures and events', `
local signal={listeners={}}
function signal:Connect(f) table.insert(self.listeners,f); return {Disconnect=function() self.listeners={} end} end
local state=0
local conn=signal:Connect(function(n) state += n end)
for _,f in ipairs(signal.listeners) do f(4); f(5) end
conn.Disconnect()
for _,f in ipairs(signal.listeners) do f(100) end
return tostring(state)`, '9'],
  ['short circuit returns', `
local function f() return false, nil, 7 end
local v0 = f()
local a,b,c=f()
local function pack(...) return select('#',...), ... end
local n,x,y,z=pack(a,b,c)
return tostring(v0 or nil)..':'..n..':'..tostring(x)..':'..tostring(y)..':'..z`, 'nil:3:false:nil:7'],
  ['state flow', `
local state, n = 'start', 0
while state ~= 'done' do
 if state == 'start' then state='work'
 elseif state == 'work' then n+=1; if n==3 then state='done' end end
end
return state..':'..n`, 'done:3'],
];
const results = cases.map(([name, source, expected]) => {
  const out = decompile(source);
  assert.equal(out.valid, true, `${name}: ${out.error}`);
  return { name, source, expected, output:out.code };
});
// The safe integer case still benefits from reconstruction.
const safeLoop = decompile("local v0=1; while v0<=3 do print('hit'); v0+=1 end");
assert.match(safeLoop.code, /for\s+\w+\s*=\s*1,\s*3\s+do/);
if (!process.env.LUAU_EXECUTABLE) {
  console.log('Standalone semantic regressions: parse OK (Luau runtime skipped)');
  process.exit(0);
}
const wrap = s => `(function()\n${s}\nend)`;
let code = '';
for (const {name, source, expected, output} of results) {
  code += `do\nlocal a = ${wrap(source)}()\nlocal b = ${wrap(output)}()\n` +
    `assert(a == ${JSON.stringify(expected)}, ${JSON.stringify(name + ' original')})\n` +
    `assert(b == a, ${JSON.stringify(name + ' changed')} .. ': ' .. tostring(b) .. ' vs ' .. tostring(a))\nend\n`;
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standalone-diff-'));
try {
  const file=path.join(dir, 'test.luau'); fs.writeFileSync(file, code);
  const result=spawnSync(process.env.LUAU_EXECUTABLE,[file],{encoding:'utf8',timeout:15000});
  assert.equal(result.status, 0, result.stderr || result.stdout);
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
console.log('Standalone semantic regressions: OK (Luau differential)');
