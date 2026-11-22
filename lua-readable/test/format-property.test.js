import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parse.js';
import {format} from '../src/format.js';

// Compare parsed tree structure without positions/comments. No Lua is run.
function shape(node) {
  if(Array.isArray(node)) return node.map(shape);
  if(!node || typeof node!=='object') return node;
  if(node.type==='TableCallExpression') return {type:'CallExpression',base:shape(node.base),arguments:[shape(node.arguments)]};
  if(node.type==='StringCallExpression') return {type:'CallExpression',base:shape(node.base),arguments:[shape(node.argument)]};
  return Object.fromEntries(Object.entries(node)
    .filter(([key])=>!['loc','range','comments','globals','isLocal'].includes(key))
    .map(([key,value])=>[key,shape(value)]));
}

test('deterministic operator and prefix corpus preserves AST and is idempotent', () => {
  const atoms=['x','1','"text"','nil','true','f()','(function() return 1 end)()','({key=1}).key'];
  const exprs=[...atoms];
  for(const atom of atoms) {
    for(const op of ['-','not ','#']) exprs.push(`${op}(${atom})`);
  }
  for(const unary of ['-','not ','#']) for(const inner of ['-','not ','#']) exprs.push(`${unary}(${inner}x)`);
  for(const left of ['x','(x + y)','(x ^ y)','(x and y)','(-x)'])
    for(const right of ['y','(y - z)','(y ^ z)','(y or z)','(-y)'])
      for(const op of ['+','-','*','/','%','^','..','and','or','<','==']) exprs.push(`${left} ${op} ${right}`);
  for(const expr of exprs) {
    const original=parse(`return ${expr}`);
    assert.equal(original.ok,true,'corpus input failed to parse');
    const rendered=format(original.ast);
    const reparsed=parse(rendered);
    assert.equal(reparsed.ok,true,`formatted expression failed to parse: ${expr}`);
    assert.deepEqual(shape(reparsed.ast),shape(original.ast),`AST mismatch: ${expr}`);
    assert.equal(format(reparsed.ast),rendered,`non-idempotent expression: ${expr}`);
  }
});

test('statement boundary corpus preserves both statements', () => {
  for(const first of ['f()','local x = f()','x = f()','x = {f()}','x = g and h'])
    for(const second of ['(function() end)()','({fn=f}).fn()']) {
      const original=parse(`${first}; ${second}`);
      assert.equal(original.ok,true);
      const rendered=format(original.ast), reparsed=parse(rendered);
      assert.equal(reparsed.ok,true);
      assert.deepEqual(shape(reparsed.ast),shape(original.ast));
      assert.equal(format(reparsed.ast),rendered);
    }
});
