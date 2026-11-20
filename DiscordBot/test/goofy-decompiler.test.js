'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {transform,MAX_INPUT}=require('../../Decompliers/Goofy/bot-adapter');
const {decompile}=require('../src/decomplier');
const root=path.resolve(__dirname,'../..');
const sample=n=>fs.readFileSync(path.join(root,'GoofyScrator/results/v11-validated',`obfuscated (${n}).deobfuscated.lua`),'utf8');
const MARKER='-- Arena Goofy v11 reconstructed source; behavior not verified.\n';

test('exact known guard bundles yield clearly labelled separate payload views',()=>{
  for (const [text,expected] of [[sample(13),'print("Hello World")'],[sample(19),'local tick_58 = tick()'],[fs.readFileSync(path.join(root,'GoofyScrator/obfuscated (28).deobfuscated.lua'),'utf8'),'print("Hello World")']]) {
    const result=transform(text); assert.equal(result.mode,'candidate');
    assert.match(result.source,/^-- UNVERIFIED GOOFY READING CANDIDATE/);
    assert.match(result.source,/guard bundle.*removed/); assert.match(result.source,/change errors, side effects and execution paths/);
    assert.ok(result.source.includes(expected)); assert.doesNotMatch(result.source,/debug\.traceback|task\.defer/);
  }
});

test('known guard can be recognized after the generated tuple helpers',()=>{
  const helpers='local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n';
  const result=transform(helpers+fs.readFileSync(path.join(root,'GoofyScrator/obfuscated (28).deobfuscated.lua'),'utf8'));
  assert.equal(result.mode,'candidate');
  assert.match(result.source,/guard bundle.*removed/);
  assert.match(result.source,/print\("Hello World"\)/);
  assert.doesNotMatch(result.source,/task\.defer/);
});

test('guard stripping refuses changed statements, preserved comments and later references',()=>{
  const source=sample(13);
  for (const changed of [source.replace('workspace.CurrentCamera.CFrame:Inverse()', 'workspace.CurrentCamera.CFrame:Inverse(); print("important")'),
    source.replace('local random_1 =', '-- important inside guard\nlocal random_1 ='),source+'\nprint(random_1)\n',source+'\nprint(callback_31)\n']) {
    const out=transform(changed).source;
    assert.doesNotMatch(out,/Heuristic payload view/); assert.match(out,/task\.defer/);
  }
});

test('inline pass requires one call result used only as the next condition',()=>{
  const safe='local check = f()\nif check then print("yes") else print("no") end\n';
  const result=transform(safe); assert.equal(result.mode,'candidate');assert.match(result.source,/if \(f\(\)\) then/);
  for(const s of ['local check=f()\nif check then print(check) end','local check=f(check)\nif check then print(1) end',
    'local check=f()\n-- preserve comment\nif check then print(1) end','local check=f()\nprint(1)\nif check then print(2) end']) {
    assert.equal(transform(s).mode,'formatted');
  }
  assert.throws(()=>transform('x'.repeat(MAX_INPUT+1)));
  assert.throws(()=>transform('local x = ='));
});

test('installed Goofy plugin never evaluates source and reports candidate or unchanged formatting', async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-decompiler-test-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'), output=path.join(dir,'result.lua');
  fs.writeFileSync(input,MARKER+sample(13));
  const r=await decompile(input,output,{root:path.join(root,'Decompliers'),tmpDir:dir,timeoutMs:15000});
  assert.equal(r.family,'Goofy');assert.equal(r.mode,'candidate');assert.match(fs.readFileSync(output,'utf8'),/print\("Hello World"\)/);
  const never=path.join(dir,'never-created');
  const data=MARKER+`os.execute('touch ${never}')\nprint('not executed')\n`;
  fs.writeFileSync(input,data);
  const unchanged=await decompile(input,output,{root:path.join(root,'Decompliers'),tmpDir:dir,timeoutMs:15000});
  assert.equal(unchanged.mode,'formatted');assert.equal(fs.readFileSync(output,'utf8'),data);assert.equal(fs.existsSync(never),false);
});

test('optional pass preserves Goofy main source when it fails or is skipped', async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-fallback-')); t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const goofy=require('../src/goofy'),old=goofy.runGoofy;
  goofy.runGoofy=async (_input,out)=>{fs.writeFileSync(out,'local x = = invalid');return {provider:'local',size:19};};
  t.after(()=>{goofy.runGoofy=old;});
  const {runTool}=require('../src/tools'),input=path.join(dir,'input.lua'),output=path.join(dir,'output.lua');fs.writeFileSync(input,'print(1)');
  for(const opt of [{},{skipGoofyDecompiler:true}]) {
    const r=await runTool('goofy',input,output,{...opt,tmpDir:dir,timeoutMs:10000});
    assert.equal(r.goofyReadableCandidate,undefined); assert.equal(fs.readFileSync(output,'utf8'),'local x = = invalid');
    assert.equal(fs.existsSync(output+'.goofy-candidate.lua'),false);assert.equal(fs.existsSync(output+'.goofy-decompiler-input'),false);
  }
});

test('tuple cleanup reduces synthetic helper plumbing without running Lua',()=>{
  const helpers='local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n';
  const body='local function f()\nlocal p=pack_values(compute())\nreturn unpack_values(p,1,p.n)\nend\npack_values(print("hello"))\nreturn f\n';
  const result=transform(helpers+body);
  assert.equal(result.mode,'candidate');
  assert.match(result.source,/NOT THE ORIGINAL PROGRAM/);
  assert.match(result.source,/return compute\(\)/);
  assert.match(result.source,/print\("hello"\)/);
  assert.doesNotMatch(result.source,/local function pack_values|local unpack_values|pack_values\(print/);
  assert.match(result.source,/assuming standard select\/unpack/);
});

test('tuple cleanup refuses redefined helpers, comments, and reused temporaries',()=>{
  const helpers='local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n';
  const cases=[
    'local function f(pack_values) pack_values(print("hello")) end\nreturn f',
    'pack_values = strange\npack_values(print("hello"))',
    'local function f() local p=pack_values(compute()) -- keep\nreturn unpack_values(p,1,p.n) end\nreturn f',
    'local function f() local p=pack_values(compute()) print(p) return unpack_values(p,1,p.n) end\nreturn f',
    'local function f() local p=pack_values(compute()) return unpack_values(p,2,p.n) end\nreturn f',
  ];
  for(const body of cases)assert.equal(transform(helpers+body).mode,'formatted',body);
});

test('new bounded beta guard template strips only the exact bundle as an unverified view',()=>{
  const helpers='local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n';
  const guard=fs.readFileSync(path.join(root,'Decompliers/Goofy/guard-pattern-beta.lua'),'utf8');
  const source=helpers+guard+'\nprint("payload")\n';
  const result=transform(source);
  assert.equal(result.mode,'candidate');
  assert.match(result.source,/guard bundle.*removed/);
  assert.doesNotMatch(result.source,/task\.defer|debug\.traceback/);
  assert.match(result.source,/print\("payload"\)/);
  const changed=source.replace('NextNumber(0.5, 10)', 'NextNumber(0.5, 11)');
  assert.doesNotMatch(transform(changed).source,/guard bundle.*removed/);
});

test('legacy beta guard with leaked phi is only removed in a marked candidate',()=>{
  const helpers='local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n';
  const guard=fs.readFileSync(path.join(root,'Decompliers/Goofy/guard-pattern-beta-phi.lua'),'utf8');
  const candidate=transform(helpers+guard+'\nprint("payload")');
  assert.match(candidate.source,/NOT THE ORIGINAL PROGRAM/);
  assert.match(candidate.source,/guard bundle.*removed/);
  assert.doesNotMatch(candidate.source,/__g_phi|debug\.traceback/);
  assert.doesNotMatch(transform(helpers+guard+'\nprint(__g_phi)').source,/guard bundle.*removed/);
});

test('beta wrapper plumbing is simplified before the exact phi guard is matched',()=>{
  const helpers='local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n';
  let guard=fs.readFileSync(path.join(root,'Decompliers/Goofy/guard-pattern-beta-phi.lua'),'utf8');
  guard=guard.replace('return workspace.CurrentCamera.CFrame.Inverse(workspace.CurrentCamera.CFrame)',
    'local pp1=pack_values(workspace.CurrentCamera.CFrame.Inverse(workspace.CurrentCamera.CFrame))\n return unpack_values(pp1,1,pp1.n)');
  guard=guard.replace('return __g_vec1:FuzzyEq(__g_vec2)',
    'local pp2=pack_values(__g_vec1:FuzzyEq(__g_vec2))\n return unpack_values(pp2,1,pp2.n)');
  guard=guard.replace('    __g_fail()','    pack_values(__g_fail())');
  const result=transform(helpers+guard+'\nprint("payload")\n');
  assert.equal(result.mode,'candidate');
  assert.match(result.source,/guard bundle.*removed/);
  assert.doesNotMatch(result.source,/task\.defer|debug\.traceback|__g_phi/);
  assert.match(result.source,/print\("payload"\)/);
});
