import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decompile} from '../src/index.js';
test('output parses and is idempotent', async () => {
  const first=await decompile('local x\nx=x\nx=1\nreturn x');
  assert.equal(first.ok,true); assert.equal(first.report.passes.normalize,1);
  const second=await decompile(first.code); assert.equal(second.ok,true); assert.equal(second.code,first.code);
});
test('reject syntax without revealing input text', async () => {
  const result=await decompile('local sensitiveSecret = (');
  assert.equal(result.ok,false); assert.equal(result.code,'PARSE_FAILED');
  assert.doesNotMatch(JSON.stringify(result),/sensitiveSecret/);
});
test('no goto output for targets without goto', async () => {
  const result=await decompile('goto done\n::done::\nreturn 1',{target:'lua51'});
  assert.equal(result.ok,true); assert.doesNotMatch(result.code,/\bgoto\b|::/);
});
test('reject expressions with ambiguous multiple-return parentheses without changing arity', async () => {
  const result=await decompile('return (f())');
  assert.equal(result.ok,false); assert.equal(result.code,'UNSUPPORTED_SYNTAX');
});
test('register-style method calls produce stable readable Lua', async () => {
  const result=await decompile('local L8_1, L9_1\nL8_1=game\nL9_1=L8_1\nL8_1=L8_1.GetService\nL8_1=L8_1(L9_1,"Players")\nreturn L8_1');
  assert.equal(result.ok,true); assert.match(result.code,/game:GetService\("Players"\)/);
  assert.equal((await decompile(result.code)).code,result.code);
});
test('parentheses around multi-return calls remain protected even with comments', async () => {
  const result=await decompile('return (--[[hidden]] f() --[[hidden]] )');
  assert.equal(result.ok,false); assert.equal(result.code,'UNSUPPORTED_SYNTAX');
});
test('Lua 5.2-only literals are not emitted for target Lua 5.1', async () => {
  const result=await decompile('return "a\\z b"',{target:'lua51'});
  assert.equal(result.ok,false); assert.equal(result.code,'UNSUPPORTED_TARGET');
});
test('do not claim an unresolved-value count before dataflow is implemented', async () => {
  const result=await decompile('local L1_1\nif flag then L1_1=1 end\nreturn L1_1');
  assert.equal(result.ok,true);
  assert.equal(result.report.unresolvedValues,null);
  assert.match(result.code,/-- unresolved: unknown values/);
  assert.equal((await decompile(result.code)).code,result.code);
});
test('ordinary nested calls retain multiple-return arity', async () => {
  const result=await decompile('return f(g())');
  assert.equal(result.ok,true);
  assert.match(result.code,/return f\(g\(\)\)/);
  assert.equal((await decompile(result.code)).code,result.code);
  assert.equal((await decompile('return f((g()))')).code,'UNSUPPORTED_SYNTAX');
});
test('vararg function parameter is not mistaken for a parenthesized expression', async () => {
  const result=await decompile('local function f(...) return ... end\nreturn f');
  assert.equal(result.ok,true);
  assert.match(result.code,/function f\(\.\.\.\)/);
});
test('literal and global call cleanup stays stable', async () => {
  const source='local L0_1\nL0_1=print\nL0_1("hello")\nlocal L1_1="done"\nreturn L1_1';
  const result=await decompile(source);
  assert.equal(result.ok,true);
  assert.equal(result.report.passes.exprs,1);
  assert.equal(result.report.passes.calls,1);
  assert.match(result.code,/print\("hello"\)/);
  assert.match(result.code,/return "done"/);
  assert.equal((await decompile(result.code)).code,result.code);
});
test('semantic service names are inferred without changing fields and stay stable', async () => {
  const result=await decompile('local L0_1=game:GetService("Players")\nreturn L0_1.LocalPlayer');
  assert.equal(result.ok,true); assert.match(result.code,/local players = game:GetService\("Players"\)/);
  assert.match(result.code,/return players\.LocalPlayer/);
  assert.equal((await decompile(result.code)).code,result.code);
});
test('table assembly reports iteration-order assumption and preserves it on rerun', async () => {
  const source='local L0_1={}\nL0_1.text="Option"\nL0_1[1]=2\nreturn L0_1';
  const result=await decompile(source);
  assert.equal(result.ok,true);
  assert.match(result.code,/-- assumptions: table_iteration_order/);
  assert.deepEqual(result.report.assumptions,['table_iteration_order']);
  assert.equal((await decompile(result.code)).code,result.code);
});
test('double negation retains both unary nodes through formatting and reparsing', async () => {
  const result=await decompile('return - -x');
  assert.equal(result.ok,true);
  assert.doesNotMatch(result.code,/return --/);
  assert.match(result.code,/return - -x/);
  assert.equal((await decompile(result.code)).code,result.code);
});
test('parenthesized call statements stay separate under lua52', async () => {
  const source='f();(function() end)()';
  const result=await decompile(source,{target:'lua52'});
  assert.equal(result.ok,true);
  assert.match(result.code,/f\(\);\n\(function/);
  assert.equal((await decompile(result.code,{target:'lua52'})).code,result.code);
});
test('protect multiple-return parentheses on Lua string and table call sugar', async () => {
  for(const source of ['return (f "x")','return (f {})','return g((f "x"))','local x,y = (f {})']) {
    const result=await decompile(source,{target:'lua52'});
    assert.equal(result.ok,false);
    assert.equal(result.code,'UNSUPPORTED_SYNTAX');
  }
  for(const source of ['return f "x"','return f {}','return g(f "x")']) {
    const result=await decompile(source,{target:'lua52'});
    assert.equal(result.ok,true);
  }
});
test('PSU-style callback SELF calls keep unresolved arguments and remain stable', async () => {
  const source='local function one(A0_2)\nlocal L1_2,L2_2,L3_2\nL1_2=game.Players.LocalPlayer.Character\nL2_2=L1_2\nL1_2=L1_2.WaitForChild\nL1_2=L1_2(L2_2,L3_2)\nL1_2.WalkSpeed=A0_2\nend\nlocal function two(A0_2) return A0_2 end\nreturn one,two';
  const result=await decompile(source,{target:'lua51'});
  assert.equal(result.ok,true);
  assert.equal(result.report.passes.calls,1);
  assert.match(result.code,/:WaitForChild\(unresolved_1\)/);
  assert.match(result.code,/function one\(walkSpeed\)/);
  assert.match(result.code,/\.WalkSpeed = walkSpeed/);
  assert.equal(result.report.unresolvedValues,null);
  const again=await decompile(result.code,{target:'lua51'});
  assert.equal(again.ok,true); assert.equal(again.code,result.code);
});
test('register-like v12 remains the result and an unknown call argument is preserved', async () => {
  const source='local v12,v13,v14\nv12=window\nv13=v12\nv12=v12.CreateWindow\nv12=v12(v13,v14)\nreturn v12';
  const result=await decompile(source,{target:'lua51'});
  assert.equal(result.ok,true);
  assert.match(result.code,/v12 = window:CreateWindow\(unresolved_1\)/);
  assert.match(result.code,/return v12/);
  assert.equal(result.report.unresolvedValues,1);
  assert.doesNotMatch(result.code,/CreateWindow\("/);
});
test('PSU-style while loops mark invariant nil registers but retain mixed-iteration arguments', async () => {
  const source='function cb() local L0_2,L1_2,L2_2,L3_2,L4_2,L5_2 while flag do L0_2=game L1_2=L0_2 L0_2=L0_2.GetService L0_2=L0_2(L1_2,L2_2) print(L5_2,L2_2) L2_2=1 for L3_2 in iter() do L4_2=2 end end end';
  const r=await decompile(source,{names:'off'});
  assert.equal(r.ok,true); assert.equal(r.report.unresolvedValues,null); assert.equal(r.report.passes.unresolved,1);
  assert.match(r.code,/:GetService\(L2_2\)/); assert.match(r.code,/print\(unresolved_1, L2_2\)/);
  assert.doesNotMatch(r.code,/GetService\("/);
  assert.equal((await decompile(r.code,{names:'off'})).code,r.code);
});
test('literal extraction makes proven callback arguments visible without dropping assignments', async () => {
  const source='function cb() local L0_2,L1_2 L0_2="Players" L1_2=game L1_2=game:GetService(L0_2) return L1_2 end';
  const result=await decompile(source,{target:'lua51',names:'off'});
  assert.equal(result.ok,true); assert.equal(result.report.passes.values,1);
  assert.match(result.code,/L0_2 = "Players"/); assert.match(result.code,/GetService\("Players"\)/);
  assert.equal((await decompile(result.code,{target:'lua51',names:'off'})).code,result.code);
  const disabled=await decompile(source,{target:'lua51',names:'off',values:false});
  assert.equal(disabled.ok,true); assert.equal(disabled.report.passes.values,0);
  assert.match(disabled.code,/GetService\(L0_2\)/);
});
test('headerless mode emits only Lua while retaining report metadata', async () => {
  const r=await decompile('local x=1\nreturn x',{target:'lua51',header:false});
  assert.equal(r.ok,true); assert.doesNotMatch(r.code,/^-- reading aid|^-- assumptions|^-- unresolved/m);
  assert.match(r.code,/^local x = 1\nreturn x\n$/);
  assert.ok(r.report && r.report.passes && Number.isInteger(r.report.passes.parse));
  assert.equal((await decompile(r.code,{target:'lua51',header:false})).code,r.code);
  const standard=await decompile('return 1'); assert.match(standard.code,/^-- reading aid/);
});
test('restore an explicit field call and a callback label in a headerless PSU candidate', async () => {
  const source='local function cb(A0_2)\nlocal L0_2,L1_2\nL0_2=math.floor\nL0_2=L0_2(L1_2)\nobject.WalkSpeed=A0_2\nreturn L0_2\nend\nreturn cb';
  const r=await decompile(source,{target:'lua51',header:false});
  assert.equal(r.ok,true);
  assert.match(r.code,/function cb\(walkSpeed\)/);
  assert.match(r.code,/math\.floor\(unresolved_1\)/);
  assert.match(r.code,/object\.WalkSpeed = walkSpeed/);
  assert.doesNotMatch(r.code,/^--/m);
  assert.equal((await decompile(r.code,{target:'lua51',header:false})).code,r.code);
});
