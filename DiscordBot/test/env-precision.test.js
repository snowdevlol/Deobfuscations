'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dumpEnvironment } = require('../src/dumper');

// Independently run only trusted generated snippets in a real Luau VM.
async function luauAssert(output, checks) {
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const source = `local calls = {}\nlocal function print(...) calls[#calls+1]=table.pack(...) end\nlocal warn=print\n${output}\n${checks}`;
    await state.loadstring(source, '=trusted-dump', true)();
  } finally { state.destroy(); }
}

test('Arena Env preserves nil holes, trailing nils, pcall arity, and variadic values', async () => {
  const source = `local function f(...) return ... end
local ok,a,b,c,d = pcall(f, false, nil, 17, nil)
print(ok, a, b, c, d, select('#', pcall(f, false, nil, 17, nil)))
print(false, nil, 'tail', nil)
warn(nil, false, nil)`;
  const { source: output } = await dumpEnvironment(source);
  await luauAssert(output, `assert(#calls==3)
local a,b,c=calls[1],calls[2],calls[3]
assert(a.n==6 and a[1]==true and a[2]==false and a[3]==nil and a[4]==17 and a[5]==nil and a[6]==5)
assert(b.n==4 and b[1]==false and b[2]==nil and b[3]=='tail' and b[4]==nil)
assert(c.n==3 and c[1]==nil and c[2]==false and c[3]==nil)`);
});

test('byte strings, floating point, special numbers, and reserved table keys round trip', async () => {
  const source = `print(string.char(0,1,9,10,13,31,34,48,49,92,127), 1.2345678901234567, -0.0, math.huge, -math.huge, 0/0)
print({['end']=false,['__proxy_id']='real',[1]=3,[3]=4})`;
  const { source: output } = await dumpEnvironment(source);
  await luauAssert(output, `local a,b=calls[1],calls[2][1]
assert(a.n==6 and a[1]==string.char(0,1,9,10,13,31,34,48,49,92,127))
assert(a[2]==1.2345678901234567 and 1/a[3]==-math.huge and a[4]==math.huge and a[5]==-math.huge and a[6]~=a[6])
assert(b['end']==false and b.__proxy_id=='real' and b[1]==3 and b[3]==4 and b[2]==nil)`);
});

test('cyclic graphs, shared references and table keys preserve observed identity', async () => {
  const source = `local root, child, key = {}, {flag=false}, {}
root.self=root; root.a=child; root.b=child; root[key]=root; root.key=key
print(root)`;
  const { source: output } = await dumpEnvironment(source);
  await luauAssert(output, `local t=calls[1][1]; assert(t.self==t and t.a==t.b and t.a.flag==false and t[t.key]==t)`);
});

test('serialization does not call __pairs or __index and identifies omitted metatables', async () => {
  const source = `local n=0; local t=setmetatable({x=1}, {__pairs=function() n=n+1;return next,{},nil end, __index=function() n=n+10 end})
print(t); print(n)`;
  const { source: output } = await dumpEnvironment(source);
  assert.match(output, /metatable not captured/);
  await luauAssert(output, `assert(calls[1][1].x==1 and calls[2][1]==0)`);
});

test('tasks and coroutines preserve observed arguments, results and shared closure values', async () => {
  const source = `local x=0; local function f(...) x=x+1; print(x,select('#',...),...) end
local co=coroutine.create(f); local ok=coroutine.resume(co,false,nil,9,nil); print(ok)
task.spawn(f,false,nil,4,nil)`;
  const { source: output } = await dumpEnvironment(source);
  assert.match(output, /print\(1, 4, false, nil, 9, nil\)/);
  assert.match(output, /print\(true\)/);
  assert.match(output, /print\(2, 4, false, nil, 4, nil\)/);
});

test('Roblox mock calls keep nil arguments and synthetic callbacks disclose errors', async () => {
  const source = `local r=Instance.new('RemoteEvent'); r:FireServer(false,nil,3,nil)
local ev=game:GetService('Players').PlayerAdded; ev:Connect(function() error('bad\\nnewline') end)`;
  const { source: output } = await dumpEnvironment(source, {exploreCallbacks: true});
  assert.match(output, /:FireServer\(false, nil, 3, nil\)/);
  assert.match(output, /callback explored with synthetic arguments/);
  assert.match(output, /synthetic callback error:.*bad newline/);
  const { LuauState } = await import('luau-web'); const state = await LuauState.createAsync();
  try { state.loadstring(output, '=trusted-roblox-dump', true); } finally { state.destroy(); }
});

test('truncation is explicit on large observed tables and repeated dumps remain independent', async () => {
  const source = 'local t={} for i=1,200 do t[i]=i end print(t)';
  const first=await dumpEnvironment(source); assert.match(first.source, /table entries truncated/);
  const second=await dumpEnvironment('print("next request")'); assert.doesNotMatch(second.source,/truncated/);
  await luauAssert(first.source, 'assert(calls[1].n==1 and type(calls[1][1])=="table")');
});

test('brand is Arena Env and Luau-only input uses the Luau runtime', async () => {
  const output = await dumpEnvironment('print(identifyexecutor())'); assert.match(output.source, /Arena Env/);
  const modern = await dumpEnvironment('local x: number = 1; print(x)');
  assert.equal(modern.recoveredFrom, 'luau-logger'); assert.match(modern.source, /print\(1\)/);
});

test('repeated observed calls are not silently collapsed', async () => {
  const {source: output}=await dumpEnvironment('for i=1,20 do print("same") end');
  assert.equal((output.match(/print\("same"\)/g)||[]).length,20);
  await luauAssert(output, 'assert(#calls==20)');
});

test('target error messages are recorded without breaking output syntax', async () => {
  const {source: output}=await dumpEnvironment('print("before"); error("broken\\nnot code")');
  assert.match(output, /Runtime: .*broken not code/);
  await luauAssert(output, 'assert(#calls==1 and calls[1][1]=="before")');
});

test('Roblox-like Vector3 and Instance values are observed from the mock environment', async () => {
  const {source: output}=await dumpEnvironment('local a=Vector3.new(1,2,3);print(typeof(a),a.X,a.Y,a.Z,a);local p=Instance.new("Part");p.Name="abc";print(p.Name,p.ClassName,typeof(p))');
  assert.match(output, /print\("Vector3", 1, 2, 3, Vector3\.new\(1, 2, 3\)\)/);
  assert.match(output, /print\("abc", "Part", "Instance"\)/);
  assert.match(output, /Arena Env: simulated environment/);
});

test('observes top-level return values including nil holes and trailing nil', async () => {
  const {source: output,recoveredFrom}=await dumpEnvironment('return false,nil,42,nil');
  assert.equal(recoveredFrom,'logger'); assert.match(output, /observed top-level return values/);
  const { LuauState }=await import('luau-web'); const state=await LuauState.createAsync();
  try {
    const check=state.loadstring(`local function f()\n${output}\nend\nlocal v=table.pack(f());assert(v.n==4 and v[1]==false and v[2]==nil and v[3]==42 and v[4]==nil)`, '=returns', true);
    await check();
  } finally { state.destroy(); }
});

test('records dynamic table values at each observation without collapsing changes', async () => {
  const {source: output}=await dumpEnvironment('local t={n=1};print(t);t.n=2;print(t);t.n=false;print(t)');
  await luauAssert(output, 'assert(calls[1][1].n==1 and calls[2][1].n==2 and calls[3][1].n==false)');
});

test('mock property names are emitted with syntactically safe indexed access', async () => {
  const {source: output}=await dumpEnvironment('local p=Instance.new("Part");p["not valid"]=false;p["end"]=3');
  assert.match(output,/\["not valid"\] = false/); assert.match(output,/\["end"\] = 3/);
  const { LuauState }=await import('luau-web');const state=await LuauState.createAsync();
  try{state.loadstring(output,'=properties',true);}finally{state.destroy();}
});

test('a proxy passed as the first argument is not discarded by an unknown method', async () => {
  const {source: output}=await dumpEnvironment('local p=Instance.new("Part");workspace.Custom(p,nil,4,nil)');
  assert.match(output,/workspace\.Custom\(v\d+, nil, 4, nil\)/);
});

test('serialization does not call modified next or math.floor', async () => {
  const {source: output}=await dumpEnvironment('local n=0;next=function() n=n+10 end; math.floor=function() n=n+1;return 0 end; print({1,2});print(n)');
  await luauAssert(output, 'assert(calls[1][1][1]==1 and calls[1][1][2]==2 and calls[2][1]==0)');
});

test('standalone dump_string retains its interface and observed return arity', async () => {
  const fs = require('node:fs'); const path = require('node:path');
  const {LuaFactory}=require('wasmoon'); const engine=await new LuaFactory().createEngine();
  try {
    engine.global.set('print',()=>{}); await engine.doString('arg=nil; __FLAMEDUMPER_REQUIRE_ONLY=true');
    await engine.doString(fs.readFileSync(path.join(__dirname,'../../Env/compat.lua'),'utf8'));
    await engine.doString('arena = (function()\n'+fs.readFileSync(path.join(__dirname,'../../Env/Kolenv.lua'),'utf8')+'\nend)()');
    const output=await engine.doString('local ok, text=arena.dump_string("return false,nil,9,nil"); assert(ok); return text');
    const { LuauState }=await import('luau-web'); const state=await LuauState.createAsync();
    try {await state.loadstring(`local function f()\n${output}\nend\nlocal p=table.pack(f());assert(p.n==4 and p[1]==false and p[2]==nil and p[3]==9 and p[4]==nil)`,'=dump-string',true)();}finally{state.destroy();}
  } finally { engine.global.close(); }
});

test('standalone CLI writes a partial trace and maintains the original file path', async (t) => {
  const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
  const {spawnSync}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'arena-env-cli-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'), output=path.join(dir,'output.luau');
  fs.writeFileSync(input,'print(false,nil,2,nil)');
  const proc=spawnSync(process.execPath,[path.join(__dirname,'../../Env/run.js'),input,output],{encoding:'utf8',timeout:30000});
  assert.equal(proc.status,0,proc.stderr); const text=fs.readFileSync(output,'utf8');
  assert.match(text,/Arena Env: simulated/); await luauAssert(text,'assert(calls[1].n==4 and calls[1][1]==false and calls[1][3]==2)');
});

test('spawned thread failures are recorded as safe comments', async () => {
  const {source: output}=await dumpEnvironment('local co=coroutine.create(function() error("thread\\nerror") end);task.spawn(co)');
  assert.match(output,/Error in spawn: .*thread error/);
  const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
  try{state.loadstring(output,'=thread-failure',true);}finally{state.destroy();}
});

test('parse failure identifies the Lua 5.4 limitation and the new command label remains compatible', async () => {
  await assert.rejects(dumpEnvironment('local x: number = 1', {runtime: 'legacy'}),e=>e.code==='SYNTAX_INVALID' && /Lua 5\.4/.test(e.message));
  const {parseCommand}=require('../src/commands');
  assert.equal(parseCommand('.dump Arena Env print(1)').remainder,'print(1)');
  assert.equal(parseCommand('.dump Environment Dumper print(1)').remainder,'print(1)');
});

test('a thousand observed operations remain present in order', async () => {
  const {source: output}=await dumpEnvironment('for i=1,1000 do print(i) end');
  await luauAssert(output, 'assert(#calls==1000) for i=1,1000 do assert(calls[i][1]==i) end');
});
