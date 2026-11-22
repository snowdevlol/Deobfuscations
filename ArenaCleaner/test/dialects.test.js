import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';
test('Lua 5.1: scoped AST roundtrips explicit names and preserves multi-return',()=>{
 const r=clean('local v1=game.Players\nlocal function f(...) return v1,... end\nreturn f',{dialect:'lua51'});
 assert.equal(r.ok,true);assert.match(r.code,/return players,\.\.\./);assert.ok(r.report.ast.total>0);
});
test('Lua 5.2: labels and gotos remain unchanged and CFG marks reachability unknown',()=>{
 const source='::start::\ngoto finish\n::finish::\nreturn 1';const r=clean(source,{dialect:'lua52'});
 assert.equal(r.ok,true);assert.equal(r.code,source);assert.equal(r.report.controlFlow.graphs[0].hasGoto,true);
});
test('Lua 5.3: bitwise and integer division operators remain structurally intact',()=>{
 const source='local x=7 // 2\nreturn x & 3';const r=clean(source,{dialect:'lua53'});
 assert.equal(r.ok,true);assert.equal(r.code,source);assert.ok(r.report.ast.nodes.some(n=>n.type==='BinaryExpression'));
 assert.equal(clean(source,{dialect:'lua51'}).ok,false);
});
test('resource limit rejects too many AST nodes without emitting an output',()=>{
 const source='local x={'+Array(55000).fill('1').join(',')+'}\nreturn x';const r=clean(source,{dialect:'lua51'});
 assert.equal(r.ok,false);assert.equal(r.code,'NODE_LIMIT');
});
test('invalid input types and dialects fail without throwing or exposing input',()=>{
 for(const [s,opts] of [[null,{}],[{},{}],['return 1',{dialect:'bogus'}],['return 1',null]]) {
  const r=clean(s,opts);assert.equal(r.ok,false);assert.ok(['INVALID_INPUT','UNSUPPORTED_DIALECT','INVALID_OPTIONS'].includes(r.code));assert.equal(r.code.includes('return'),false);
 }
});
test('strict mode refuses unverified transformations and retains unchanged inputs',()=>{
 assert.equal(clean('local v1=game.Players\nreturn v1',{strict:true}).code,'UNVERIFIED_TRANSFORMATION');
 assert.equal(clean('local x: number=1;x+=2',{dialect:'luau',strict:true}).code,'UNVERIFIED_TRANSFORMATION');
 assert.equal(clean('return 1',{strict:true}).ok,true);
 assert.equal(clean('return 1',{strict:'true'}).code,'INVALID_OPTIONS');
});
