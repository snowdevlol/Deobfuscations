'use strict';
// Differential VM-operation references below are trusted handwritten Luau.
// Protected samples are never executed.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {decompile}=require('../decompiler');
const bundledLift=require('../../Tests/Clyde/deob/clyde/lift2').liftProgram;
const programs=[
  {name:'method', program:{K:['method'],code:[35,1,31,1],protos:[{nParams:2,C:[5,0,52,0,5,1,30,0,6,2,5,2,30,2,31,1]}]}},
  {name:'comparison', program:{K:['flag',true],code:[35,1,31,1],protos:[{nParams:3,C:[5,0,5,1,18,5,2,4,0,4,1,29,31,1]}]}},
  {name:'directMethod', program:{K:['method'],code:[35,1,31,1],protos:[{nParams:2,C:[5,0,52,0,5,1,30,2,31,1]}]}},
];
for (const entry of programs) {
  const decoded=decompile(entry.program);
  assert.equal(decoded.success,true,decoded.reason);
  const bundled=bundledLift({...entry.program,jumpKey:0,ctxBits:null});
  assert.equal(bundled.bad,null,bundled.bad);
  assert.equal(bundled.out,decoded.output,entry.name+' bundled lift');
  entry.output=decoded.output;
}
assert.match(programs[0].output,/local \w+ = \w+\.method/);
assert.match(programs[2].output,/:method\(/, 'ordinary method syntax remains');
if (!process.env.LUAU_EXECUTABLE) {console.log('Lift semantics regression: structural checks OK (Luau skipped)');process.exit(0);}
const defs=programs.map(p=>`local ${p.name} = (function()\n${p.output}\nend)()`).join('\n');
const script=defs+`
local function referenceMethod(obj, mutate)
  local fn = obj.method -- NAMECALL fetches before running the argument producer
  local arg = mutate()
  local result = fn(obj, arg) -- fixed single-result CALL
  return result
end
local function referenceComparison(a,b,state)
  local result = a < b
  state.flag = true
  return result
end
local function referenceDirect(obj,arg)
  local fn=obj.method
  local result=fn(obj,arg)
  return result
end
local function methodRun(f, change)
  local trace={}
  local function record(x) table.insert(trace,x) end
  local obj=setmetatable({}, {__index=function(_,key)
    record('lookup:'..key)
    return function(self,arg) assert(self==obj); record('old:'..arg); return 'old',nil,'extra' end
  end})
  -- Avoid capturing an outer/global obj in a declaration initializer.
  getmetatable(obj).__index=function(_,key)
    record('lookup:'..key)
    return function(self,arg) assert(self==obj); record('old:'..arg); return 'old',nil,'extra' end
  end
  local function mutate() record('mutate'); rawset(obj,'method',function(self,arg) record('new:'..arg); return 'new' end); return 'arg' end
  local value
  if change then value=f(obj,mutate) else value=f(obj,'arg') end
  return tostring(value)..'|'..table.concat(trace,',')
end
local function compareRun(f)
  local trace={}; local state={flag=false};
  local mt={__lt=function(a,b) table.insert(trace,'compare:'..tostring(state.flag)); return not state.flag end}
  local result=f(setmetatable({},mt),setmetatable({},mt),state)
  return tostring(result)..'|'..tostring(state.flag)..'|'..table.concat(trace,',')
end
local expected=methodRun(referenceMethod,true); assert(expected=='old|lookup:method,mutate,old:arg',expected)
assert(methodRun(method,true)==expected, methodRun(method,true))
local direct=methodRun(referenceDirect,false); assert(direct=='old|lookup:method,old:arg',direct)
assert(methodRun(directMethod,false)==direct)
local comp=compareRun(referenceComparison); assert(comp=='true|true|compare:false',comp)
assert(compareRun(comparison)==comp,compareRun(comparison))
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-lift-semantics-'));
try {
  const file=path.join(dir,'test.luau');fs.writeFileSync(file,script);
  const run=spawnSync(process.env.LUAU_EXECUTABLE,[file],{encoding:'utf8',timeout:15000});
  assert.equal(run.status,0,run.stderr||run.stdout);
} finally {fs.rmSync(dir,{recursive:true,force:true});}
console.log('Lifted methods and metamethod ordering: reference vs actual matched');
