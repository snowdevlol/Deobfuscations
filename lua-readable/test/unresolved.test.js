import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {format} from '../src/format.js';
import {normalize} from '../src/normalize.js';
import {resolveUninitialized} from '../src/unresolved.js';
import {decompile} from '../src/index.js';

test('label only reads before a generated local is assigned', () => {
  const ir=parse('local L0_1, L1_1\nL0_1=L0_1\nprint(L1_1)\nL1_1=2\nprint(L1_1)');
  assert.equal(normalize(ir),1);
  assert.deepEqual(resolveUninitialized(ir),{complete:true,count:1});
  assert.equal(format(ir.ast),'local unresolved_1\nlocal L0_1, L1_1\nprint(unresolved_1)\nL1_1 = 2\nprint(L1_1)\n');
});
test('allocate collision-free unresolved names and distinct values', () => {
  const ir=parse('local L0_1,L1_1\nprint(unresolved_1,L0_1,L1_1,L0_1)');
  assert.deepEqual(resolveUninitialized(ir),{complete:true,count:2});
  assert.equal(format(ir.ast),'local unresolved_2, unresolved_3\nlocal L0_1, L1_1\nprint(unresolved_1, unresolved_2, unresolved_3, unresolved_2)\n');
});
test('do not make claims about flows with branches, closures or shadowing', () => {
  for (const source of [
    'local L0_1\nif cond then L0_1=1 end\nprint(L0_1)',
    'local L0_1\nlocal function f() return L0_1 end\nreturn f',
    'local L0_1\nlocal L0_1\nreturn L0_1',
  ]) {
    const ir=parse(source);
    assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});
    assert.doesNotMatch(format(ir.ast),/unresolved_/);
  }
});
test('report and placeholder are stable across a second pass', async () => {
  const source='local L0_1,L1_1\nL0_1=L0_1\nprint(L1_1)';
  const result=await decompile(source,{names:'off'});
  assert.equal(result.ok,true); assert.equal(result.report.unresolvedValues,1);
  assert.equal(result.report.passes.unresolved,1);
  assert.match(result.code,/-- unresolved: 1 values/);
  assert.equal((await decompile(result.code,{names:'off'})).code,result.code);
});
test('unanalysed control flow keeps unknown count', async () => {
  const result=await decompile('local L1_1\nif flag then L1_1=1 end\nreturn L1_1');
  assert.equal(result.ok,true); assert.equal(result.report.unresolvedValues,null);
  assert.match(result.code,/-- unresolved: unknown values/);
});
test('multi-result initialization and later assignments are not guessed as missing', () => {
  for(const source of [
    'local L0_1,L1_1 = f()\nprint(L0_1,L1_1)',
    'local L0_1,L1_1\nL0_1,L1_1 = f()\nprint(L0_1,L1_1)',
    'local L0_1 = nil\nreturn L0_1',
  ]) {const ir=parse(source); assert.deepEqual(resolveUninitialized(ir),{complete:true,count:0});}
});
test('assignment reads on the right are analyzed before writes on the left', () => {
  const ir=parse('local L0_1,L1_1\nL0_1,L1_1 = L1_1,L0_1\nreturn L0_1,L1_1');
  assert.deepEqual(resolveUninitialized(ir),{complete:true,count:2});
  assert.match(format(ir.ast),/L0_1, L1_1 = unresolved_1, unresolved_2/);
});
test('explicit VM unresolved placeholders never produce a false zero count', async () => {
  const result=await decompile('return UNRESOLVED_EDGE(1)');
  assert.equal(result.ok,true); assert.equal(result.report.unresolvedValues,null);
  assert.match(result.code,/-- unresolved: unknown values/);
  assert.match(result.code,/UNRESOLVED_EDGE/);
});
test('register-style v locals read before initialization are marked without inventing values', async () => {
  const result=await decompile('local v12,v13,v14\nv12=hookmetamethod\nv12=v12(v13,v14)\nreturn v12');
  assert.equal(result.ok,true);
  assert.equal(result.report.unresolvedValues,2);
  assert.match(result.code,/hookmetamethod\(unresolved_1, unresolved_2\)/);
  assert.equal((await decompile(result.code)).code,result.code);
});
test('mark a straight-line callback local read while keeping overall coverage unknown', async () => {
  const source='local function a(A0_2)\nlocal L1_2,L2_2,L3_2\nL1_2=game.Players.LocalPlayer.Character\nL2_2=L1_2\nL1_2=L1_2.WaitForChild\nL1_2=L1_2(L2_2,L3_2)\nL1_2.WalkSpeed=A0_2\nend\nreturn a';
  const result=await decompile(source,{target:'lua51',names:'off'});
  assert.equal(result.ok,true); assert.equal(result.report.unresolvedValues,null);
  assert.equal(result.report.passes.unresolved,1);
  assert.match(result.code,/local function a\(A0_2\)\n    local unresolved_1/);
  assert.match(result.code,/:WaitForChild\(unresolved_1\)/);
  assert.doesNotMatch(result.code,/Humanoid/);
  assert.equal((await decompile(result.code,{target:'lua51',names:'off'})).code,result.code);
});
test('callback parameter values and initialized multi-returns are not treated as missing', () => {
  const ir=parse('function a(A0_2) local L0_2,L1_2=f() print(A0_2,L0_2,L1_2) end');
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});
  assert.doesNotMatch(format(ir.ast),/unresolved_/);
});
test('do not mark reads in callback bodies with branches, captures or ambiguous shadowing', () => {
  for(const source of [
    'function a() local L0_2 if cond then L0_2=1 end print(L0_2) end',
    'function a() local L0_2 local function inner() return L0_2 end return inner end',
    'function a(L0_2) local L0_2 print(L0_2) end',
  ]) {const ir=parse(source); assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0}); assert.doesNotMatch(format(ir.ast),/unresolved_/);}
});
test('callback placeholder is not added past the Lua active-local limit', () => {
  const locals=Array.from({length:200},(_,i)=>`L${i}_2`).join(',');
  const ir=parse(`function a() local ${locals} return L0_2 end`);
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});
  assert.doesNotMatch(format(ir.ast),/unresolved_/);
});
test('multiple callback scopes get distinct collision-free placeholders', async () => {
  const source='local unresolved_1\nfunction a() local L0_2 print(L0_2) end\nfunction b() local L0_2 print(L0_2) end';
  const r=await decompile(source,{target:'lua51',names:'off'});
  assert.equal(r.ok,true); assert.equal(r.report.passes.unresolved,2);
  assert.equal(r.report.unresolvedValues,null);
  assert.match(r.code,/local unresolved_2/); assert.match(r.code,/local unresolved_3/);
  assert.equal((await decompile(r.code,{target:'lua51',names:'off'})).code,r.code);
});
test('skipped over-limit callback does not consume later placeholder names', async () => {
  const locals=Array.from({length:200},(_,i)=>`L${i}_2`).join(',');
  const source=`function a() local ${locals} print(L0_2) end\nfunction b() local L0_3 print(L0_3) end`;
  const r=await decompile(source,{target:'lua51',names:'off'});
  assert.equal(r.ok,true); assert.equal(r.report.passes.unresolved,1);
  assert.match(r.code,/function b\(\)\n    local unresolved_1/);
  assert.equal((await decompile(r.code,{target:'lua51',names:'off'})).code,r.code);
});
test('disabling unresolved analysis leaves callback reads untouched', async () => {
  const source='function a() local L0_2 return L0_2 end';
  const r=await decompile(source,{target:'lua51',names:'off',unresolved:false});
  assert.equal(r.ok,true); assert.equal(r.report.passes.unresolved,0);
  assert.doesNotMatch(r.code,/unresolved_\d/);
});
test('label definitely uninitialized reads inside simple conditional branches', async () => {
  const source='function callback(key)\nlocal L3_2\nif key == "WalkSpeed" then return L3_2 end\nif key == "JumpPower" then return L3_2 end\nL3_2=tonumber\nreturn L3_2\nend';
  const result=await decompile(source,{target:'lua51',names:'off'});
  assert.equal(result.ok,true); assert.equal(result.report.unresolvedValues,null);
  assert.equal(result.report.passes.unresolved,1);
  assert.equal((result.code.match(/return unresolved_1/g)||[]).length,2);
  assert.match(result.code,/return L3_2/);
  assert.equal((await decompile(result.code,{target:'lua51',names:'off'})).code,result.code);
});
test('a conditional write prevents treating the post-branch value as definitely nil', () => {
  const ir=parse('function callback(cond) local L0_2 if cond then L0_2=1 end return L0_2 end');
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});
  assert.doesNotMatch(format(ir.ast),/unresolved_/);
});
test('a read before a conditional write is marked but the later mixed state is retained', () => {
  const ir=parse('function callback(cond) local L0_2 print(L0_2) if cond then L0_2=1 end return L0_2 end');
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:1});
  const code=format(ir.ast);
  assert.match(code,/print\(unresolved_1\)/); assert.match(code,/return L0_2/);
});
test('local declarations, loops and captured locals inside conditional blocks block partial analysis', () => {
  for(const src of [
    'function a(cond) local L0_2 if cond then local L1_2 print(L1_2) end return L0_2 end',
    'function a(cond) local L0_2 while cond do local L1_2 print(L1_2) end return L0_2 end',
    'function a(cond) local L0_2 if cond then local function f() return L0_2 end end return L0_2 end',
  ]) {const ir=parse(src); assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});}
});
test('nested branches and do blocks join state without guessing later reads', () => {
  const source='function cb(a,b) local L0_2 if a then if b then print(L0_2) else L0_2=1 end else do print(L0_2) end end return L0_2 end';
  const ir=parse(source); assert.equal(ir.ok,true);
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:1});
  const text=format(ir.ast);
  assert.equal((text.match(/print\(unresolved_1\)/g)||[]).length,2);
  assert.match(text,/return L0_2/);
});
test('if all branches initialize a local do not mark the later read', () => {
  const ir=parse('function cb(a) local L0_2 if a then L0_2=1 else L0_2=2 end return L0_2 end');
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});
  assert.doesNotMatch(format(ir.ast),/unresolved_/);
});
test('while loop marks only locals that remain uninitialized on every iteration', async () => {
  const src='function cb() local L0_2,L1_2 while flag do print(L0_2) L1_2=L0_2 end end';
  const r=await decompile(src,{target:'lua51',names:'off'});
  assert.equal(r.ok,true); assert.equal(r.report.passes.unresolved,1); assert.equal(r.report.unresolvedValues,null);
  assert.match(r.code,/print\(unresolved_1\)/); assert.match(r.code,/L1_2 = unresolved_1/);
  assert.equal((await decompile(r.code,{target:'lua51',names:'off'})).code,r.code);
});
test('do not mark a loop read if a previous iteration could initialize it', () => {
  for(const source of [
    'function cb() local L0_2 while flag do print(L0_2) L0_2=1 end end',
    'function cb() local L0_2 repeat print(L0_2) L0_2=1 until flag end',
  ]) {const ir=parse(source); assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});}
});
test('loop breaks and nested if paths never make mixed loop state appear uninitialized', () => {
  const ir=parse('function cb() local L0_2,L1_2 while flag do if stop then break end print(L0_2) if cond then L1_2=1 end end print(L0_2,L1_2) end');
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:1});
  const text=format(ir.ast); assert.match(text,/print\(unresolved_1\)/); assert.match(text,/print\(unresolved_1, L1_2\)/);
});
test('opaque for loops invalidate written registers but do not invent loop-variable values', () => {
  const ir=parse('function cb() local L0_2,L1_2,L2_2 while flag do print(L0_2,L2_2) for L1_2 in iter() do L2_2=1 print(L1_2,L0_2) end end end');
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:1});
  const text=format(ir.ast); assert.match(text,/print\(unresolved_1, L2_2\)/);
  assert.match(text,/print\(L1_2, L0_2\)/);
});
test('repeat conditions and while tests retain invariant nil values', () => {
  for(const source of [
    'function cb() local L0_2 while L0_2 do side() end end',
    'function cb() local L0_2 repeat side() until L0_2 end',
  ]) {const ir=parse(source); assert.deepEqual(resolveUninitialized(ir),{complete:false,count:1}); assert.match(format(ir.ast),/unresolved_1/);}
});
test('opaque numeric for shadowing cannot turn a later read into a guessed placeholder', () => {
  const ir=parse('function cb() local L0_2 for L0_2=1,2 do print(L0_2) end return L0_2 end');
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});
  assert.doesNotMatch(format(ir.ast),/unresolved_/);
});
test('placeholder budget includes hidden loop control locals', () => {
  const locals=Array.from({length:196},(_,i)=>`L${i}_2`).join(',');
  const ir=parse(`function cb() local ${locals} print(L0_2) for i=1,2 do side() end end`);
  assert.deepEqual(resolveUninitialized(ir),{complete:false,count:0});
  assert.doesNotMatch(format(ir.ast),/unresolved_/);
});
