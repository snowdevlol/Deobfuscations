import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';

test('removes a fresh private table and only its pure length and local-index reads',()=>{
 const source=`local v1,v2,values,v12,v13,v14
values={}
for v1=1,2 do
  v12=math
  v12=v12.random
  v14=#values
  v12=v12(v13,v14)
  v12=values[v12]
end
return v12`;
 const r=clean(source);assert.equal(r.ok,true);assert.doesNotMatch(r.code,/\bvalues\b/);
 assert.match(r.code,/v14=0/);assert.match(r.code,/v12=nil/);assert.match(r.code,/v12=v12\(v13,v14\)/);
 assert.ok(r.report.transformations.some(t=>t.kind==='eliminate-empty-table'&&t.count===3));
 assert.ok(r.report.removedVariables.includes('values'));assert.equal(r.report.confidence,'UNVERIFIED');
});
test('does not remove tables that escape, mutate, are captured, precede init, or use unknown/effectful indices',()=>{
 const examples=[
  'local values\nvalues={}\nvalues[1]=5\nreturn #values',
  'local values\nvalues={}\nprint(values)\nreturn #values',
  'local values\nvalues={}\nlocal function f() return #values end\nreturn f',
  'local values\nprint(#values)\nvalues={}\nreturn #values',
  'local values\nvalues={}\nreturn values[call()]',
  'local values\nvalues={}\nreturn values[unresolved_1]',
  'local values\nvalues={}\nreturn values[globalIndex]',
  'local values\nvalues={}\nreturn values[-- comment\n1]',
  'local values\nvalues={}\nvalues[1].field=1',
  'local values\nvalues={}\nlocal a=values\nreturn #values',
  'local values\nvalues={}\nvalues={}\nreturn #values',
 ];
 for(const source of examples){const r=clean(source);assert.equal(r.ok,true,source);assert.ok(!r.report.transformations.some(t=>t.kind==='eliminate-empty-table'),source);}
});
test('table reads in loop and normal references to other variables do not delete operations',()=>{
 const s='local values,x,unresolved_1\nvalues={}\nfor i=1,4 do print(#values,values[x],unresolved_1) end';
 const r=clean(s);assert.equal(r.ok,true);assert.doesNotMatch(r.code,/\bvalues\b/);assert.match(r.code,/print\(0,nil,unresolved_1\)/);
});
test('strict rejects empty table elimination and labels and gotos are conservatively retained',()=>{
 assert.equal(clean('local values\nvalues={}\nreturn #values',{strict:true}).code,'UNVERIFIED_TRANSFORMATION');
 const s='local values\nvalues={}\n::label::\nreturn #values';const r=clean(s,{dialect:'lua52'});assert.equal(r.ok,true);assert.doesNotMatch(JSON.stringify(r.report.transformations),/eliminate-empty-table/);
});
test('removes the unused reconstructed values table without deleting the other table, loop, calls or long argument list',()=>{
 const suffix=Array.from({length:37},(_,i)=>`v${i+16}`);
 const names=['v1','v2','values','v4','v5','windowRegister','v7','humanoid','v8','v9','v10','v11','v12','v13','v14','callbackRegister',...suffix];
 const args=['v7','humanoid','v8','v9','v10','v11','v12','v13','v14','callbackRegister',...suffix];
 const source=`local ${names.join(', ')}
values={}
v4={}
windowRegister=v2
for L7_1=v5,windowRegister,v7 do
 v8=table
 v8=v8.insert
 v9=v4
 v11=tostring
 v12=math.random
 v14=#values
 v12=v12(v13,v14)
 v12=values[v12]
 v11=v11(v12)
 v10=v10..(v11..v12)
 v8(v9,v10)
end
v5=table
v5=v5.concat
windowRegister=v4
v5(windowRegister,v7)
v5=loadstring
windowRegister=game
v7=windowRegister
windowRegister=windowRegister.HttpGet
v8=true
windowRegister(${args.join(', ')})`;
 const r=clean(source);assert.equal(r.ok,true);assert.doesNotMatch(r.code,/\bvalues\b/);
 assert.match(r.code,/v4=\{\}/);assert.match(r.code,/for L7_1=/);assert.match(r.code,/v8\(v9,v10\)/);
 assert.match(r.code,/v5\(windowRegister,v7\)/);assert.match(r.code,/loadstring/);
 for(const arg of args)assert.ok(r.code.includes(arg),arg);
 assert.match(r.code,/v14=0/);assert.match(r.code,/v12=nil/);
});
test('cleans a generated table binding in the same request as initial nil compaction',()=>{
 const r=clean('local v1,v2,v3\nv3={[1]=v1,[2]=v2}\nreturn #v3');assert.equal(r.ok,true);
 assert.doesNotMatch(r.code,/v3|values|\{\}/);assert.match(r.code,/return 0/);
 assert.ok(r.report.transformations.some(t=>t.kind==='compact-initial-nil-table'));
 assert.ok(r.report.transformations.some(t=>t.kind==='eliminate-empty-table'));
 assert.equal(r.report.renamedVariables.length,0);
});
test('removes a standalone local declaration only for the eliminated table',()=>{
 for(const source of ['local values\nvalues={}\nreturn #values','local values; values={}; return #values']) {
  const r=clean(source);assert.equal(r.ok,true);assert.doesNotMatch(r.code,/values/);assert.match(r.code,/return 0/);
  assert.equal(r.report.removedStatements.filter(s=>s.kind==='unused-local-declaration').length,1);
 }
});

test('removes multiple independent empty tables including simple local declarations',()=>{
 const source='local first={}\nlocal a,second\nsecond={}\nlocal third={}\nreturn #first,second[a],#third';
 const r=clean(source);assert.equal(r.ok,true);assert.doesNotMatch(r.code,/first|second|third/);
 assert.match(r.code,/return 0,nil,0/);
 assert.equal(r.report.transformations.filter(x=>x.kind==='eliminate-empty-table').length,3);
});
test('nested scope, multi-declarations, captures, globals and writes prevent deletion',()=>{
 const cases=[
  'local a,b={},1\nreturn #a,b',
  'local a={}\nlocal function f() return #a end\nreturn f',
  'local a={}\nlocal b=a\nreturn #a,b',
  'do local a={} print(#a) end',
  'local a={}\na[1]=7\nreturn #a',
  'local a={}\nreturn a[x()]',
  'local a={}\nreturn a[globalIndex]',
  'local a={}\nreturn a[-- keep\n1]',
 ];
 for(const source of cases){const r=clean(source);assert.equal(r.ok,true,source);assert.ok(!r.report.transformations.some(t=>t.kind==='eliminate-empty-table'),source);}
});
test('multiple removals respect shadowed locals and preserve live nonempty tables',()=>{
 const source='local a={}\nprint(#a)\nlocal a={3}\nprint(a[1])\nlocal b={}\nreturn #b,a[1]';
 const r=clean(source);assert.equal(r.ok,true);assert.match(r.code,/local a=\{3\}/);assert.match(r.code,/print\(a\[1\]\)/);
 assert.match(r.code,/return 0,a\[1\]/);assert.equal(r.report.transformations.filter(x=>x.kind==='eliminate-empty-table').length,2);
});

test('bounds repeated elimination and preserves excess tables',()=>{
 const source=Array.from({length:18},(_,i)=>`local a${i}={}`).join('\n')+'\nreturn 10';
 const r=clean(source);assert.equal(r.ok,true);assert.equal(r.report.transformations.filter(x=>x.kind==='eliminate-empty-table').length,16);
 assert.match(r.code,/local a16=\{\}/);assert.match(r.code,/local a17=\{\}/);
});
