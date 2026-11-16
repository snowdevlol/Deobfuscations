'use strict';
// Executes only a trusted fixture's isolated CALL_MULTI handler and synthetic
// functions. This records a known mismatch, not a claim of complete VM fidelity.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');const {spawnSync}=require('node:child_process');
const c=require('../clyde_static_deob'),{decompile}=require('../decompiler'),{reviewLift}=require('../clyde/review');
const src=fs.readFileSync(path.join(__dirname,'fixtures/stack-v2-protecth.lua'),'utf8'),v=c.vmAliases(src),body=c.handlerBodies(src,v.htab)[13];
assert.match(body,/__call/);const match=/local function (__lI0w)\(obj,name\)/.exec(src);assert(match);const decl=match[0]+c.bodyFrom(src,match.index+match[0].length)+' end\n';
const r=decompile({K:[],code:[35,1,31,1],protos:[{nParams:3,C:[5,0,5,1,5,2,39,2,-1,31,-1]}]});assert.equal(r.success,true,r.reason);
assert(reviewLift('return f()', {vmCallCaveat:true}).codes.includes('callmeta'));
if(!process.env.LUAU_EXECUTABLE){console.log('VM call dispatch limitation: structural checks (runtime skipped)');process.exit(0);}
const script=`${decl}\nlocal ${v.code}={2,-1};local ${v.ip}=1;local ${v.stack}={};local ${v.top}=0\nlocal function ${v.pop}() local x=${v.stack}[${v.top}];${v.stack}[${v.top}]=nil;${v.top}-=1;return x end\nlocal function ${v.push}(x) ${v.top}+=1;${v.stack}[${v.top}]=x end\nlocal function reference(f,a,b)\n${v.ip}=1;${v.top}=0;${v.push}(f);${v.push}(a);${v.push}(b);(function() ${body} end)();return table.unpack(${v.stack},1,${v.top}) end\nlocal actual=(function()\n${r.output}\nend)()\n`+String.raw`
local trace={}
local function ordinary(a,b) table.insert(trace,tostring(a)..':'..tostring(b));return false,nil,3 end
local function run(f,obj) table.clear(trace);local r=table.pack(pcall(f,obj,false,nil));return r,table.concat(trace,',') end
local a,x=run(reference,ordinary);local b,y=run(actual,ordinary)
assert(a.n==4 and b.n==a.n and x==y and x=='false:nil');for i=1,a.n do assert(a[i]==b[i]) end
local obj
obj=setmetatable({}, {__call=function(self,a,b) assert(self==obj);return 'native',a,b end,
 __metatable={__call=function(self,a,b) assert(self==obj);return 'proxy',a,b end}})
local x1,x2,x3=reference(obj,false,nil);local y1,y2,y3=actual(obj,false,nil)
assert(x1=='proxy' and y1=='native' and x2==y2 and x2==false and x3==nil and y3==nil)
`;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'clyde-call-limit-'));try{const f=path.join(dir,'test.luau');fs.writeFileSync(f,script);const p=spawnSync(process.env.LUAU_EXECUTABLE,[f],{encoding:'utf8',timeout:15000});assert.equal(p.status,0,p.stderr||p.stdout);}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('VM callable dispatch: normal calls matched; protected __call mismatch remains (warning retained)');
