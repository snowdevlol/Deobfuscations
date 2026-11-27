'use strict';
// These fixtures are synthetic. No uploaded scripts, Roblox, or network run.
const test = require('node:test');
const assert = require('node:assert/strict');
const {dumpEnvironment} = require('../src/dumper');

async function run(source, extra = {}) {
  return dumpEnvironment(source, {runtime: 'luau', timeoutMs: 20000, ...extra});
}

for (const runtime of ['legacy', 'luau']) {
  test(`${runtime}: synthetic PlayerGui lookups share identity and retain constructed GUI`, async () => {
    const result=await dumpEnvironment(`
local players=game:GetService('Players')
local p=players.LocalPlayer
local gui=p:WaitForChild('PlayerGui')
local screen=Instance.new('ScreenGui'); screen.Name='BlackGui'; screen.Parent=gui
local frame=Instance.new('Frame',screen);frame.Name='Panel';frame.BackgroundColor3=Color3.fromRGB(0,0,0)
print('gui',players==game.Players,gui==p.PlayerGui,gui==p:FindFirstChild('PlayerGui'),
 gui:FindFirstChild('BlackGui')==screen,screen:FindFirstChild('Panel')==frame,frame.Parent==screen)`,
      {runtime,timeoutMs:20000});
    assert.match(result.source,/print\("gui", true, true, true, true, true, true\)/);
    assert.doesNotMatch(result.source,/Runtime error|-- Runtime:/);
    assert.match(result.source,/BackgroundColor3 = Color3\.(?:fromRGB|new)\(0, 0, 0\)/);
  });
}

test('default .dump keeps a declared PlayerGui after direct FindFirstChild', async () => {
  const result=await dumpEnvironment(`local p=game.Players.LocalPlayer
local pg=p:FindFirstChild('PlayerGui'); local screen=Instance.new('ScreenGui')
screen.Parent=pg; print('same', pg==p.PlayerGui)`,{timeoutMs:20000});
  assert.equal(result.recoveredFrom,'logger');
  assert.match(result.source,/local (v\d+) = v\d+:FindFirstChild\("PlayerGui"\)/);
  const localName=result.source.match(/local (v\d+) = v\d+:FindFirstChild\("PlayerGui"\)/)[1];
  assert.match(result.source,new RegExp(`\\.Parent = ${localName}\\b`));
  assert.match(result.source,/print\("same", true\)/);
  assert.doesNotMatch(result.source,/\.Parent = PlayerGui\b/);
});

test('Luau synthetic PlayerGui is limited to mock LocalPlayer and does not invent other children', async () => {
  const result=await run(`local p=game:GetService('Players').LocalPlayer
local pg=p:WaitForChild('PlayerGui'); local frame=Instance.new('Frame',pg)
print('missing',pg:FindFirstChild('NotCreated')==nil, p:FindFirstChild('PlayerGui')==pg)
local other=Instance.new('Player'); print('other',other:FindFirstChild('PlayerGui')==nil)`);
  assert.match(result.source,/print\("missing", true, true\)/);
  assert.match(result.source,/print\("other", true\)/);
});

test('basic black GUI example is recorded by the actual default bot dumper', async t => {
  const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
  const {runDump}=require('../src/tools');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'arena-basic-gui-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const base=path.join(__dirname,'../../Env/examples/basic-gui');
  const out=path.join(dir,'trace.luau');
  const result=await runDump(path.join(base,'input.lua'),out,{timeoutMs:20000});
  assert.equal(result.recoveredFrom,'logger');
  assert.equal(fs.readFileSync(out,'utf8'),fs.readFileSync(path.join(base,'trace.luau'),'utf8'));
  assert.match(fs.readFileSync(out,'utf8'),/print\("GUI parented", true, true\)/);
});

test('mock instance tree supports reparenting, names and bounded lookups', async () => {
  const result = await run(`
local folder=Instance.new('Folder',workspace); folder.Name='Container'
local child=Instance.new('Part',folder); child.Name='Cube'
local nested=Instance.new('Folder',child); nested.Name='Inner'
print('found',workspace:FindFirstChild('Container')==folder,folder.Cube==child,
 folder:FindFirstChild('Cube')==child, folder:FindFirstChild('Inner')==nil,
 folder:FindFirstChild('Inner',true)==nested, child:IsDescendantOf(workspace))
print('classes',folder:FindFirstChildOfClass('Part')==child,folder:FindFirstChildWhichIsA('BasePart')==child,child:IsA('Instance'),child:IsA('BasePart'))
print('counts',#workspace:GetChildren(),#folder:GetChildren(),#folder:GetDescendants())
child.Parent=workspace
print('moved',child.Parent==workspace,folder:FindFirstChild('Cube')==nil,#folder:GetChildren(),#workspace:GetChildren())
child.Name='Renamed';print('renamed',workspace:FindFirstChild('Cube')==nil,workspace:FindFirstChild('Renamed')==child)
print('missing',folder:WaitForChild('Missing',1)==nil)`);
  assert.match(result.source, /print\("found", true, true, true, true, true, true\)/);
  assert.match(result.source, /print\("classes", true, true, true, true\)/);
  assert.match(result.source, /print\("counts", 1, 1, 2\)/);
  assert.match(result.source, /print\("moved", true, true, 0, 2\)/);
  assert.match(result.source, /print\("renamed", true, true\)/);
  assert.match(result.source, /simulated WaitForChild returns immediately/);
  assert.match(result.source, /print\("missing", true\)/);
  assert.doesNotMatch(result.source, /Runtime error/);
  const {LuauState} = await import('luau-web');
  const state = await LuauState.createAsync();
  try { state.loadstring(result.source, '=synthetic-trace-syntax', true); }
  finally { state.destroy(); }
});

test('mock attributes and hierarchy are shared across cloned references', async () => {
  const result = await run(`
local folder=Instance.new('Folder'); local alias=cloneref(folder)
local part=Instance.new('Part',alias);part.Name='X'
alias:SetAttribute('enabled',false); folder:SetAttribute('count',3)
local attrs=alias:GetAttributes(); attrs.count=99
print('same',compareinstances(alias,folder), folder:FindFirstChild('X')==part,
 folder:GetAttribute('enabled'),alias:GetAttribute('count'),attrs.count)
alias:SetAttribute('enabled',nil);print('removed',folder:GetAttribute('enabled')==nil)`);
  assert.match(result.source, /print\("same", true, true, false, 3, 99\)/);
  assert.match(result.source, /print\("removed", true\)/);
  assert.doesNotMatch(result.source, /Runtime error/);
});

test('destroy and invalid parent cycles are simulated without invoking callbacks', async () => {
  const result = await run(`
local a=Instance.new('Folder',workspace);local b=Instance.new('Folder',a)
local calls=0;b.ChildAdded:Connect(function() calls+=1 end)
local ok=pcall(function() a.Parent=b end)
print('cycle',ok,a.Parent==workspace,b.Parent==a)
a:Destroy();local ok2=pcall(function() a.Parent=workspace end)
print('destroyed',a.Parent==nil,b.Parent==nil,#workspace:GetChildren(),ok2,calls)`);
  assert.match(result.source, /print\("cycle", false, true, true\)/);
  assert.match(result.source, /print\("destroyed", true, true, 0, false, 0\)/);
  assert.doesNotMatch(result.source, /Runtime error/);
});

test('unsupported class ancestry and bad attributes fail explicitly', async () => {
  const result = await run(`
local a=Instance.new('MadeUpClass')
local ok=pcall(function() return a:IsA('BasePart') end)
local ok2=pcall(function() a:SetAttribute('table',{}) end)
local ok3=pcall(function() a.Parent=Vector3.new() end)
print('unsupported',ok,ok2,ok3)`);
  assert.match(result.source, /print\("unsupported", false, false, false\)/);
});

test('instance and attribute limits surface even when a target catches the error', async () => {
  const result = await run(`
local a=Instance.new('Folder')
for i=1,129 do pcall(function() a:SetAttribute('x'..i,i) end) end
print('after limit')`, {trace:true});
  const doc=JSON.parse(result.source);
  assert.equal(doc.diagnostics.instanceLimit,true);
  assert.equal(doc.trace.complete,false);
  assert.ok(doc.trace.events.some(event=>event.type==='invoke' && event.args.includes('after limit')));
});

test('oversized attribute names are counted as a limit even if caught', async () => {
  const result = await run(`local a=Instance.new('Folder');pcall(function() a:SetAttribute(string.rep('x',1025),1) end);print('continued')`, {trace:true});
  const doc=JSON.parse(result.source);
  assert.equal(doc.diagnostics.instanceLimit,true);
  assert.equal(doc.trace.complete,false);
});

test('constructed mock count is bounded and reported in a caught-error run', async () => {
  const result = await run(`
local ok=true
for i=1,1025 do ok=pcall(function() Instance.new('Part') end) end
print('created',ok)`, {trace:true});
  const doc=JSON.parse(result.source);
  assert.equal(doc.diagnostics.instanceLimit,true);
  assert.equal(doc.trace.complete,false);
  assert.ok(doc.trace.events.some(event=>event.type==='invoke' && event.args==='"created", false'));
});

test('synthetic player character retains Humanoid lookup after adding a child', async () => {
  const result = await run(`
local player=game:GetService('Players').LocalPlayer
local c=player.Character
local h=c:FindFirstChildOfClass('Humanoid')
Instance.new('Folder',c)
print('same',c:FindFirstChildOfClass('Humanoid')==h,h.ClassName)`);
  assert.match(result.source,/print\("same", true, "Humanoid"\)/);
});

test('cloned game services use the canonical service cache', async () => {
  const result = await run(`
local g=cloneref(game)
local a=g:GetService('Players')
local b=game:GetService('Players')
print('same service',a==b)`);
  assert.match(result.source,/print\("same service", true\)/);
});

test('CLI and bot tool expose the same simulated instance tree in Luau mode', async t => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const {spawnSync} = require('node:child_process');
  const {runDump} = require('../src/tools');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-tree-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const input = path.join(dir, 'input.luau'), output = path.join(dir, 'trace.luau');
  fs.writeFileSync(input, `local f=Instance.new('Folder',workspace);f.Name='Box';print(workspace:FindFirstChild('Box')==f)`);
  const result = await runDump(input, output, {runtime:'luau', timeoutMs:20000});
  assert.equal(result.recoveredFrom, 'luau-logger');
  assert.match(fs.readFileSync(output, 'utf8'), /print\(true\)/);
  const cli = spawnSync(process.execPath, [path.join(__dirname, '../../Env/run.js'), input, '--luau'], {encoding:'utf8', timeout:20000});
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /print\(true\)/);
});

test('Workspace service and game.Workspace share the simulated root', async () => {
  const result=await run(`local w=game:GetService('Workspace');local p=Instance.new('Part',w);p.Name='Sample';print(w==workspace,game.Workspace==w,workspace:FindFirstChild('Sample')==p)`);
  assert.match(result.source,/print\(true, true, true\)/);
});

test('new instance state remains fresh in separate logger runs', async () => {
  const first=await run(`Instance.new('Part',workspace);print(#workspace:GetChildren())`);
  const second=await run(`print(#workspace:GetChildren())`);
  assert.match(first.source,/print\(1\)/);
  assert.match(second.source,/print\(0\)/);
});
