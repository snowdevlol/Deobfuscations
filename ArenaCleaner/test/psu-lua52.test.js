import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanPsuLua52} from '../src/psu-lua52.js';

function clean(source) {const r=cleanPsuLua52(source);assert.equal(r.ok,true,r.code);return r;}
test('fresh table reads show strings while retaining all writes, comments, captures and labels',()=>{
 const source=`local L0_1,L1_1,L2_1
L0_1 = {}
L1_1 = "one" -- keep
L2_1 = 'two'
L0_1[1] = L1_1
L0_1[2] = L2_1
local function capture() return L1_1 end
::again::
if false then goto again end
return L0_1, capture
`;
 const r=clean(source);assert.ok(r.summary.changes>=2);
 assert.match(r.code,/L0_1\[1\] = "one"/);assert.match(r.code,/L0_1\[2\] = 'two'/);
 assert.match(r.code,/L1_1 = "one"/);assert.match(r.code,/::again::/);
});
test('labels, jumps, calls, dynamic keys, aliases, shadowing and assignments invalidate facts',()=>{
 const cases=[
  '::target::', 'goto target\n::target::', 'do_something()', 'other = L0_1', 'L0_1[f()] = L1_1',
  'L1_1 = f()', 'L1_1, L2_1 = "x", "y"', 'local L1_1 = "shadow"',
  'setmetatable(L0_1, {})', 'L0_1[3] = another', 'if flag then L1_1="changed" end'
 ];
 for(const separator of cases){
  const source=`local L0_1,L1_1,L2_1\nL0_1={}\nL1_1="original"\n${separator}\nL0_1[1]=L1_1\n`;
  const output=clean(source).code;
  assert.doesNotMatch(output,/tablrgeValuet/);
  }
});
test('only single local string values and positive constant numeric stores are used',()=>{
 for(const source of [
  'local t,r\nt={}\nr=f()\nt[1]=r\n',
  'local t,r\nt={}\nr=...\nt[1]=r\n',
  'local t,r\nt={}\nr=42\nt[1]=r\n',
  'local t,r\nt={}\nr="x"\nt[0]=r\n',
  'local t,r\nt={}\nr="x"\nt[1],t[2]=r,r\n',
  't={}\nr="x"\nt[1]=r\n',
  'local t,r\nt={}\nr="x"\nr={}\nr[1]=r\n',
 ])assert.equal(clean(source).code,source);
});
test('never propagates facts between nested scopes or across loop iterations',()=>{
 const source='local t,r\nt={}\nr="x"\ndo t[1]=r end\nwhile flag do t[2]=r end\n';
 assert.equal(clean(source).code,source);
});
test('rejects bad goto scope and malformed input',()=>{
 for(const s of ['goto missing','goto x\nlocal y=1\n::x::\nreturn y','local x ='])assert.equal(cleanPsuLua52(s).ok,false);
});

test('never discards a register read on the right side of a subsequent write',()=>{
 const source=`local v55,v56,v57
v55=game
v56=v55
v55=v55.GetService
v57="UserInputService"
v55=v55(v56,v57)
::done::
return v55`;
 const result=clean(source);assert.equal(result.code,source);assert.equal(result.summary.changes,0);
});
test('only proven literal table substitutions change the source, not calls or function names',()=>{
 const source=`local t,r,v1,v2
v1=print
v2="Hello world!"
v1()
t={}
r="safe"
t[1]=r
::done::
return t`;
 assert.equal(clean(source).code,source.replace('t[1]=r','t[1]="safe"'));
});
