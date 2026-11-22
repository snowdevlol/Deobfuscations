import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';
test('tracks unresolved assignment dependencies and possible call and return impacts without guessing',()=>{
 const s='local unresolved_1\nlocal a=unresolved_1\nlocal b=a\nprint(b)\nreturn b';const r=clean(s);
 assert.equal(r.ok,true);assert.equal(r.code,s);assert.equal(r.report.confidence,'PARTIAL');
 assert.equal(r.report.unresolvedAnalysis.sources.length,1);assert.equal(r.report.unresolvedAnalysis.dependencies.length,2);
 assert.ok(r.report.unresolvedAnalysis.impacts.some(x=>x.kind==='call'));assert.ok(r.report.unresolvedAnalysis.impacts.some(x=>x.kind==='return'));
 assert.deepEqual(r.report.unresolvedAnalysis.sources[0].candidates,[]);
});
test('distinguishes same-named shadowed unresolved values',()=>{
 const r=clean('local unresolved_1\nlocal a=unresolved_1\ndo local unresolved_1 print(unresolved_1) end\nreturn a');
 assert.equal(r.ok,true);assert.equal(r.report.unresolvedAnalysis.sources.length,2);assert.notEqual(r.report.unresolvedAnalysis.sources[0].id,r.report.unresolvedAnalysis.sources[1].id);
});
test('builds conservative structured graph for branches, return and loops without modifying source',()=>{
 const s='local x=0\nif false then x=1 else x=2 end\nwhile true do if x then break end end\nreturn x';const r=clean(s);
 assert.equal(r.ok,true);assert.equal(r.code,s);
 const g=r.report.controlFlow.graphs[0];assert.ok(g.edges.some(e=>e.kind==='return'));assert.ok(g.edges.some(e=>e.kind==='break'));
 assert.ok(g.nodes.some(n=>n.kind==='AssignmentStatement'&&n.reachability==='unreachable-structurally'));
});
test('goto prevents reachability claims',()=>{
 const r=clean('goto target\n::target::\nreturn 1',{dialect:'lua52'});assert.equal(r.ok,true);
 assert.equal(r.report.controlFlow.graphs[0].hasGoto,true);assert.ok(r.report.controlFlow.graphs[0].nodes.every(n=>n.reachability==='unknown'));
});
test('PSU indicators, AST nodes and per-edit evidence are included in the report',()=>{
 const r=clean('local v1,v2,v3,v4,v5,v6,v7,v8,v9,v10\nlocal L0_1=game:GetService("Players")\nlocal function f() return L0_1 end\nreturn f');
 assert.equal(r.ok,true);assert.equal(r.report.psuPatterns.largeDeclarations,1);assert.ok(r.report.scopeAnalysis.capturedCount>0);assert.ok(r.report.ast.nodes.some(n=>n.type==='CallExpression'&&n.range));
 assert.equal(r.report.transformations[0].confidence,'UNVERIFIED');assert.ok(r.report.transformations[0].potentialRisks.length>0);
});
test('table analysis tracks literal values, lexical use and syntax repeats without removing entries',()=>{
 const s='local v1={"a","b","a","b"}\nprint(v1[1])\nreturn v1';const r=clean(s);assert.equal(r.ok,true);assert.equal(r.code,'local values={"a","b","a","b"}\nprint(values[1])\nreturn values');
 const t=r.report.original.tableDetails[0];assert.equal(t.period,2);assert.equal(t.stringValues,4);assert.equal(t.repeatedSyntaxGroups,2);assert.equal(t.binding.readCount,2);
});
test('records definitely unreachable structured branches but never removes them',()=>{
 const s='if false then dangerous() else keep() end';const r=clean(s);assert.equal(r.ok,true);assert.equal(r.code,s);
 assert.ok(r.report.deadCode.statements.some(x=>x.classification==='DEFINITELY_UNREACHABLE_STRUCTURAL'));
 assert.equal(r.report.deadCode.removed,0);
});
test('derives a local name from direct Players property without changing the access',()=>{
 const r=clean('local v1=game.Players\nreturn v1.LocalPlayer');assert.equal(r.ok,true);
 assert.match(r.code,/local players=game\.Players/);assert.doesNotMatch(r.code,/GetService/);
});
test('roundtrip structural guard allows Unicode offsets and preserves literal text',()=>{
 const r=clean('-- مرحبا\nlocal v1=game.Players\nreturn v1.LocalPlayer, "😀 v1"');assert.equal(r.ok,true);assert.match(r.code,/players\.LocalPlayer/);assert.match(r.code,/"😀 v1"/);
 const loc=r.report.renamedVariables[0].locations[0];assert.equal('-- مرحبا\nlocal v1=game.Players\nreturn v1.LocalPlayer, "😀 v1"'.slice(loc.start,loc.end),'v1');
});
test('bounded analysis handles thousands of explicitly named locals without losing edits',()=>{
 const source=Array.from({length:500},(_,i)=>`local v${i}=game.Players\n`).join('')+'return v0,v499';
 const r=clean(source);assert.equal(r.ok,true);assert.equal(r.report.renamedVariables.length,500);assert.match(r.code,/return players,players500/);
});
test('unresolved dependency impact includes branch conditions and function identities',()=>{
 const r=clean('local unresolved_1\nlocal a=unresolved_1\nlocal function f() if a then return 1 end end\nreturn f');
 assert.equal(r.ok,true);const impact=r.report.unresolvedAnalysis.impacts.find(x=>x.kind==='control-flow');
 assert.ok(impact);assert.equal(typeof impact.functionId,'number');assert.ok(impact.functionId>0);
 assert.equal(r.report.unresolvedAnalysis.sources[0].candidates.length,0);
});
test('constant inventory reports explicit literals without evaluating expressions',()=>{
 const r=clean('local x="abc"\nlocal y=42+unknown\nreturn x,y');assert.equal(r.ok,true);
 assert.equal(r.report.constantAnalysis.counts.strings,1);assert.equal(r.report.constantAnalysis.counts.numbers,1);
 assert.ok(r.report.constantAnalysis.literals.some(x=>x.raw==='"abc"'));assert.match(r.code,/42\+unknown/);
});
test('data flow records same-block explicit literal copies without rewriting source',()=>{
 const s='local v1=42\nlocal v2=v1\nreturn v2';const r=clean(s);assert.equal(r.ok,true);assert.equal(r.code,s);
 const observations=r.report.dataFlow.observations;assert.equal(observations.length,2);assert.ok(observations.every(x=>x.raw==='42'&&x.confidence==='CONDITIONAL'));
});
test('data flow does not cross calls, branches or captured locals',()=>{
 for(const s of ['local v1=42\nside()\nreturn v1','local v1=42\nif cond then print(v1) end\nreturn v1','local v1=42\nlocal function get() return v1 end\nreturn v1']) {
  const r=clean(s);assert.equal(r.ok,true);assert.equal(r.report.dataFlow.observations.length,0);
 }
});
