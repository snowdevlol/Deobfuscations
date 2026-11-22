import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseWrapperSyntax} from '../src/core/wrapperSyntax.js';
import {decodePayload} from '../src/core/payload.js';

test('supports compound assignments while preserving original RHS grouping',()=>{
 for(const op of ['+','-','*','/','%','^','..']){
  const r=parseWrapperSyntax(`local x=1\nx ${op}= a+b\nreturn x`);
  assert.equal(r.updates,1);assert.match(r.source,/\(\s*a\+b\)/);assert.equal(r.ast.body[1].init[0].operator,op);
 }
});
test('does not rewrite strings, arbitrary long strings, comments or embedded HTML entities',()=>{
 const input=`local x=1\nlocal a="q+=7 &lt; PSU|stuff"\nlocal b=[==[str+=a &gt;]==]\n-- q+=42\n--[=[ q+=5 &amp; ]=]\nx+=2\nreturn a,b,x`;
 const r=parseWrapperSyntax(input);assert.equal(r.updates,1);assert.ok(r.source.includes('"q+=7 &lt; PSU|stuff"'));assert.ok(r.source.includes('[==[str+=a &gt;]==]'));assert.ok(r.source.includes('-- q+=42'));assert.ok(r.source.includes('--[=[ q+=5 &amp; ]=]'));
});
test('normalizes escaped comparison operators only in executable syntax',()=>{
 const r=parseWrapperSyntax('local x=1\nif x &lt; 3 and x &gt; 0 then x+=1 end\nreturn "&lt;"');
 assert.ok(r.source.includes('x < 3 and x > 0'));assert.ok(r.source.includes('"&lt;"'));assert.equal(r.updates,1);
});
test('fails closed on property/index compound targets without partial rewriting',()=>{
 for(const source of ['obj.x+=1','obj [i] += 1','obj:field+=1','x //= 2'])assert.throws(()=>parseWrapperSyntax(source),/PSU_/);
});
test('retains RHS precedence, signed numbers, comments and varargs',()=>{
 const cases=[
  ['local x=2; x*=a+b; return x','*','+'],
  ['local x=2; x^=a*b; return x','^','*'],
  ['local x=2; x-= -1; return x','-','-'],
  ['local x=2; x-=-- comment\n1; return x','-',null],
  ['local function f(...) local x=1; x+=(...); return x end','+',null],
 ];
 for(const [input,outer,inner] of cases){
  const r=parseWrapperSyntax(input),stmt=r.ast.body[0].type==='FunctionDeclaration'?r.ast.body[0].body[1]:r.ast.body[1];
  assert.equal(stmt.init[0].operator,outer);if(inner) assert.equal(stmt.init[0].right.operator,inner);
 }
});
test('numeric literals and keywords are not rewritten as compound targets',()=>{
 const r=parseWrapperSyntax('local a=1e2; local b=0xff; if a>0 then a+=b end; return a');
 assert.match(r.source,/1e2/);assert.match(r.source,/0xff/);assert.equal(r.updates,1);
 for (const bad of ['local x=1e2+=3', 'if true then +=1 end']) assert.throws(()=>parseWrapperSyntax(bad),/PSU_/);
});
test('preserves nested and multivalue parentheses in compound RHS',()=>{
 const r=parseWrapperSyntax('local x=1\nx+=(f())\nreturn x');assert.match(r.source,/x=x\+ \(\(f\(\)\)\)/);
});
for(const [env,hash,expected] of [['PSU_SAMPLE_28','28c14be1afa2c9ca6402afc4c6f771848f92d5892e1ec05c923fd22b4f92f7b2',141832],['PSU_SAMPLE_1E','1e56b5fe5feb9a94c754a4d44a447aebb1ab9c12528b30d4680d8cf254948708',14136]]){
 test(`${env} external sample parses and decompresses as inert data`,{skip:!process.env[env]},async()=>{
  const bytes=await readFile(process.env[env]);assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
  const source=bytes.toString('latin1'),r=parseWrapperSyntax(source);assert.equal(r.updates,3);
  assert.equal(decodePayload(source).length,expected);assert.deepEqual(decodePayload(r.source),decodePayload(source));
 });
}
