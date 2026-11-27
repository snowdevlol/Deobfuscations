'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {dumpEnvironment}=require('../src/dumper');
const run=source=>dumpEnvironment(source,{runtime:'luau',timeoutMs:10000});

test('offset-only two-point cubic path provides curve, tangent, bounds and approximated length',async()=>{
 const result=await run(`local p=Instance.new('Path2D')
local pt=Path2DControlPoint.new local u=UDim2.fromOffset
local a=pt(u(0,0),u(0,0),u(40,80))
local b=pt(u(120,0),u(-40,80),u(0,0))
p:SetControlPoints({a,b})
local r=p:GetPositionOnCurve(0.5) local tangent=p:GetTangentOnCurve(0.5)
local bounds=p:GetBoundingRect() local n=p:GetLength()
print('point',r.X.Offset,r.Y.Offset,tangent.X,tangent.Y)
print('bounds',bounds.Min.X,bounds.Min.Y,bounds.Max.X,bounds.Max.Y,typeof(bounds))
print('length',n>=120,n<=280,p:GetMaxControlPoints(),typeof(p:GetControlPoints()[1]))`);
 assert.equal(result.stats.diagnostics.status,'completed');
 assert.match(result.source,/print\("point", 60, 60, 120, 0\)/);
 assert.match(result.source,/print\("bounds", 0, 0, 120, 60, "Rect"\)/);
 assert.match(result.source,/128-segment approximation/);
 assert.match(result.source,/print\("length", true, true, 2, "Path2DControlPoint"\)/);
 const {LuauState}=await import('luau-web');
 const state=await LuauState.createAsync();
 try { state.loadstring(result.source,'=path2d-trace-check',true); } finally { state.destroy(); }
});

test('Path2D snapshots data and rejects unsupported points, ranges and arbitrary tables',async()=>{
 const result=await run(`local p=Instance.new('Path2D') local pt=Path2DControlPoint.new local u=UDim2.fromOffset
local points={pt(u(0,0),u(0,0),u(1,2)),pt(u(3,0),u(-1,2),u(0,0))} p:SetControlPoints(points)
points[1]=points[2] local fetched=p:GetControlPoints() fetched[1].Position=u(900,900)
local again=p:GetControlPoints() print('copy',again[1].Position.X.Offset,again[1].Position.Y.Offset)
local ok1=pcall(function() p:SetControlPoints({points[1]}) end)
local ok2=pcall(function() p:GetPositionOnCurve(1.1) end)
local ok3=pcall(function() return pt(UDim2.fromScale(1,0),u(0,0),u(0,0)) end)
local ok4=pcall(function() p:SetControlPoints(setmetatable({}, {__index=function() error('unexpected') end})) end)
print('rejected',ok1,ok2,ok3,ok4,p:GetPositionOnCurve(0.5).X.Offset)`);
 assert.equal(result.stats.diagnostics.status,'completed');
 assert.match(result.source,/print\("copy", 0, 0\)/);
 assert.match(result.source,/print\("rejected", false, false, false, false, 1.5\)/);
});

test('cubic bounds include interior extrema rather than only endpoints',async()=>{
 const result=await run(`local p=Instance.new('Path2D') local u=UDim2.fromOffset local pt=Path2DControlPoint.new
p:SetControlPoints({pt(u(1,0),u(0,0),u(10,-4)),pt(u(1,0),u(10,-4),u(0,0))})
local b=p:GetBoundingRect() print('extrema',b.Min.X,b.Min.Y,b.Max.X,b.Max.Y)
local ok=pcall(function() pt(u(math.huge,0),u(0,0),u(0,0)) end) print('bounded',ok)`);
 assert.equal(result.stats.diagnostics.status,'completed');
 assert.match(result.source,/print\("extrema", 1, -3, 8.5, 0\)/);
 assert.match(result.source,/print\("bounded", false\)/);
});

test('trace reports computed Path2D mock results even when the script never prints them',async()=>{
 const code=`local p=Instance.new('Path2D') local u=UDim2.fromOffset local c=Path2DControlPoint.new
p:SetControlPoints({c(u(0,0),u(0,0),u(40,80)),c(u(120,0),u(-40,80),u(0,0))})
p:GetPositionOnCurve(0.5) p:GetTangentOnCurve(0.5) p:GetBoundingRect() p:GetLength()
pcall(function() p:GetPositionOnCurve(2) end)`;
 const text=await run(code);
 assert.equal(text.stats.diagnostics.status,'completed');
 assert.match(text.source,/simulated Path2D result v\d+ = UDim2\.fromOffset\(60, 60\)/);
 assert.match(text.source,/simulated Path2D result v\d+ = Vector2\.new\(120, 0\)/);
 assert.match(text.source,/simulated Path2D result v\d+ = Rect\.new\(0, 0, 120, 60\)/);
 assert.equal((text.source.match(/simulated Path2D result/g)||[]).length,4);
 const jsonResult=await dumpEnvironment(code,{runtime:'luau',timeoutMs:10000,trace:true});
 const json=JSON.parse(jsonResult.source);
 const observations=json.trace.events.filter(e=>e.type==='observation');
 assert.equal(observations.length,4);
 assert.equal(observations[0].value,'UDim2.fromOffset(60, 60)');
 const call=json.trace.events.find(e=>e.type==='call' && e.name===observations[0].name);
 assert.match(call.path,/:GetPositionOnCurve$/);
 assert.ok(call.sequence<observations[0].sequence);
});
