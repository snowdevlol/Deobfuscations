'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {classifyPsuRaw}=require('../src/psu-raw');
const b=s=>Buffer.from(s,'utf8');

test('detects Lua 5.1 without interpreting goto in strings and comments',()=>{
 for(const source of ['local s="goto fake ::label::"\nreturn s\n','-- goto fake\nreturn 1\n','goto = 3\nreturn goto'])
  assert.equal(classifyPsuRaw(b(source)).syntax,'lua51');
});
test('accepts actual Lua 5.2 goto only after checking label scope',()=>{
 for(const source of ['goto done\n::done::\nreturn 1','local x=0\n::loop::\nx=x+1\nif x<5 then goto loop end\nreturn x'])
  assert.equal(classifyPsuRaw(b(source)).syntax,'lua52');
 for(const source of ['goto lost\nreturn 1','goto l\nlocal x=3\n::l::\nreturn x'])
  assert.throws(()=>classifyPsuRaw(b(source)),{code:'PSU_RAW_GOTO_SCOPE'});
});
test('returns normalized source when a proven synthetic return jump is repaired',()=>{
 const result=classifyPsuRaw(b('goto lbl_91\nif true then ::lbl_91:: return 2 end'));
 assert.equal(result.syntax,'lua52');
 assert.equal(result.repaired,true);
 const normalized=result.data.toString('utf8');
 assert.match(normalized,/do return 2 end/);
 assert.doesNotMatch(normalized,/goto lbl_91|::lbl_91::/);
});
test('refuses unsupported grammar and empty, binary, malformed encoding',()=>{
 for(const [value,code] of [['return 1 // 2','PSU_RAW_SYNTAX'],['local x =','PSU_RAW_SYNTAX'],['-- comment only','PSU_RAW_EMPTY'],['','PSU_RAW_EMPTY'],[Buffer.from([0]),'PSU_RAW_BINARY'],[Buffer.from([0xff]),'PSU_RAW_ENCODING']])
  assert.throws(()=>classifyPsuRaw(Buffer.isBuffer(value)?value:b(value)),{code});
});
test('diagnostics are fixed codes without source text or parser details',()=>{
 assert.throws(()=>classifyPsuRaw(b('goto PRIVATE_SOURCE_LABEL\nreturn 7')),err=>err.code==='PSU_RAW_GOTO_SCOPE' && !err.message.includes('PRIVATE_SOURCE_LABEL'));
});
