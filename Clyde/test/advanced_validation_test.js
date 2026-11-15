'use strict';
// Trusted microprograms only. No protected payload is executed by this suite.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { decompile } = require('../decompiler');
const { liftProgram } = require('../clyde/lift2');
const { E, render } = require('../clyde/luaemit');
const { resugar } = require('../clyde/resugar');
const fixtures = path.join(__dirname, 'fixtures/advanced');
function output(p) { const r = decompile(p); assert.strictEqual(r.success, true, r.reason); return r.output; }
const samples = {}, before = {};
for (const name of ['nested', 'shared', 'branch']) {
  const program = JSON.parse(fs.readFileSync(path.join(fixtures, name + '.json')));
  samples[name] = output(program);
  before[name] = fs.readFileSync(path.join(fixtures, name + '.before.luau'), 'utf8');
  assert.strictEqual(samples[name] + '\n', fs.readFileSync(path.join(fixtures, name + '.after.luau'), 'utf8'));
}
const unknownCtx = liftProgram({K:[1], code:[67,0,31,1], protos:[], jumpKey:0, ctxBits:new Map([[0,1]]), ctxInit:1, ctxPrime:7});
assert.match(unknownCtx.bad, /hashed CTX position semantics are not verified/);
// The actual GET_UPVAL handler in the fixture uses this false-to-nil idiom.
const source = fs.readFileSync(path.join(__dirname, 'fixtures/stack-v2-protecth.lua'), 'utf8');
assert.match(source, /box and box\[1\] or nil/);
const shared = output({ K: [], code: [3,6,0,35,1,6,1,35,2,6,2,5,1,5,2,31,2], protos: [
  { U:[[1,0]], C:[37,0,31,1] }, { U:[[1,0]], C:[40,1,38,0,31,0] },
] });
const closedShared = output({ K:[1], code:[4,0,6,0,35,1,6,1,49,0,35,1,6,2,35,2,6,3,5,1,5,2,5,3,31,3], protos:[
  { U:[[1,0]], C:[37,0,31,1] }, { U:[[1,0]], C:[40,1,38,0,31,0] },
] });
const deep = output({ K: [], code: [35,1,31,1], protos: [{ nParams:1, C:[35,1,31,1], P:[
  { nParams:1, U:[[1,0]], C:[35,1,31,1], P:[{ nParams:1,U:[[0,0],[1,0]],C:[37,0,37,1,5,0,31,3] }] },
] }] });
const mixedMeta = output({ K:[], code:[35,1,31,1], protos:[{nParams:2,C:[57,0,1,2,5,0,5,1,9,5,2,31,2]}] });
const variants = output({ K:[4,7], code:[60,0,0,4,1,6,1,57,0,1,2,62,0,1,3,61,2,4,5,2,5,3,5,4,31,3] });
// Empty branches still evaluate expressions; __index, operators and errors are observable.
const conds = [E.index(E.name('x'), E.str('key')), E.bin('+',E.name('x'),E.num(1)), E.un('-',E.name('x'))];
const ast = conds.map(cond => ({k:'if',clauses:[{cond,body:[]}],orelse:null}));
const optimized = render(resugar(ast, {capturedNames:new Set()}));
assert.match(optimized, /x\.key/);
assert.match(optimized, /x \+ 1/);
assert.match(optimized, /-x/);
// Parenthesized calls/assignments need a separator only after a prior statement;
// Luau rejects an empty leading statement at the start of a block.
const separator = render([{k:'callstat',call:E.call(E.name('touch'),[])},
  {k:'callstat',call:E.call(E.bin('or',E.name('touch'),E.nil()),[])}]);
assert.match(separator, /;\(touch or nil\)\(\)/);
const firstParen = render([{k:'callstat',call:E.call(E.bin('or',E.name('touch'),E.nil()),[])}]);
assert.ok(!firstParen.startsWith(';'));
const script = `
local function beforeNested() ${before.nested} end
local okBefore=pcall(function() local a,b=beforeNested()(11)(22); assert(a==11 and b==22) end); assert(not okBefore)
local function beforeShared() ${before.shared} end
local a0,b0=beforeShared(); assert(a0()==2 and b0()==3)
local function beforeBranch() ${before.branch} end; assert(beforeBranch()==1)
local function f() ${samples.nested} end
local a,b=f()(11)(22); assert(a==11 and b==22)
local function deep() ${deep} end
local x,y,z=deep()(11)(22)(33); assert(x==11 and y==22 and z==33)
local function closed() ${samples.shared} end
local old,new=closed(); assert(old()==2 and new()==3)
local function closedShared() ${closedShared} end
local oldRead,newRead,newWrite=closedShared(); newWrite(9); assert(oldRead()==1 and newRead()==9); newWrite(false); assert(oldRead()==1 and newRead()==nil)
local function branched() ${samples.branch} end
assert(branched()==1)
local function make() ${shared} end
local read,write=make()
-- Independent model of the fixture's box read and write handlers.
local box={false}
local function referenceRead() return box and box[1] or nil end
local function referenceWrite(v) box[1]=v end
assert(read()==referenceRead()); for _,v in ipairs({7,false,9}) do write(v); referenceWrite(v); assert(read()==referenceRead()) end
write(nil); referenceWrite(nil); assert(read()==referenceRead())
local function mixedMetaFactory() ${mixedMeta} end
local mixedMeta=mixedMetaFactory(); local metaEvents={}
local obj=setmetatable({}, {__metatable='locked',__add=function() metaEvents[#metaEvents+1]='add'; return 12 end})
local first,second=mixedMeta(obj,3); assert(first==12 and second==12 and table.concat(metaEvents,',')=='add,add')
local function mixed() ${variants} end
local a,b,c=mixed(); assert(a==11 and b==11 and c==11)
local calls=0; local function touch() calls=calls+1 end
${separator}
do ${firstParen} end
assert(calls==3)
local events={}
local x=setmetatable({}, {__metatable='locked', __index=function() events[#events+1]='index'; return false end,
  __add=function() events[#events+1]='add'; return false end, __unm=function() events[#events+1]='unm'; return false end})
${optimized}
assert(table.concat(events,',')=='index,add,unm')
local ok=pcall(function() local x=nil; ${render(resugar([ast[0]],{capturedNames:new Set()}))} end); assert(not ok)
`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-advanced-'));
try {
  const file = path.join(dir,'trusted.lua'); fs.writeFileSync(file, script);
  let ran = 0;
  for (const exe of [process.env.LUAU_EXECUTABLE, process.env.LUA_EXECUTABLE]) {
    if (!exe) continue;
    const r = spawnSync(exe,[file],{encoding:'utf8',timeout:10000});
    assert.strictEqual(r.status,0, exe + ': ' + (r.stderr || r.stdout || String(r.error))); ran++;
  }
  console.log(ran ? `Advanced differential: OK (${ran} runtime(s))` : 'Advanced differential: runtime not configured (execution skipped)');
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
