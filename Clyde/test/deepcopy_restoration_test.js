'use strict';
const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {spawnSync}=require('node:child_process');
const {simplifyFunctionFallbacks}=require('../clyde/function-truthiness');
const {restoreClydeOutput}=require('../clyde/postprocess');
const source=`
local function v10(p11, p12)
  if type(p11) ~= 'table' then return p11 end
  p12 = p12 or {}
  if p12[p11] then return p12[p11] end
  local v13 = {}; p12[p11] = v13
  for v21,v22 in pairs(p11) do
    v13[(v10 or nil)(v21,p12)] = (v10 or nil)(v22,p12)
  end
  return setmetatable(v13, getmetatable(p11))
end
local key={}; local shared={flag=false}; local mt={tag='meta'}
local original=setmetatable({link=shared},mt); original[key]=shared; original.self=original
local copy=v10(original); local clonedKey
for k in pairs(copy) do if type(k)=='table' then clonedKey=k end end
return copy~=original, copy.self==copy, copy.link.flag, copy[clonedKey]==copy.link, getmetatable(copy)==mt
`;
const result=restoreClydeOutput(source);assert.equal(result.applied,true,result.reason);
assert.ok(result.simplified>=2,'recursive function fallback should be simplified');
assert.doesNotMatch(result.output,/\bor nil\)\s*\(/);
for(const s of [
 'local function f() end; f=false; return f or nil',
 'local f=false; return f or nil',
 'local function f() end; do local f=false; return f or nil end',
 'local function f() end; return f -- comment\n or nil',
]) assert.equal(simplifyFunctionFallbacks(s).output,s,'unknown, reassigned, shadowed or commented binding must remain');
if (!process.env.LUAU_EXECUTABLE) {console.log('DeepCopy restoration: structure OK (runtime skipped)');process.exit(0);}
const script=`local function pack(...) return {n=select('#',...),...} end\nlocal function before()\n${source}\nend\nlocal function after()\n${result.output}\nend\nlocal a,b=pack(before()),pack(after()); assert(a.n==5 and b.n==a.n); for i=1,a.n do assert(a[i]==b[i],tostring(i)) end; assert(a[1] and a[2] and a[3]==false and a[4] and a[5])\n`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deepcopy-restored-'));try {const f=path.join(dir,'test.luau');fs.writeFileSync(f,script);const r=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('DeepCopy restoration: cycles, shared values, false and metatable matched');
