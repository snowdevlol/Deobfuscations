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
