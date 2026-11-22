import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';
test('parse and separate Luau compound statements using real CST verification',()=>{
 const s='local x: number = 1;x += 2;return x';const r=clean(s,{dialect:'luau'});
 assert.equal(r.ok,true);assert.equal(r.report.parser,'tree-sitter-luau');assert.equal(r.code,'local x: number = 1;\nx += 2;\nreturn x');assert.equal(r.report.confidence,'UNVERIFIED');
 assert.equal(r.report.transformations[0].count,2);assert.equal(r.report.scopeAnalysis.available,false);
});
test('do not change semicolons in comments or Unicode strings',()=>{
 const s='local a: string = "😀;"; -- ; comment\nreturn a';const r=clean(s,{dialect:'luau'});
 assert.equal(r.ok,true);assert.match(r.code,/"😀;";/);assert.match(r.code,/-- ; comment/);assert.equal(r.report.transformations[0].count,1);
});
test('reject errors and unsupported goto syntax instead of emitting a candidate',()=>{
 assert.equal(clean('if )',{dialect:'luau'}).ok,false);assert.equal(clean('::x:: goto x',{dialect:'luau'}).ok,false);
});
test('detect explicit unresolved identifiers without inventing scope results',()=>{
 const r=clean('local unresolved_1: number = 1;return unresolved_1',{dialect:'luau'});
 assert.equal(r.ok,true);assert.equal(r.report.confidence,'PARTIAL');assert.equal(r.report.original.unresolvedCount,2);assert.equal(r.report.unresolvedAnalysis.available,false);
});
test('Luau unresolved marker counts exclude property and table key names',()=>{
 const r=clean('local x: number=1;local t={unresolved_1=x};return t.unresolved_1,t:UNKNOWN_CALL()',{dialect:'luau'});
 assert.equal(r.ok,true);assert.equal(r.report.original.unresolvedCount,0);
});
test('Luau literal inventory shows explicit tokens without decoding values',()=>{
 const r=clean('local x: string="abc";return x,42',{dialect:'luau'});assert.equal(r.ok,true);
 assert.equal(r.report.constantAnalysis.counts.strings,1);assert.equal(r.report.constantAnalysis.counts.numbers,1);
});
test('line breaking is idempotent and avoids duplicate edits at shared statement boundaries',()=>{
 const source='local x: number=1;function f() return x;end local y: number=2;return y';
 const first=clean(source,{dialect:'luau'});assert.equal(first.ok,true);assert.doesNotMatch(first.code,/;\n\n/);
 const second=clean(first.code,{dialect:'luau'});assert.equal(second.ok,true);assert.equal(second.code,first.code);
});
