import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../src/parser.js';
import {analyzeBindings} from '../src/binding-analyzer.js';
const bindings=source=>analyzeBindings(parse(source,'lua52').ast);
test('tracks shadowing, initializers and closure upvalues as different bindings',()=>{
  const r=bindings('local x=1\ndo local x=x local function f() return x end print(f) end\nreturn x');
  const xs=r.symbols.filter(s=>s.name==='x');assert.equal(xs.length,2);
  assert.equal(xs[0].references.length,2);assert.equal(xs[1].references.length,1);assert.equal(xs[1].captured,true);assert.equal(xs[0].captured,false);
});
test('repeat scope includes condition; for iterator is evaluated outside loop scope',()=>{
  const r=bindings('local x=1 repeat local y=x x=x+1 until y>2 for x=1,x do print(x) end return x');
  assert.equal(r.symbols.find(s=>s.name==='y').references.length,1);
  const xs=r.symbols.filter(s=>s.name==='x'); assert.equal(xs.length,2);assert.equal(xs[0].references.length,5);assert.equal(xs[1].references.length,1);
});
test('local recursive function is captured and globals are not mistaken for properties',()=>{
  const r=bindings('local function f() return f(), game.Players end return f');
  assert.equal(r.symbols.find(s=>s.name==='f').captured,true);
  assert.equal(r.references.filter(x=>x.name==='game'&&x.symbol===null).length,1);
  assert.equal(r.references.some(x=>x.name==='Players'),false);
});
test('method implicit self does not resolve to an outer local',()=>{
  const r=bindings('local self=1 function obj:Method() return self end return self');
  const explicit=r.symbols.find(s=>s.name==='self'&&s.kind==='local');const implicit=r.symbols.find(s=>s.kind==='implicit-parameter');
  assert.equal(explicit.references.length,1);assert.equal(implicit.references.length,1);assert.equal(explicit.captured,false);
});
test('cleaner renames shadowed bindings separately and preserves captured references',async()=>{
  const {clean}=await import('../src/cleaner.js');
  const source='local v1=game.Players\nlocal function outer() return v1 end\ndo local v1=game:GetService("Teams") local function inner() return v1 end print(inner) end\nreturn outer';
  const r=clean(source);assert.equal(r.ok,true);assert.equal(r.report.renamedVariables.length,2);
  assert.match(r.code,/local players=game\.Players/);assert.match(r.code,/return players end/);
  assert.match(r.code,/local teams=game:GetService\("Teams"\)/);assert.match(r.code,/return teams end/);
});
