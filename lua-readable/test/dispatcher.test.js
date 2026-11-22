import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {format} from '../src/format.js';
import {dispatcher} from '../src/dispatcher.js';
import {decompile} from '../src/index.js';

// These tests inspect Lua strings/ASTs only; they do not run Lua.
test('forward and backward goto edges become explicit dispatcher states', () => {
  const source='local r0\n::pc_a::\nr0 = r0 + 1\nif r0 < 4 then goto pc_a end\ngoto pc_b\n::pc_b::\nreturn r0';
  const ir=parse(source); assert.equal(dispatcher(ir),1);
  const output=format(ir.ast);
  assert.doesNotMatch(output,/\bgoto\b|::/);
  assert.match(output,/local __lr_pc = 0/);
  assert.match(output,/while true do/);
  assert.match(output,/if r0 < 4 then/);
  assert.match(output,/return r0/);
  assert.equal(parse(output).ok,true);
});
test('dispatcher also handles functions, preserving parameters and upvalues', () => {
  const ir=parse('local x = 1\nlocal function f(a)\nlocal r0\n::head::\nr0 = a + x\nif r0 then goto head end\nreturn r0\nend\nreturn f');
  assert.equal(dispatcher(ir),1);
  const output=format(ir.ast);
  assert.match(output,/local function f\(a\)/);
  assert.match(output,/r0 = a \+ x/);
  assert.doesNotMatch(output,/\bgoto\b|::/);
});
test('dispatcher avoids existing identifier names', () => {
  const ir=parse('local __lr_pc = 4\n::pc_a::\nif __lr_pc then goto pc_a end');
  assert.equal(dispatcher(ir),1);
  assert.match(format(ir.ast),/local __lr_pc_1 = 0/);
});
test('reject uncertain nested jumps and local lifetimes without changing the region', () => {
  for(const source of [
    '::pc_a::\nif flag then if other then goto pc_a end end',
    '::pc_a::\nlocal x = 1\nif x then goto pc_a end',
  ]) {
    const ir=parse(source), before=format(ir.ast);
    assert.equal(dispatcher(ir),0);
    assert.equal(format(ir.ast),before);
  }
});
test('Lua 5.1 fallback uses a dispatcher and is stable on a second pass', async () => {
  const source='local r0 = 0\n::pc_a::\nr0 = r0 + 1\nif r0 < 4 then goto pc_a end\nreturn r0';
  const r=await decompile(source,{target:'lua51',structure:false,names:'off'});
  assert.equal(r.ok,true); assert.equal(r.report.passes.dispatcher,1);
  assert.equal(r.report.unstructured,0); assert.doesNotMatch(r.code,/\bgoto\b|::/);
  const again=await decompile(r.code,{target:'lua51',structure:false,names:'off'});
  assert.equal(again.ok,true); assert.equal(again.code,r.code);
});
test('unsupported nested jumps stay rejected for Lua 5.1', async () => {
  const r=await decompile('::pc_a::\nif flag then if other then goto pc_a end end',{target:'lua51'});
  assert.equal(r.ok,false); assert.equal(r.code,'UNSUPPORTED_TARGET');
});
test('do not move local function declarations out of their lifetime', () => {
  const ir=parse('::a::\nlocal function f() return 1 end\nif flag then goto a end\nreturn f');
  const before=format(ir.ast);
  assert.equal(dispatcher(ir),0);
  assert.equal(format(ir.ast),before);
});
test('dispatcher handles multi-statement and elseif branches with known targets', () => {
  const source='local r0=0\n::a::\nif flag then r0=1 goto b elseif other then r0=2 goto a else r0=3 end\nr0=r0+1\n::b::\nreturn r0';
  const ir=parse(source); assert.equal(ir.ok,true);
  assert.equal(dispatcher(ir),1);
  const text=format(ir.ast);
  assert.doesNotMatch(text,/\bgoto\b|::/);
  assert.match(text,/elseif other then/);
  assert.match(text,/r0 = 1/); assert.match(text,/r0 = 2/); assert.match(text,/r0 = 3/);
  assert.match(text,/r0 = r0 \+ 1/); assert.equal(parse(text).ok,true);
});
test('dispatcher rejects nested control transfers whose continuation is not resolved', () => {
  const source='::a::\nif flag then if other then goto a end end';
  const ir=parse(source); const before=format(ir.ast);
  assert.equal(dispatcher(ir),0); assert.equal(format(ir.ast),before);
});
test('unconditional goto skips unreachable statements before the next label', () => {
  const source='local x=0\n::a::\ngoto b\nx=x+1\n::b::\nreturn x';
  const ir=parse(source); assert.equal(ir.ok,true);
  assert.equal(dispatcher(ir),1);
  const text=format(ir.ast);
  assert.doesNotMatch(text,/\bgoto\b|::/);
  assert.match(text,/x = x \+ 1/);
  assert.equal(parse(text).ok,true);
});
test('dispatcher maps branch targets and fallthrough to distinct state numbers', () => {
  const ir=parse('local r0=0\n::a::\nif flag then r0=1 goto b elseif other then r0=2 goto a else r0=3 end\nr0=r0+1\n::b::\nreturn r0');
  assert.equal(dispatcher(ir),1);
  const [initial,branch,exit,continuation]=ir.ast.body.at(-1).body[0].clauses;
  assert.equal(initial.body[0].init[0].value,1);
  assert.deepEqual(branch.body[0].clauses.map(c=>c.body.at(-1).init[0].value),[2,1,3]);
  assert.equal(exit.body[0].type,'ReturnStatement');
  assert.equal(continuation.body.at(-1).init[0].value,2);
});
test('dispatcher rejects scopes where added state may exceed Lua local limit', () => {
  const locals=Array.from({length:198},(_,i)=>`v${i}`).join(',');
  const source=`local ${locals}\ndo local a,b=1,2 end\n::a::\ngoto a`;
  const ir=parse(source); assert.equal(ir.ok,true);
  const before=format(ir.ast);
  assert.equal(dispatcher(ir),0);
  assert.equal(format(ir.ast),before);
});
test('locals in nested function bodies do not count against the enclosing scope', () => {
  const locals=Array.from({length:200},(_,i)=>`v${i}`).join(',');
  const source=`function inner() local ${locals} end\n::a::\ngoto a`;
  const ir=parse(source); assert.equal(ir.ok,true);
  assert.equal(dispatcher(ir),1);
});
