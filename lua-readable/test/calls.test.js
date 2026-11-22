import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {calls} from '../src/calls.js';
test('identical local receiver alias and method reference become method call', () => {
  const ir=parse('local receiver, fn\nreceiver=game\nfn=receiver.GetService\nfn(receiver,"Players")');
  assert.equal(calls(ir),1);
  const stmt=ir.ast.body.at(-1);
  assert.equal(stmt.expression.base.indexer,':');
  assert.equal(stmt.expression.arguments.length,1);
});
test('do not rewrite when receiver or function is read later', () => {
  const ir=parse('local receiver, fn\nreceiver=game\nfn=receiver.GetService\nfn(receiver,"Players")\nreturn fn');
  assert.equal(calls(ir),0);
});
test('reconstruct register-style SELF only when alias is no longer read', () => {
  const ir=parse('local L8_1, L9_1\nL8_1=game\nL9_1=L8_1\nL8_1=L8_1.GetService\nL8_1=L8_1(L9_1,"Players")');
  assert.equal(calls(ir),1);
  const result=ir.ast.body.at(-1).init[0];
  assert.equal(result.base.indexer,':'); assert.equal(result.base.base.name,'game');
});
test('preserve alias when used later', () => {
  const ir=parse('local L8_1,L9_1\nL8_1=game\nL9_1=L8_1\nL8_1=L8_1.GetService\nL8_1=L8_1(L9_1,"Players")\nreturn L9_1');
  assert.equal(calls(ir),0);
});
test('inline an adjacent local alias of a global callable only when unused elsewhere', () => {
  const ir=parse('local L0_1\nL0_1=print\nL0_1("hello")');
  assert.equal(calls(ir),1);
  assert.equal(ir.ast.body.at(-1).expression.base.name,'print');
  assert.equal(ir.ast.body.at(-1).expression.base.isLocal,false);
});
test('retain the callable alias if observed later or as an argument', () => {
  for (const source of ['local L0_1\nL0_1=print\nL0_1("hello")\nreturn L0_1',
    'local L0_1\nL0_1=print\nL0_1(L0_1)']) {
    const ir=parse(source); assert.equal(calls(ir),0);
  }
});
test('combine adjacent fresh-table fields with pure values', () => {
  const ir=parse('local L0_1 = {}\nL0_1.text="Option"\nL0_1[1]=42\nreturn L0_1');
  assert.equal(calls(ir),1);
  const fields=ir.ast.body[0].init[0].fields;
  assert.equal(fields.length,2); assert.equal(fields[0].type,'TableKeyString');
  assert.equal(fields[1].type,'TableKey');
});
test('do not combine table fields across calls or table self-reads', () => {
  for(const source of [
    'local L0_1={}\nuse(L0_1)\nL0_1.text="Option"',
    'local L0_1={}\nL0_1.text=L0_1\nreturn L0_1',
    'local L0_1={}\nL0_1.text=f()\nreturn L0_1',
  ]) {const ir=parse(source); assert.equal(calls(ir),0);}
});
test('SELF rewrite rejects captured register observed during method lookup', () => {
  const ir=parse('local L0_1,L1_1\nlocal function observe() return L0_1 end\nL0_1=game\nL1_1=L0_1\nL0_1=L0_1.GetService\nL0_1=L0_1(L1_1,"Players")\nreturn observe');
  assert.equal(calls(ir),0);
});
test('method rewrite rejects captured receiver that lookup could change', () => {
  const ir=parse('local recv, fn\nlocal function modify() recv=other end\nfn=recv.Method\nfn(recv)\nreturn modify');
  assert.equal(calls(ir),0);
});
test('rewrite an adjacent SELF assignment inside a callback without guessing its argument', () => {
  const ir=parse('local function cb(value)\nlocal recv, tmp, missing\nrecv=game.Players.LocalPlayer.Character\ntmp=recv\nrecv=recv.WaitForChild\nrecv=recv(tmp, missing)\nrecv.WalkSpeed=value\nend');
  assert.equal(calls(ir),1);
  const result=ir.ast.body[0].body[2].init[0];
  assert.equal(result.base.indexer,':');
  assert.equal(result.base.identifier.name,'WaitForChild');
  assert.equal(result.arguments[0].name,'missing');
});
test('SELF must not rewrite when lookup can observe the receiver through a closure', () => {
  const ir=parse('local function cb()\nlocal recv,tmp\nlocal function observe() return recv end\ntmp=recv\nrecv=recv.Method\nrecv=recv(tmp)\nreturn observe\nend');
  assert.equal(calls(ir),0);
});
test('SELF must retain a receiver alias read in another statement or shadowed', () => {
  for(const source of [
    'local function cb() local recv,tmp tmp=recv recv=recv.Method recv=recv(tmp) return tmp end',
    'local function cb() local recv,tmp do local recv tmp=recv recv=recv.Method recv=recv(tmp) end end',
    'local recv,tmp\nlocal function cb() tmp=recv recv=recv.Method recv=recv(tmp) end',
    'local function cb() local recv,tmp tmp=recv recv=recv.Method recv=recv(tmp,recv) end',
  ]) {const ir=parse(source); assert.equal(ir.ok,true); assert.equal(calls(ir),0);}
});
test('sibling functions with identical register names do not block safe SELF rewriting', () => {
  const ir=parse('local function a() local r,t t=r r=r.M r=r(t) return r end\nlocal function b() local r,t return r,t end');
  assert.equal(calls(ir),1);
});
test('inline a global callable into a reused result register without dropping arguments', () => {
  const ir=parse('local v12, v13, v14, v15\nv12=hookmetamethod\nv12=v12(v13,v14,v15)\nreturn v12');
  assert.equal(calls(ir),1);
  const assignment=ir.ast.body[1];
  assert.equal(assignment.variables[0].name,'v12');
  assert.equal(assignment.init[0].base.name,'hookmetamethod');
  assert.deepEqual(assignment.init[0].arguments.map(a=>a.name),['v13','v14','v15']);
});
test('reused result register inline handles a local callback scope', () => {
  const ir=parse('local function f() local L0_2,L1_2 L0_2=tonumber L0_2=L0_2(L1_2) return L0_2 end');
  assert.equal(calls(ir),1);
  assert.equal(ir.ast.body[0].body[1].init[0].base.name,'tonumber');
});
test('do not inline a callable when its result register is read by arguments or captured', () => {
  for(const source of [
    'local v12 v12=hookmetamethod v12=v12(v12)',
    'local v12 local function observe() return v12 end v12=hookmetamethod v12=v12(observe)',
    'local v12 do local v12 v12=hookmetamethod v12=v12() end',
    'local v12 local function f() v12=hookmetamethod v12=v12() end',
    'local v12 v12=hookmetamethod side_effect() v12=v12()',
  ]) {const ir=parse(source); assert.equal(ir.ok,true); assert.equal(calls(ir),0);}
});
test('a later shadow declaration never proves that a result register is function-local', () => {
  const ir=parse('local v12\nlocal function observe() return v12 end\nfunction cb() v12=hookmetamethod v12=v12() do local v12 end end');
  assert.equal(ir.ok,true); assert.equal(calls(ir),0);
});
test('SELF never treats captured upvalues as local based on later nested declarations', () => {
  const ir=parse('local recv,tmp\nlocal function observe() return recv end\nfunction cb() tmp=recv recv=recv.Method recv=recv(tmp) do local recv,tmp end end');
  assert.equal(ir.ok,true); assert.equal(calls(ir),0);
});
test('restore field and index calls assigned back to the same register', () => {
  for (const source of [
    'local r, x r=math.floor r=r(x) return r',
    'local r, obj, key, x r=obj[key] r=r(x) return r',
  ]) {
    const ir=parse(source); assert.equal(calls(ir),1);
    assert.equal(ir.ast.body[1].init[0].type,'CallExpression');
    assert.ok(['MemberExpression','IndexExpression'].includes(ir.ast.body[1].init[0].base.type));
  }
});
test('keep field call alias if the intermediate value may be observed', () => {
  for (const source of [
    'local r, obj r=obj.f r=r(r)',
    'local r, obj r=obj[r] r=r()',
    'local r, obj local function observe() return r end r=obj.f r=r(observe)',
    'local r, obj do local r r=obj.f r=r() end',
    'local r, obj r=obj.f side() r=r()',
    'local r, obj function f() r=obj.f r=r() end',
  ]) { const ir=parse(source); assert.equal(ir.ok,true); assert.equal(calls(ir),0); }
});
