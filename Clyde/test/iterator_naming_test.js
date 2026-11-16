'use strict';
// Naming uses lexical binding provenance, not guesses about iterator behavior.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {renameBindings}=require('../ClydeDecomplier');
const source=`local v1,v2,v3
v1,v2,v3=ipairs({false,8})
local a,b=v1(v2,v3)
return a,b,type(v1),v3`;
const renamed=renameBindings(source).output;
assert.match(renamed,/local iterator,iteratorState,iteratorControl/);
assert.match(renamed,/iterator,iteratorState,iteratorControl=ipairs/);
const alias=renameBindings('local t1=pairs\nlocal v1,v2,v3=t1({})\nreturn v1,v2,v3').output;
assert.match(alias,/iterator,iteratorState,iteratorControl/);
const aliasLoop=renameBindings('local it=ipairs\nfor v1,v2 in it({"x"}) do print(v1,v2) end').output;
assert.match(aliasLoop,/for index,value in it/);
const insertAlias=renameBindings('local ins=table.insert\nlocal v1={}\nins(v1,7)\nreturn v1').output;
assert.match(insertAlias,/local list\s*=/);
assert.match(insertAlias,/ins\(list,7\)/);
const shadow=renameBindings('local pairs=function() return 1,2,3 end\nlocal v1,v2,v3=pairs()\nreturn v1,v2,v3').output;
assert.doesNotMatch(shadow,/iterator/);
const collision=renameBindings('local iterator=7\nlocal v1,v2,v3=ipairs({})\nreturn iterator,v1,v2,v3').output;
assert.match(collision,/local iterator2,iteratorState,iteratorControl/);
if(!process.env.LUAU_EXECUTABLE){console.log('Iterator naming: structural checks (Luau skipped)');process.exit(0);}
const script=`local function a()\n${source}\nend\nlocal function b()\n${renamed}\nend\nlocal x=table.pack(a());local y=table.pack(b());assert(x.n==y.n);for i=1,x.n do assert(x[i]==y[i]) end\n`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-it-names-'));try{const f=path.join(dir,'test.luau');fs.writeFileSync(f,script);const r=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(r.status,0,r.stderr||r.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('Iterator naming: binding identity and Luau results matched');
