'use strict';
// Only trusted synthetic snippets are executed; no protected payloads.
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {spawnSync}=require('node:child_process');
const {annotateReview}=require('../clyde/review-annotations');
const {lex,renameBindings}=require('../ClydeDecomplier');
const {restoreClydeOutput}=require('../clyde/postprocess');
const tokens=s=>lex(s).filter(t=>t.type!=='eof').map(t=>[t.type,t.value]);
const source=`--!strict
local s = [=[emoji 😀
__stack12 and settings.Missing are just text
]=]
local settings = {Known = false}
local alias = settings
local function f()
  local copy = alias.Known
  return copy, alias.Missing, s
end
return f()`;
const annotated=annotateReview(source);
assert.equal(annotated.count,1);
assert.match(annotated.output,/  -- Clyde review: possible missing field alias\.Missing; may be intentional or supplied dynamically\.\n  return copy, alias\.Missing, s/);
assert.deepEqual(tokens(annotated.output),tokens(source));
assert.equal(annotateReview(annotated.output).output,annotated.output);
assert.equal(annotateReview('local t={}; local s="t.fake"; return t.key',[]).count,0);
assert.match(annotateReview('local __stack1=nil\nreturn __stack1, v123').output,/Clyde review: generated global v123/);
assert.match(annotateReview('local t1=0\nwhile true do if t1==0 then elseif t1==1 then return end end').output,/Clyde review: possible stalled dispatcher/);
// Location in the middle of a multi-line call is anchored before its statement.
const nested='local cfg={}\nlocal function f(x) return x end\nlocal x = f(function()\n  return cfg.Missing\nend)\nreturn x';
assert.match(annotateReview(nested).output,/  -- Clyde review: possible missing field cfg\.Missing[^\n]*\n  return cfg\.Missing/);
assert.equal(annotateReview('local cfg={}\nexternal(cfg)\nreturn cfg.Missing').count,0);
assert.equal(annotateReview('local cfg={}\nreturn (').count,0);
const short=restoreClydeOutput('local x=1\nif x then return x end\n');
assert.match(short.output,/if x then\n  return x\nend/);
assert.deepEqual(tokens(short.output),tokens('local x=1\nif x then return x end\n'));
// MoonSec-inspired alias provenance only affects names; call/colon semantics stay unchanged.
const named=renameBindings(`local v1=game:GetService("RunService")
local v2=game:GetService("HttpService")
local function v9(p1)
  local t0=task.wait
  local ok,res=pcall(p1)
  if not ok then t0(1) end
  return res
end
return v1,v2,v9`).output;
assert.match(named,/local runService=game:GetService/);
assert.match(named,/local httpService=game:GetService/);
assert.match(named,/local function retryCall\(/);
assert.doesNotMatch(named,/ServiceService/);
const aliasName=renameBindings(`local v1,v2
local t1={Running=true,Tick=0,Cache={},History={}}
v1=t1; v2=v1
return v2`).output;
assert.match(aliasName,/local state,state2/);
assert.doesNotMatch(aliasName,/value[0-9]*/);
const aliasedCalls=renameBindings(`local function v9()
 local t1=pairs; local t2=setmetatable; local t3=getmetatable
 t1({}); return t2({},t3({}))
end
return v9`).output;
assert.match(aliasedCalls,/local function deepCopy/);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-layout-'));
try {
 const input=path.join(dir,'in.luau'),out=path.join(dir,'out.luau');
 const original='--!strict\r\n\tlocal v1   =  4  -- keep spacing\r\n\r\n\treturn v1  \r\n';
 fs.writeFileSync(input,original);
 for(const args of [['--preserve-layout','--no-rename'],['--preserve-layout']]) {
   const r=spawnSync(process.execPath,[path.join(__dirname,'../ClydeDecomplier.js'),input,'-o',out,...args],{encoding:'utf8'});
   assert.equal(r.status,0,r.stderr);const data=fs.readFileSync(out,'utf8');
   if(args.includes('--no-rename')) assert.equal(data,original);
   else {const expected=renameBindings(original).output;assert.equal(data,expected);assert.notEqual(data,original);}
 }
 fs.writeFileSync(input,source);
 const result=spawnSync(process.execPath,[path.join(__dirname,'../ClydeDecomplier.js'),input,'-o',out,'--preserve-layout','--no-rename','--annotate'],{encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);assert.equal(fs.readFileSync(out,'utf8'),annotated.output);
 if(process.env.LUAU_EXECUTABLE) {
   const harness=`local function one()\n${source}\nend\nlocal function two()\n${annotated.output}\nend\nlocal a,b,c=one();local d,e,f=two();assert(a==false and b==nil and c==f and a==d and b==e)\n`;
   fs.writeFileSync(input,harness);const r=spawnSync(process.env.LUAU_EXECUTABLE,[input],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);
 }
} finally {fs.rmSync(dir,{recursive:true,force:true});}
console.log('Formatting, location review, aliases and preservation: OK');
