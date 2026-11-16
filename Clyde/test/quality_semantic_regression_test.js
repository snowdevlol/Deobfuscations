'use strict';
// Only synthetic, trusted ASTs are executed. Compare value counts, nil holes,
// false values and evaluation effects, not merely successful execution.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {E, render} = require('../clyde/luaemit');
const q = require('../clyde/quality');
const r = require('../clyde/resugar');
const bundledQ = require('../../Tests/Clyde/deob/clyde/quality');
const bundledR = require('../../Tests/Clyde/deob/clyde/resugar');
const local = (names, values=[]) => ({k:'local',names,values});
const assign = (targets, values) => ({k:'assign',targets,values});
const ret = (...values) => ({k:'return',values});
const n = E.name;
const cases = [
  {name:'false-or-nil', ast:[ret(E.bin('or',E.bool(false),E.nil()))], pass:'constants', expected:['nil']},
  {name:'true-or-nil', ast:[ret(E.bin('or',E.bool(true),E.nil()))], pass:'constants', expected:['true']},
  {name:'nil-or-false', ast:[ret(E.bin('or',E.nil(),E.bool(false)))], pass:'constants', expected:['false']},
  {name:'mock-service-false', ast:[local(['v0'],[E.method(n('game'),'GetService',[E.str('Players')])]), ret(E.bin('or',n('v0'),E.nil()))], pass:'redundant', expected:['nil']},
  {name:'assignment-slots', ast:[local(['t0'],[E.table([])]),local(['v0']),assign([E.index(n('t0'),E.num(1)),n('v0')],[E.bool(true),E.bool(false)]),ret(E.bin('or',n('v0'),E.nil()),E.index(n('t0'),E.num(1)))], pass:'redundant', expected:['nil','true']},
  {name:'mutable-global', ast:[assign([n('v0')],[E.bool(true)]),{k:'callstat',call:E.call(n('changeGlobal'),[])},ret(E.bin('or',n('v0'),E.nil()))], pass:'redundant', expected:['nil']},
  {name:'truthy-or-nil', ast:[local(['v0'],[E.num(0)]),ret(E.bin('or',n('v0'),E.nil()))],pass:'redundant',expected:['0']},
  {name:'and-call-return-arity', ast:[ret(E.bin('and',E.bool(true),E.call(n('many'),[],true)))], pass:'fold', expected:['4']},
  {name:'or-method-return-arity', ast:[ret(E.bin('or',E.bool(false),E.method(n('obj'),'many',[],true)))], pass:'fold', expected:['4']},
  {name:'and-vararg-return-arity', ast:[ret(E.bin('and',E.bool(true),E.vararg()))], pass:'fold', expected:['a']},
  {name:'argument-arity', ast:[ret(E.call(n('count'),[E.str('p'),E.bin('or',E.bool(false),E.call(n('many'),[],true))],true))], pass:'fold', expected:['2']},
  {name:'signed-zero', ast:[ret(E.bin('/',E.num(1),E.un('-',E.num(0))))], pass:'fold', expected:['-inf']},
  {name:'utf8-order', ast:[ret(E.bin('<',E.str('𐀀'),E.str('\ue000')))], pass:'fold', expected:['false']},
  {name:'utf8-supplementary-length', ast:[ret(E.un('#',E.str('😀')))], pass:'fold', expected:['4']},
  {name:'utf8-byte-length', ast:[ret(E.un('#',E.str('é')))], pass:'fold', expected:['2']},
  {name:'iterator-guard', pass:'iterator', expected:['1'], ast:[
    local(['guard'],[E.num(0)]), local(['v0','v1','v2','v3','v4']),
    local(['t1','t2','t3'],[E.call(n('pairs'),[E.table([{key:null,value:E.num(5)}])],true)]),
    assign([n('v0')],[n('t3')]),assign([n('v1')],[n('t2')]),assign([n('v2')],[n('t1')]),
    {k:'if',clauses:[{cond:E.bool(true),body:[assign([n('guard')],[E.bin('+',n('guard'),E.num(1))])]}],orelse:null},
    {k:'while',cond:E.bool(true),body:[
      local(['t4','t5'],[E.call(n('v2'),[n('v1'),n('v0')],true)]),
      assign([n('v4')],[n('t5')]),assign([n('v3')],[n('t4')]),assign([n('v0')],[n('v3')]),
      {k:'if',clauses:[{cond:E.bin('~=',n('v3'),E.nil()),body:[]}],orelse:[{k:'break'}]},
    ]},ret(n('guard')),
  ]},
];
const result = [];
for (const {name,ast,pass,expected} of cases) {
  const apply = (quality,resugar) => pass === 'constants' ? quality.eliminateOrNilConstants(ast) : pass === 'redundant' ? quality.eliminateRedundantOrNil(ast) : pass === 'iterator' ? quality.reconstructIterators(ast) : resugar.foldExprs(ast);
  const original=render(ast), output=render(apply(q,r)), bundled=render(apply(bundledQ,bundledR));
  assert.equal(output,bundled,`${name}: copies diverged`);
  if (name === 'truthy-or-nil') assert.doesNotMatch(output,/or nil/);
  if (name === 'mock-service-false' || name === 'assignment-slots') assert.match(output,/or nil/);
  result.push({name,original,output,expected});
}
if (!process.env.LUAU_EXECUTABLE) { console.log('Quality semantic regression: structural checks passed (Luau skipped)'); process.exit(0); }
let script = `
local game = {GetService=function(self,name) assert(name=='Players'); return false end}
local function many() return 4, nil, 9 end
local obj = {}
obj.many = function(self) assert(self==obj); return 4, nil, 9 end
local function count(...) return select('#', ...) end
local function changeGlobal() v0=false end
local function stable(...) local t=table.pack(...); local out={tostring(t.n)}; for i=1,t.n do table.insert(out,tostring(t[i])) end; return table.concat(out, '|') end
`;
for (const {name,original,output,expected} of result) {
  const expectedStable=[String(expected.length),...expected].join('|');
  script += `do\nlocal a=function(...)\n${original}\nend\nlocal b=function(...)\n${output}\nend\n`+
    `local x=stable(a('a',nil,'c')); local y=stable(b('a',nil,'c'))\n`+
    `assert(x==${JSON.stringify(expectedStable)},${JSON.stringify(name+' baseline')}..':'..x)\n`+
    `assert(x==y,${JSON.stringify(name+' differs')}..':'..x..' vs '..y)\nend\n`;
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-quality-diff-'));
try {
  const file=path.join(dir,'test.luau'); fs.writeFileSync(file,script);
  const run=spawnSync(process.env.LUAU_EXECUTABLE,[file],{encoding:'utf8',timeout:15000});
  assert.equal(run.status,0,run.stderr||run.stdout);
} finally {fs.rmSync(dir,{recursive:true,force:true});}
console.log('Quality semantic regression: original vs transformed Luau matched');
