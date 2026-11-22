import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanPsuLua52} from '../src/psu-lua52.js';

function clean(source) {const r=cleanPsuLua52(source);assert.equal(r.ok,true,r.code);return r;}
test('puts the string into the actual field use and removes its single-use write',()=>{
 const source='local L0_1,L1_1\nL0_1="Name"\nL1_1=game[L0_1]\n::done::\nreturn L1_1\n';
 const r=clean(source);assert.match(r.code,/game\["Name"\]/);assert.doesNotMatch(r.code,/L0_1="Name"/);
 assert.match(r.code,/::done::/);
});
test('inlines a private constant pool into its actual use and removes the pool and dead locals',()=>{
 const source='local t,r,x\nt={}\nr="Name"\nt[1]=r\nx=t[1]\nreturn x\n';
 const r=clean(source);assert.equal(r.code,'return "Name"\n');assert.equal(r.summary.changes,6);
});
test('does not move the value to a table store or remove a dynamically indexed table',()=>{
 const source='local t,r,i,x\nt={}\nr="Name"\nt[1]=r\ni=math.random(1,1)\nx=t[i]\nreturn x\n';
 const r=clean(source);assert.equal(r.code,source);
});
test('never follows an escaped, aliased, reassigned or captured pool',()=>{
 for(const source of [
  'local t,x,y\nt={}\nt[1]="a"\nx=t\nx[1]="b"\ny=t[1]\nreturn y\n',
  'local t,x\nt={}\nt[1]="a"\nexpose(t)\nx=t[1]\nreturn x\n',
  'local t,x\nt={}\nt[1]="a"\nt={}\nx=t[1]\nreturn x\n',
  'local t,x\nt={}\nt[1]="a"\nlocal function mutate() t[1]="b" end\nx=t[1]\nreturn x\n',
  'local t,x\nt={}\nt[1]="a"\nt[f()]="b"\nx=t[1]\nreturn x\n',
 ]){const out=clean(source).code;assert.match(out,/t\[1\]/);assert.doesNotMatch(out,/return "a"/);}
});
test('does not carry facts across labels, gotos, branches, or loops',()=>{
 for(const separator of ['::label::','goto label\n::label::','if flag then r="other" end','while flag do r="other" end','do r="other" end']){
  const source=`local r,x\nr="old"\n${separator}\nx=game[r]\nreturn x\n`;
  const out=clean(source).code;assert.match(out,/game\[r\]/,separator);assert.match(out,/r="old"/,separator);
 }
});
test('preserves a read of a previous register value in the next assignment',()=>{
 const source='local r,x\nr="old"\nx=game[r]\nr=r.."new"\nreturn r,x\n';
 const result=clean(source);assert.match(result.code,/r="old"/);assert.match(result.code,/r=r\.\."new"/);
});
test('does not fabricate missing arguments or remove unread literal breadcrumbs',()=>{
 const source='local f,r\nf=print\nr="Hello world!"\nf()\n::done::\nreturn\n';
 assert.equal(clean(source).code,source);
});
test('does not substitute captured values across a call or remove captured writes',()=>{
 const source='local r,call\nlocal function change() r="new" end\nr="old"\ncall=change\ncall()\nprint(r)\nreturn r\n';
 assert.equal(clean(source).code,source);
});
test('a captured literal may be used in the next simple local call but its write stays',()=>{
 const s='local r,call\nlocal function capture() return r end\nr="Name"\ncall(r)\nreturn capture\n';
 const out=clean(s).code;assert.match(out,/r="Name"/);assert.match(out,/call\("Name"\)/);
 const global=s.replace('call(r)','globalCall(r)');assert.match(clean(global).code,/globalCall\(r\)/);
});
test('reused locals are removed only after proven replacement before an unconditional overwrite',()=>{
 const source='local r,x\nr="old"\nx=game[r]\nr="new"\nprint(r)\nreturn x\n';
 const out=clean(source).code;assert.doesNotMatch(out,/r="old"/);assert.match(out,/game\["old"\]/);
 assert.match(out,/print\("new"\)/);
});
test('preserves trailing comments, strings with escapes and semicolon-separated code',()=>{
 const source='local r,x\nr="a\\010b" -- keep\nx=game[r]\nreturn x\n';
 const out=clean(source).code;assert.match(out,/-- keep/);assert.match(out,/game\["a\\010b"\]/);
 const s='local t,r; t={}; t[1]="x"; r=t[1]; return r';
 const p=clean(s);assert.match(p.code,/t=\{\}/);assert.match(p.code,/t\[1\]/);
});
test('never discards a receiver register before its read on the right side',()=>{
 const source='local v55,v56,v57\nv55=game\nv56=v55\nv55=v55.GetService\nv57="UserInputService"\nv55=v55(v56,v57)\n::done::\nreturn v55';
 const result=clean(source);assert.match(result.code,/v55=game\s+v56=v55\s+v55=v55.GetService/);assert.match(result.code,/"UserInputService"/);
});
test('rejects malformed input and invalid goto scope',()=>{
 for(const s of ['goto missing','goto x\nlocal y=1\n::x::\nreturn y','local x ='])assert.equal(cleanPsuLua52(s).ok,false);
});
