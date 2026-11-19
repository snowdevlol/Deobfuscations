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
  const goofy=require('../src/goofy'),old=goofy.runGoofyAdaptive;
  goofy.runGoofyAdaptive=async (_input,out)=>{fs.writeFileSync(out,'local x = = invalid');return {provider:'local',size:19};};
  t.after(()=>{goofy.runGoofyAdaptive=old;});
  const {runTool}=require('../src/tools'),input=path.join(dir,'input.lua'),output=path.join(dir,'output.lua');fs.writeFileSync(input,'print(1)');
  for(const opt of [{},{skipGoofyDecompiler:true}]) {
    const r=await runTool('goofy',input,output,{...opt,tmpDir:dir,timeoutMs:10000});
    assert.equal(r.goofyReadableCandidate,undefined); assert.equal(fs.readFileSync(output,'utf8'),'local x = = invalid');
    assert.equal(fs.existsSync(output+'.goofy-candidate.lua'),false);assert.equal(fs.existsSync(output+'.goofy-decompiler-input'),false);
  }
});
