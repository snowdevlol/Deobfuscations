import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {format} from '../src/format.js';
import {propagateValues} from '../src/values.js';

test('propagate known literal registers inside a callback without deleting writes', () => {
  const ir=parse('function cb() local L0_2,L1_2 L0_2="Players" L1_2=game L1_2=game:GetService(L0_2) return L1_2 end');
  assert.equal(propagateValues(ir),1);
  const text=format(ir.ast);
  assert.match(text,/L0_2 = "Players"/);
  assert.match(text,/game:GetService\("Players"\)/);
});
test('propagate only values present in the input across straight-line local statements', () => {
  const ir=parse('function cb() local v12,v13 v13=42 side() v12=math.random(v13, 99) return v12 end');
  assert.equal(propagateValues(ir),1);
  assert.match(format(ir.ast),/math\.random\(42, 99\)/);
});
test('do not propagate across branches, labels, possible capture, or shadowed bindings', () => {
  for(const source of [
    'function cb(flag) local L0_2 L0_2=1 if flag then L0_2=2 end print(L0_2) end',
    'function cb() local L0_2 L0_2=1 ::here:: print(L0_2) end',
    'function cb() local L0_2 L0_2=1 local function f() L0_2=2 end print(L0_2) end',
    'function cb() local L0_2 L0_2=1 do local L0_2=2 print(L0_2) end print(L0_2) end',
    'local L0_2 function cb() L0_2=1 print(L0_2) end',
  ]) {const ir=parse(source);assert.equal(ir.ok,true); assert.equal(propagateValues(ir),0);}
});
test('invalidate registers on writes and do not substitute function or indexing bases', () => {
  const ir=parse('function cb() local L0_2 L0_2="first" L0_2=other print(L0_2) L0_2="later" L0_2() end');
  assert.equal(propagateValues(ir),0);
  assert.match(format(ir.ast),/print\(L0_2\)/);
  assert.match(format(ir.ast),/L0_2\(\)/);
});
test('do not propagate across prior-iteration values inside loops', () => {
  const ir=parse('function cb() local L0_2 L0_2="first" while cond do print(L0_2) L0_2="next" end end');
  assert.equal(propagateValues(ir),0);
  assert.match(format(ir.ast),/print\(L0_2\)/);
});
test('a later nested declaration cannot make an upvalue look function-local', () => {
  const source='local L0_2\nlocal function mutate() L0_2=2 end\nfunction cb() L0_2=1 mutate() print(L0_2) do local L0_2 end end';
  const ir=parse(source);
  assert.equal(propagateValues(ir),0);
  assert.match(format(ir.ast),/print\(L0_2\)/);
});
test('separate sibling callback bindings can each expose their own literal value', () => {
  const ir=parse('function a() local L0_2 L0_2="Players" print(L0_2) end\nfunction b() local L0_2 L0_2="Workspace" print(L0_2) end');
  assert.equal(propagateValues(ir),2);
  const text=format(ir.ast);
  assert.match(text,/print\("Players"\)/); assert.match(text,/print\("Workspace"\)/);
});
test('multiple literal assignments preserve order and later overwrites', () => {
  const ir=parse('function cb() local v12,v13 v12,v13="a",2 print(v12,v13) v12=other print(v12,v13) end');
  assert.equal(propagateValues(ir),3);
  const text=format(ir.ast);
  assert.match(text,/v12, v13 = "a", 2/);
  assert.match(text,/print\("a", 2\)/); assert.match(text,/print\(v12, 2\)/);
});
test('only establish facts inside a branch after a dominating local declaration', () => {
  const ir=parse('function cb(flag) local L0_2 if flag then L0_2="Players" print(L0_2) end print(L0_2) end');
  assert.equal(propagateValues(ir),1);
  const text=format(ir.ast);
  assert.match(text,/print\("Players"\)/); assert.match(text,/print\(L0_2\)/);
});
