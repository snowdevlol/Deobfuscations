'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { dumpEnvironment } = require('../src/dumper');

// Trusted synthetic inputs inspired by the reported output. No network or
// downloaded script is used; the replay below has its own inert mocks.
const uiSource = `local players = game:GetService('Players')
local ref = cloneref(players)
assert(compareinstances(players, ref))
local mouse = ref.LocalPlayer:GetMouse()
local hit = 0
local library = loadstring(game:HttpGet('https://example.invalid/a"b'))()
local window = library:Window('Product', '', 'Test', Color3.fromRGB(255,0,0))
window:Toggle('Enabled', false, function(value) hit = hit + 1 end)
print('callbacks', hit)`;

async function verifyReplay(source) {
  const setup = `local counts={http=0,compile=0,invoke=0,callbacks=0}
local Color3 = {new=function(r,g,b) return {R=r,G=g,B=b} end, fromRGB=function(r,g,b) return {R=r/255,G=g/255,B=b/255} end}
local window={Toggle=function(self,label,default,fn) assert(label=='Enabled' and default==false and type(fn)=='function');counts.callbacks+=1;return {} end}
local library={Window=function(self,product,blank,title,color) assert(product=='Product' and blank=='' and title=='Test');assert(color.R==1 and color.G==0 and color.B==0); return window end}
local player={GetMouse=function() return {} end};local players={LocalPlayer=player}
local game={GetService=function(self,name) assert(name=='Players');return players end, HttpGet=function(self,url) counts.http+=1;assert(url=='https://example.invalid/a"b');return 'mock' end}
local cloneref=function(x) return x end
local loadstring=function(s) counts.compile+=1; assert(s=='mock');return function() counts.invoke+=1;return library end end
local observed={};local print=function(...) observed[#observed+1]=table.pack(...) end
`;
  const checks = `
assert(counts.http==1 and counts.compile==1 and counts.invoke==1 and counts.callbacks==1)
assert(observed[1][1]=='callbacks' and observed[1][2]==0)`;
  const script = setup + source + checks;
  const {LuauState} = await import('luau-web');
  const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-ui-replay', true)(); } finally { state.destroy(); }
  if (process.env.LUAU_EXECUTABLE) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-ui-official-'));
    try {
      const file = path.join(dir, 'replay.luau'); fs.writeFileSync(file, script);
      const result = spawnSync(process.env.LUAU_EXECUTABLE, [file], { encoding: 'utf8', timeout: 15000 });
      assert.equal(result.status, 0, result.stderr || result.stdout);
    } finally { fs.rmSync(dir, {recursive:true, force:true}); }
  }
}

for (const runtime of ['legacy', 'luau']) {
  test(`${runtime}: declared reference, simulated loader and UI trace replay with inert mocks`, async () => {
    const result = await dumpEnvironment(uiSource, {runtime, timeoutMs:30000});
    assert.match(result.source, /local (v\d+) = cloneref\(v\d+\)/);
    assert.doesNotMatch(result.source, /\bv\d+_cloneref\b|\bobject:Window|local loadstring =/);
    assert.match(result.source, /remote source not fetched/);
    assert.match(result.source, /simulated loaded result/);
    assert.match(result.source, /function body not captured|callback not executed; body not captured/);
    assert.doesNotMatch(result.source, /Runtime error|print\("not fired"\)/);
    await verifyReplay(result.source);
  });

  test(`${runtime}: clone properties share simulated instance state`, async () => {
    const source = `local a=Instance.new('Part'); local b=cloneref(a); local c=cloneref(b)
a.Name='First'; print('same',compareinstances(a,b),compareinstances(c,a),a==b,b.Name)
b.Name='Second'; print('name',a.Name,c.Name)`;
    const result = await dumpEnvironment(source, {runtime, timeoutMs:30000});
    assert.match(result.source, /print\("same", true, true, false, "First"\)/);
    assert.match(result.source, /print\("name", "Second", "Second"\)/);
  });

  test(`${runtime}: multiple HTTP results and repeated loader calls retain their own paths and arguments`, async () => {
    const source = `local first=game:HttpGet('https://example.invalid/first')
local second=game:HttpGet('https://example.invalid/second')
local f=loadstring(first, 'first-chunk')
local g=loadstring(second, 'second-chunk')
local a=g(false,nil,3,nil); local b=f(); local c=g('again')
print('done')`;
    const result = await dumpEnvironment(source, {runtime, timeoutMs:30000});
    const lines = result.source.split('\n');
    const find = (pattern) => { const line=lines.find(x=>pattern.test(x)); assert.ok(line, pattern); return line; };
    const first = find(/:HttpGet\("https:\/\/example.invalid\/first"\)/).match(/local (v\d+)/)[1];
    const second = find(/:HttpGet\("https:\/\/example.invalid\/second"\)/).match(/local (v\d+)/)[1];
    const f = find(new RegExp(`loadstring\\(${first}, "first-chunk"\\)`)).match(/local (v\d+)/)[1];
    const g = find(new RegExp(`loadstring\\(${second}, "second-chunk"\\)`)).match(/local (v\d+)/)[1];
    assert.ok(result.source.includes(`${g}(false, nil, 3, nil)`));
    assert.ok(result.source.includes(`${f}()`)); assert.ok(result.source.includes(`${g}("again")`));
  });
}

test('legacy HTTP capture does not hijack unrelated local loadstring source', async () => {
  const result = await dumpEnvironment(`local body=game:HttpGet('https://example.invalid/first'); local fn=loadstring('return 7'); print('local',fn())`, {runtime:'legacy', timeoutMs:30000});
  assert.match(result.source, /print\("local", 7\)/);
  assert.doesNotMatch(result.source, /remote source not fetched/);
});

test('Luau explicitly reports unsupported local dynamic compilation, without running it', async () => {
  const result = await dumpEnvironment(`local f,e=loadstring('print("should not run")'); print(f==nil, type(e))`, {runtime:'luau', timeoutMs:30000});
  assert.match(result.source, /dynamic loadstring source unavailable/);
  assert.match(result.source, /print\(true, "string"\)/);
  assert.doesNotMatch(result.source, /print\("should not run"\)/);
});

test('Luau proxy methods preserve shared argument graphs and nil positions', async () => {
  const result = await dumpEnvironment(`local t={}; t.self=t; game:GetService('Players'):Test(t,nil,t,nil)`, {runtime:'luau', timeoutMs:30000});
  assert.match(result.source, /table\.unpack\([\s\S]*, 1, 4\)/);
  const script = `local called=false;local game={GetService=function() return {Test=function(self,...) local a=table.pack(...);assert(a.n==4 and a[1]==a[3] and a[1].self==a[1] and a[2]==nil and a[4]==nil);called=true end} end}\n${result.source}\nassert(called)`;
  const {LuauState} = await import('luau-web'); const state = await LuauState.createAsync();
  try { await state.loadstring(script, '=trusted-proxy-replay', true)(); } finally {state.destroy();}
});

for (const runtime of ['legacy', 'luau']) {
  test(`${runtime}: identical HTTP URLs remain distinct observations and are not mistaken for code`, async () => {
    const source = `local a=game:HttpGet('https://example.invalid/x')
local b=game:HttpGet('https://example.invalid/x')
print(a,b)
local f=loadstring(a);local g=loadstring(b);f();g()`;
    const result = await dumpEnvironment(source, {runtime, timeoutMs:30000});
    const names = [...result.source.matchAll(/local (v\d+) = game:HttpGet\("https:\/\/example.invalid\/x"\)/g)].map(m=>m[1]);
    assert.equal(names.length,2); assert.notEqual(names[0],names[1]);
    assert.ok(result.source.includes(`print(${names[0]}, ${names[1]})`));
    assert.ok(result.source.includes(`loadstring(${names[0]})`));
    assert.ok(result.source.includes(`loadstring(${names[1]})`));
    assert.doesNotMatch(result.source, /ArenaEnvHttp/);
  });
}

test('legacy options callback inspection does not invoke __pairs, and keyword keys compile', async () => {
  const source = `local n=0; local opts=setmetatable({['end']=false, Callback=function() n=n+1 end}, {__pairs=function() n=n+10; return next,{},nil end}); Instance.new('Part'):Button(opts); print('count',n)`;
  const result = await dumpEnvironment(source, {runtime:'legacy', timeoutMs:30000});
  assert.match(result.source,/\["end"\] = false/); assert.match(result.source,/print\("count", 0\)/);
  const {LuauState} = await import('luau-web'); const state = await LuauState.createAsync();
  try { state.loadstring(result.source, '=trusted-options', true); } finally {state.destroy();}
});

test('Luau-only syntax auto-selects the Luau backend for the UI case', async () => {
  const source = uiSource.replace('local hit = 0', 'local hit: number = 0');
  const result = await dumpEnvironment(source, {timeoutMs:30000});
  assert.equal(result.recoveredFrom, 'luau-logger');
  await verifyReplay(result.source);
});

test('Luau UI value constructors retain component fields, including zero and false rejection', async () => {
  const source = `local a: Vector2=Vector2.new(3,4); local b=UDim2.new(.5,10,0,20); local c=UDim2.fromOffset(7,8); local d=Color3.fromRGB(255,128,0)
local ok=pcall(function() return Color3.new(false,0,0) end)
print(typeof(a),a.X,a.Y,typeof(b),b.X.Scale,b.X.Offset,b.Y.Scale,b.Y.Offset,c.X.Scale,c.X.Offset,c.Y.Offset,typeof(d),d.R,d.G,d.B,ok)
local p=Instance.new('Frame');p.Size=b;p.Position=c`;
  const result = await dumpEnvironment(source, {timeoutMs:30000});
  assert.equal(result.recoveredFrom,'luau-logger');
  assert.match(result.source,/print\("Vector2", 3, 4, "UDim2", 0\.5, 10, 0, 20, 0, 7, 8, "Color3", 1, 0\.50196078431372548, 0, false\)/);
  assert.match(result.source,/\.Size = UDim2\.new\(0\.5, 10, 0, 20\)/);
  assert.match(result.source,/\.Position = UDim2\.fromOffset\(7, 8\)/);
});

test('Luau HttpGet through a cloned game reference is still a simulated response', async () => {
  const result=await dumpEnvironment(`local g=cloneref(game); local lib=loadstring(g:HttpGet('https://example.invalid/lib'))(); lib:Run()`, {runtime:'luau',timeoutMs:30000});
  assert.match(result.source, /simulated response; not fetched/);
  assert.match(result.source, /remote source not fetched/);
  assert.match(result.source, /:Run\(\)/);
  assert.doesNotMatch(result.source, /Runtime error/);
});

test('bot and CLI expose the Luau UI trace through their existing paths', async t => {
  const {runDump}=require('../src/tools');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'arena-ui-command-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.luau'), output=path.join(dir,'output.luau');
  fs.writeFileSync(input,uiSource.replace('local hit = 0','local hit: number = 0'));
  const result=await runDump(input,output,{runtime:'luau',timeoutMs:30000});
  assert.equal(result.recoveredFrom,'luau-logger');
  await verifyReplay(fs.readFileSync(output,'utf8'));
  const cli=spawnSync(process.execPath,[path.join(__dirname,'../../Env/run.js'),input,'--luau'],{encoding:'utf8',timeout:30000});
  assert.equal(cli.status,0,cli.stderr);
  await verifyReplay(cli.stdout);
});

test('legacy generic dot and indexed calls preserve receiver, argument order and safe keys', async () => {
  const source=`local p=Instance.new('Part'); local q=Instance.new('Part')
p.Dot(q,nil,4,nil);p:Colon(q,nil);p['not a method'](q,false);p['end'](p,7)`;
  const result=await dumpEnvironment(source,{runtime:'legacy',timeoutMs:30000});
  assert.match(result.source,/v1\.Dot\(v2, nil, 4, nil\)/);
  assert.match(result.source,/v1:Colon\(v2, nil\)/);
  assert.match(result.source,/v1\["not a method"\]\(v2, false\)/);
  assert.match(result.source,/v1\["end"\]\(v1, 7\)/);
  const replay=`local calls={};local obj={}
obj.Dot=function(...) calls[1]=table.pack(...) end
obj.Colon=function(...) calls[2]=table.pack(...) end
obj['not a method']=function(...) calls[3]=table.pack(...) end
obj['end']=function(...) calls[4]=table.pack(...) end
local other={}; local i=0;local Instance={new=function() i+=1;return i==1 and obj or other end}
${result.source}
assert(calls[1].n==4 and calls[1][1]==other and calls[1][2]==nil and calls[1][3]==4 and calls[1][4]==nil)
assert(calls[2].n==3 and calls[2][1]==obj and calls[2][2]==other and calls[2][3]==nil)
assert(calls[3].n==2 and calls[3][1]==other and calls[3][2]==false)
assert(calls[4].n==2 and calls[4][1]==obj and calls[4][2]==7)`;
  const {LuauState}=await import('luau-web'); const state=await LuauState.createAsync();
  try {await state.loadstring(replay,'=trusted-methods',true)();} finally {state.destroy();}
});


test('legacy modified mock Color3 values do not recurse or masquerade as valid Color3', async () => {
  const result=await dumpEnvironment(`local c=Color3.new(1,0,0);c.R=c;print(c)`,{runtime:'legacy',timeoutMs:30000});
  assert.match(result.source,/metatable not captured/);
  assert.doesNotMatch(result.source,/print\(Color3\.new/);
  const {LuauState}=await import('luau-web');const state=await LuauState.createAsync();
  try {await state.loadstring(`local seen;local function print(v) seen=v end\n${result.source}\nassert(seen.R==seen)`,'=trusted-color-cycle',true)();} finally {state.destroy();}
});
