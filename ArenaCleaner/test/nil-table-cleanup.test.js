import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';

test('compacts the 201-entry table when every entry is nil in the supplied initial chunk',()=>{
 const source='local v1,v2,v3,v4,values\nfunction v1() return end\nvalues={'+Array.from({length:201},(_,i)=>`[${i+1}]=v${2+i%3}`).join(',')+'}\nv4={}\nprint(#values,values[1])';
 const r=clean(source);assert.equal(r.ok,true);assert.doesNotMatch(r.code,/values/);assert.doesNotMatch(r.code,/v4=\{\}/);assert.match(r.code,/print\(0,nil\)/);
 const t=r.report.transformations.find(x=>x.kind==='compact-initial-nil-table');assert.equal(t.count,201);assert.deepEqual(new Set(t.dependencies),new Set(['v2','v3','v4']));assert.match(t.potentialRisks[0],/incomplete/i);assert.ok(r.report.removedStatements.filter(x=>x.kind==='empty-table-initialization').length===2);
});
test('does not compact tables with unknowns, comments, nonliteral keys, globals or effects',()=>{
 const examples=[
  'local v1,values\nvalues={[1]=unresolved_1}',
  'local v1,values\nvalues={-- keep comment\n[1]=v1}',
  'local v1,values\nvalues={[other]=v1}',
  'local v1,values\nvalues={[1]=globalValue}',
  'local v1,values\nvalues={[1]=call()}',
  'local v1,values\nprint(v1)\nvalues={[1]=v1}',
  'local v1,values\nv1=42\nvalues={[1]=v1}',
  'local v1,values\nfunction v1() return end\nvalues={[1]=v1}',
  'local v1,values\nvalues={[0]=v1}',
  'local v1,values\nvalues={v1}',
 ];
 for(const source of examples){const r=clean(source);assert.equal(r.ok,true);assert.ok(!r.report.transformations.some(x=>x.kind==='compact-initial-nil-table'),source);}
});
test('strict mode refuses compaction and table with values is preserved',()=>{
 assert.equal(clean('local v1,values\nvalues={[1]=v1}',{strict:true}).code,'UNVERIFIED_TRANSFORMATION');
 const r=clean('local v1=3\nlocal values\nvalues={[1]=v1}');assert.ok(!r.report.transformations.some(x=>x.kind==='compact-initial-nil-table'));
});
