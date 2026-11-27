'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {HEADER,cleanSnowveilTrace}=require('../src/snowveil-trace-cleaner');
const {runDump}=require('../src/tools');

test('cleaner removes all comment nodes while preserving literal text and statements',async()=>{
 const src=HEADER+'\nlocal x="☃ --[[ simulated return ]]" --[[ simulated return ]]\n-- Arena Env: Path2D uses a simulated two-point offset-only cubic curve\n-- Arena Env: runtime error: important\n-- user comment\nprint(x)\n';
 const out=await cleanSnowveilTrace(src,{timeoutMs:20000});
 assert.match(out,/☃ --\[\[ simulated return \]\]/);assert.doesNotMatch(out,/runtime error: important|-- user comment/);
 assert.doesNotMatch(out,/Path2D uses a simulated/);assert.match(out,/print\(x\)/);assert.ok(!out.startsWith(HEADER));
 const {LuauState}=await import('luau-web');let st=await LuauState.createAsync();try{st.loadstring(out,'=cleaned',true);}finally{st.destroy();}
});

test('only recognized traces are cleaned, without executing existing traces',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'snv-clean-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const src=HEADER+'\nerror("should never execute") --[[ simulated return ]]\n';
 const input=path.join(tmp,'input.lua'),out=path.join(tmp,'out.luau');fs.writeFileSync(input,src);
 const result=await runDump(input,out,{snowveilClean:true,runtime:'luau',timeoutMs:20000});
 assert.equal(result.snowveilCleaner,'completed');assert.equal(result.existingTrace,true);
 assert.match(fs.readFileSync(out,'utf8'),/error\("should never execute"\)/);
 await assert.rejects(cleanSnowveilTrace('print(1)'),{code:'INVALID_SOURCE'});
});

test('large trace can be formatted within the configured output budget', {timeout:60000},async()=>{
 const text=HEADER+'\nlocal x=0\n'+('x=x+1 --[[ simulated return ]]\n'.repeat(28000))+'print(x)\n';
 assert.ok(Buffer.byteLength(text)>800000);
 const out=await cleanSnowveilTrace(text,{timeoutMs:45000,maxOutputBytes:4*1024*1024});
 assert.ok(Buffer.byteLength(out)>200000);assert.doesNotMatch(out,/\[\[ simulated return \]\]/);assert.match(out,/print\(x\)/);
});

test('submitted dudid trace can be cleaned without executing it', {skip:!process.env.TAMPER_SAMPLE_DIR,timeout:30000},async()=>{
 const input=path.join(process.env.TAMPER_SAMPLE_DIR,'dudid.txt');const data=fs.readFileSync(input);
 assert.equal(crypto.createHash('sha256').update(data).digest('hex'),'c019f8916724482adc8fd47d5ff7cf17fc8817ee60974f8585583d39fe857d09');
 const cleaned=await cleanSnowveilTrace(data.toString('utf8'),{timeoutMs:20000});
 assert.match(cleaned,/print\("test"\)/);assert.doesNotMatch(cleaned,/simulated Path2D result/);assert.doesNotMatch(cleaned,/\[\[ simulated return \]\]/);
 const {LuauState}=await import('luau-web');const vm=await LuauState.createAsync();try{vm.loadstring(cleaned,'=dudid',true);}finally{vm.destroy();}
});

test('invalid trace fails closed without attaching uncleaned output',async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'snv-invalid-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const source=HEADER+'\nlocal x = (\n';const input=path.join(tmp,'input.lua'),output=path.join(tmp,'out.lua');fs.writeFileSync(input,source);
 await assert.rejects(runDump(input,output,{snowveilClean:true,runtime:'luau',timeoutMs:10000}),{code:'SNV_CLEAN_FAILED'});
 assert.equal(fs.existsSync(output),false);
});

test('trace graph simplification and inferred names preserve ordered calls in a trusted mock',async()=>{
 const source=HEADER+`
local events={}
local UDim2={fromOffset=function(x,y) table.insert(events,'u'..x..':'..y); return {x,y} end}
local Path2DControlPoint={new=function(a,b,c) table.insert(events,'p');return {a,b,c},'extra' end}
local Instance={new=function(name) table.insert(events,name);return {
  SetControlPoints=function(_,p) table.insert(events,'set'..#p);return 'unused' end,
  GetPositionOnCurve=function(_,t) table.insert(events,'get'..t);return 10 end
} end}
local v1=Instance.new("Path2D")
local v2=v1:SetControlPoints((function()
local __arena_graph = {}
__arena_graph[1] = {}
__arena_graph[1][1] = Path2DControlPoint.new(UDim2.fromOffset(0, 0), UDim2.fromOffset(0, 0), UDim2.fromOffset(40, 80))
__arena_graph[1][2] = Path2DControlPoint.new(UDim2.fromOffset(120, 0), UDim2.fromOffset(-40, 80), UDim2.fromOffset(0, 0))
return __arena_graph[1]
end)())
local v3=v1:GetPositionOnCurve(0.5)
return table.concat(events,','),v3`;
 const clean=await cleanSnowveilTrace(source,{timeoutMs:20000});
 assert.match(clean,/local Path2D\w* = Instance\.new/);
 assert.doesNotMatch(clean,/__arena_graph/);
 assert.doesNotMatch(clean,/local Variable\d+ = Path2D\w*:SetControlPoints/);
 assert.match(clean,/local curvePosition = Path2D\w*:GetPositionOnCurve/);
 const {LuauState}=await import('luau-web');const vm=await LuauState.createAsync();
 try {
   const comparison=`local function a()\n${source}\nend\nlocal function b()\n${clean}\nend\nlocal x,y=table.pack(a()),table.pack(b())\nassert(x.n==y.n) for i=1,x.n do assert(x[i]==y[i],tostring(x[i])..' ~= '..tostring(y[i])) end`;
   await vm.loadstring(comparison,'=trace-clean-compare',true)();
 } finally{vm.destroy();}
});

test('unknown or cyclic graph structure is not collapsed and used method results remain',async()=>{
 const source=HEADER+`\nlocal v1=Instance.new('Path2D')\nlocal v2=v1:GetLength()\nprint(v2)\nlocal data=(function() local __arena_graph={} __arena_graph[1]={} __arena_graph[1][1]=__arena_graph[1] return __arena_graph[1] end)()\nprint(data)`;
 const clean=await cleanSnowveilTrace(source,{timeoutMs:20000});
 assert.match(clean,/__arena_graph/);
 assert.match(clean,/local curveLength = Path2D:GetLength\(\)/);
 assert.match(clean,/print\(curveLength\)/);
});

test('comment-only lines do not leave empty gaps, while strings and inline token separation survive',async()=>{
 const src=HEADER+'\nlocal v1=1 -- inline\n-- first\n--[[ second\n multiline ]]\nlocal v2=[=[line one\n\nline three -- not a comment]=]\nprint(v1,v2)\n';
 const clean=await cleanSnowveilTrace(src,{timeoutMs:15000});
 assert.doesNotMatch(clean,/first|second|inline/);
 assert.match(clean,/line one\n\nline three -- not a comment/);
 assert.doesNotMatch(clean,/= 1\n\nlocal/);
 const {LuauState}=await import('luau-web');const vm=await LuauState.createAsync();try{vm.loadstring(clean,'=whitespace',true);}finally{vm.destroy();}
});

test('inferred method names avoid collisions and keep used results distinct',async()=>{
 const src=HEADER+`\nlocal curveLength='existing'\nlocal v1=Instance.new('Path2D')\nlocal v2=v1:GetLength()\nlocal v3=v1:GetLength()\nprint(curveLength,v2,v3)`;
 const out=await cleanSnowveilTrace(src,{timeoutMs:15000});
 assert.match(out,/local curveLength = "existing"/);
 assert.match(out,/local curveLength2 = Path2D:GetLength\(\)/);
 assert.match(out,/local curveLength3 = Path2D:GetLength\(\)/);
 assert.match(out,/print\(curveLength, curveLength2, curveLength3\)/);
});
