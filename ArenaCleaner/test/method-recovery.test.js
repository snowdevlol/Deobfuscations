import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';

test('recovers adjacent SELF call using only explicit receiver and original arguments',()=>{
 const s='local v12,v13\nv12=game\nv13=v12\nv12=v12.GetService\nv12=v12(v13,"Players")\nreturn v12';
 const r=clean(s);assert.equal(r.ok,true);assert.match(r.code,/players=game:GetService\("Players"\)/);assert.match(r.code,/return players/);assert.doesNotMatch(r.code,/\bv13\b/);
 assert.ok(r.report.renamedVariables.some(x=>x.from==='v12'&&x.to==='players'&&x.phase==='after-folds'));
 assert.equal(r.report.transformations.filter(x=>x.kind==='recover-method-call').length,1);assert.equal(r.report.removedStatements.length,3);
});
test('preserves parentheses and multireturn-sensitive arguments exactly',()=>{
 const s='local v12,v13\nv12=game\nv13=v12\nv12=v12.Do\nv12=v12(v13, (f()), g())\nreturn v12';
 const r=clean(s);assert.equal(r.ok,true);assert.match(r.code,/game:Do\( \(f\(\)\), g\(\)\)/);
});
test('does not reconstruct when receiver alias or register is observed, captured or needed in another argument',()=>{
 const samples=[
 'local v12,v13\nv12=game\nv13=v12\nv12=v12.Do\nv12=v12(v13)\nreturn v12,v13',
 'local v12,v13\nlocal function cb() return v12 end\nv12=game\nv13=v12\nv12=v12.Do\nv12=v12(v13)\nreturn cb',
 'local v12,v13\nv12=game\nv13=v12\nv12=v12.Do\nv12=v12(v13,v12)\nreturn v12',
 'local v12,v13\nv12=game\nv13=v12\nv12=v12.Do\nv12=v12(v13,v13)\nreturn v12',
 'local v12,v13\nv12=game -- keep\nv13=v12\nv12=v12.Do\nv12=v12(v13)\nreturn v12',
 ];
 for(const s of samples){const r=clean(s);assert.equal(r.ok,true,s);assert.ok(!r.report.transformations.some(x=>x.kind==='recover-method-call'),s);}
});
test('does not discard the user sample receiver or long extra arguments',()=>{
 const args=Array.from({length:50},(_,i)=>`v${i+3}`).join(',');
 const s=`local windowRegister,v2,${args}\nwindowRegister=game\nv2=windowRegister\nwindowRegister=windowRegister.HttpGet\nv3=true\nwindowRegister(v2,${args})\nreturn windowRegister,v2`;
 const r=clean(s);assert.equal(r.ok,true);assert.ok(!r.report.transformations.some(x=>x.kind==='recover-method-call'));assert.match(r.code,/windowRegister\(v2,/);assert.match(r.code,/v52/);
});
test('strict mode refuses recovered method calls',()=>{
 const s='local v12,v13\nv12=game\nv13=v12\nv12=v12.GetService\nv12=v12(v13,"Players")\nreturn v12';
 assert.equal(clean(s,{strict:true}).code,'UNVERIFIED_TRANSFORMATION');
});
test('transformation history records recovered method before the later inferred name',()=>{
 const s='local v12,v13\nv12=game\nv13=v12\nv12=v12.GetService\nv12=v12(v13,"Players")\nreturn v12';
 const r=clean(s);assert.equal(r.ok,true);
 const method=r.report.transformations.findIndex(x=>x.kind==='recover-method-call');
 const named=r.report.transformations.findIndex(x=>x.kind==='rename-local'&&x.transformedNode.name==='players');
 assert.ok(method>=0&&named>method);assert.equal(r.report.transformations[named].locations[0].coordinateSpace,'after-fold-0');
});
