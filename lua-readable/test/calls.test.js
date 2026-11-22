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
