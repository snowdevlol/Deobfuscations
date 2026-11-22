import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decompile} from '../src/index.js';
import {parse} from '../src/parse.js';
import {structure} from '../src/structure.js';
import {format} from '../src/format.js';

// Static assertions only: Lua inputs and outputs are never executed.
test('a uniquely targeted forward skip becomes a structured if', () => {
  const ir=parse('if stop then goto done end\nprint(1)\n::done::\nreturn 2');
  assert.equal(structure(ir),1);
  assert.equal(format(ir.ast),'if not stop then\n    print(1)\nend\nreturn 2\n');
});
test('a uniquely targeted conditional backward edge becomes a while', () => {
  const ir=parse('::head::\nif stop then goto done end\nstep()\ngoto head\n::done::\nreturn 2');
  assert.equal(structure(ir),1);
  assert.equal(format(ir.ast),'while not stop do\n    step()\nend\nreturn 2\n');
});
test('retain goto if the region declares locals or has another entry', () => {
  for (const source of [
    'if stop then goto done end\ndo local x = 1 print(x) end\n::done::\nreturn 2',
    'if again then goto done end\nif stop then goto done end\nstep()\n::done::\nreturn 2',
    '::head::\nif stop then goto done end\ndo local x = 1 print(x) end\ngoto head\n::done::\nreturn 2',
  ]) {
    const ir=parse(source); assert.equal(ir.ok,true); assert.equal(structure(ir),0);
    assert.match(format(ir.ast),/goto /);
  }
});
test('proven goto regions can be emitted for Lua 5.1 and are idempotent', async () => {
  const result=await decompile('::head::\nif stop then goto done end\nstep()\ngoto head\n::done::\nreturn 2',{target:'lua51',names:'off'});
  assert.equal(result.ok,true); assert.equal(result.report.passes.structure,1);
  assert.doesNotMatch(result.code,/goto|::/);
  assert.match(result.code,/while not stop do/);
  assert.equal((await decompile(result.code,{target:'lua51',names:'off'})).code,result.code);
});
test('unproven goto stays in lua52 and uses a dispatcher for lua51', async () => {
  const source='if a then goto done end\nif b then goto done end\n::done::\nreturn 1';
  const preserved=await decompile(source,{target:'lua52',names:'off'});
  assert.equal(preserved.ok,true); assert.equal(preserved.report.unstructured,3);
  assert.match(preserved.code,/goto done/);
  const rejected=await decompile(source,{target:'lua51'});
  assert.equal(rejected.ok,true); assert.equal(rejected.report.passes.dispatcher,1);
  assert.doesNotMatch(rejected.code,/\bgoto\b|::/);
});
test('structure can be disabled', async () => {
  const result=await decompile('if stop then goto done end\nstep()\n::done::',{target:'lua51',structure:false,dispatcher:false});
  assert.equal(result.ok,false); assert.equal(result.code,'UNSUPPORTED_TARGET');
});
test('a closed goto diamond becomes if/else without reversing the branches', () => {
  const source='if flag then goto yes end\nno_call()\ngoto done\n::yes::\nyes_call()\n::done::\nreturn 1';
  const ir=parse(source); assert.equal(structure(ir),1);
  assert.equal(format(ir.ast),'if flag then\n    yes_call()\nelse\n    no_call()\nend\nreturn 1\n');
});
test('a diamond with an additional incoming jump stays unstructured', () => {
  const source='if other then goto yes end\nif flag then goto yes end\nno_call()\ngoto done\n::yes::\nyes_call()\n::done::\nreturn 1';
  const ir=parse(source); assert.equal(structure(ir),0); assert.match(format(ir.ast),/goto yes/);
});
test('constant number and string while conditions are true in Lua', () => {
  const ir=parse('while "GetService" do break end\nwhile 0 do break end\nwhile false do break end');
  assert.equal(structure(ir),2);
  assert.equal(format(ir.ast),'while true do\n    break\nend\nwhile true do\n    break\nend\nwhile false do\n    break\nend\n');
});
