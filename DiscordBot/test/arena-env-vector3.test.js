'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {dumpEnvironment}=require('../src/dumper');

test('Luau simulated Vector3 provides magnitude, unit, dot and cross without claiming Roblox identity', async()=>{
 const src=`local v: any=Vector3.new(3,4,12)
local unit=v.Unit
local a=Vector3.new(1,2,3) local b=Vector3.new(4,5,6)
local c=a:Cross(b)
print('magnitude',v.Magnitude)
print('unit',math.abs(unit.X-3/13)<1e-12,math.abs(unit.Y-4/13)<1e-12,math.abs(unit.Z-12/13)<1e-12,math.abs(unit:Dot(unit)-1)<1e-12)
print('math',a:Dot(b),c.X,c.Y,c.Z,typeof(c),type(c))
local ok=pcall(function() return a:Dot({}) end) print('invalid',ok)
local zero=Vector3.new().Unit print('zero',zero.X~=zero.X,zero.Y~=zero.Y,zero.Z~=zero.Z)`;
 const r=await dumpEnvironment(src,{timeoutMs:10000});
 assert.equal(r.recoveredFrom,'luau-logger');
 assert.equal(r.stats.diagnostics.status,'completed');
 assert.match(r.source,/print\("magnitude", 13\)/);
 assert.match(r.source,/print\("unit", true, true, true, true\)/);
 assert.match(r.source,/print\("math", 32, -3, 6, -3, "Vector3", "table"\)/);
 assert.match(r.source,/print\("invalid", false\)/);
 assert.match(r.source,/print\("zero", true, true, true\)/);
});

test('Vector3 pure calculations retain numeric and simulated return values', async()=>{
 const r=await dumpEnvironment(`local a=Vector3.new(-1,0,2) local b=Vector3.new(0,3,0)
print(a:Dot(b),a:Cross(b));return a:Cross(b).Y`,{runtime:'luau',trace:true,timeoutMs:10000});
 const data=JSON.parse(r.source);
 assert.equal(data.diagnostics.status,'completed');
 assert.ok(data.trace.events.some(e=>e.type==='invoke' && e.args==='0, Vector3.new(-6, 0, -3)'));
 assert.ok(data.trace.events.some(e=>e.type==='return' && e.values==='0'));
});

test('compatibility mode labels selected mocks userdata and root IsA is bounded',async()=>{
 const s=`local v: any=Vector3.new(3,4,12)
print('types',type(game),type(workspace),type(v),typeof(game),typeof(workspace),typeof(v),type({}))
print('roots',game:IsA('DataModel'),game:IsA('Workspace'),workspace:IsA('Workspace'),workspace:IsA('DataModel'),workspace:IsA('Model'))
print('native type metadata', debug.info(type,'s'))`;
 const a=await dumpEnvironment(s,{compat:true,timeoutMs:10000});
 assert.match(a.source,/COMPAT: type\(\) reports selected simulated objects/);
 assert.match(a.source,/print\("types", "userdata", "userdata", "userdata", "Instance", "Instance", "Vector3", "table"\)/);
 assert.match(a.source,/print\("roots", true, false, true, false, true\)/);
 assert.match(a.source,/print\("native type metadata", "\[C\]"\)/);
 const b=await dumpEnvironment(s,{runtime:'luau',timeoutMs:10000});
 assert.match(b.source,/print\("types", "table", "table", "table", "Instance", "Instance", "Vector3", "table"\)/);
 assert.doesNotMatch(b.source,/Arena Env COMPAT/);
});

test('Luau CFrame methods answer from the receiver CFrame, not the method proxy',async()=>{
 // Regression: the method block used to test the method proxy's own info, so
 // every CFrame method (Inverse, Lerp, PointTo*, GetComponents, ...) fell
 // through to the generic simulated-return path and produced an opaque proxy.
 const source=`local pi=math.pi
local c=CFrame.new(1,2,3)
local i=c:Inverse()
print('inverse',i.X,i.Y,i.Z,i.ClassName)
local pose=CFrame.new(10,20,30)*CFrame.Angles(0,pi/2,0)
local w=pose:PointToWorldSpace(Vector3.new(0,0,0))
local o=pose:PointToObjectSpace(Vector3.new(10,20,30))
print('points',w.X,w.Y,w.Z,o.X,o.Y,o.Z)
local l=CFrame.new(0,0,0):Lerp(CFrame.new(10,20,30),0.5)
print('lerp',l.X,l.Y,l.Z)
print('euler',math.abs(pose:ToEulerAnglesXYZ())<1e-10)
print('components',pose:GetComponents())
local obj=pose:ToObjectSpace(CFrame.new(10,20,30))
print('space',obj.X,obj.Y,obj.Z)
local prop=pcall(function() return pose:LookVector() end)
print('property-call',prop)`;
 const r=await dumpEnvironment(source,{runtime:'luau',timeoutMs:10000});
 assert.equal(r.stats.diagnostics.status,'completed');
 assert.match(r.source,/print\("inverse", -1, -2, -3, "CFrame"\)/);
 assert.match(r.source,/print\("points", 10, 20, 30, 0, 0, 0\)/);
 assert.match(r.source,/print\("lerp", 5, 10, 15\)/);
 assert.match(r.source,/print\("euler", true\)/);
 assert.match(r.source,/print\("components", 10, 20, 30,/);
 assert.match(r.source,/print\("space", 0, 0, 0\)/);
});

test('legacy CFrame methods and pose transforms are modelled, not opaque',async()=>{
 const source=`local pi=math.pi
local c=CFrame.new(1,2,3)
local i=c:Inverse()
print('inverse',i.X,i.Y,i.Z)
local pose=CFrame.new(10,20,30)*CFrame.Angles(0,pi/2,0)
print('points',pose:PointToWorldSpace(Vector3.new(0,0,0)).X,pose:PointToObjectSpace(Vector3.new(10,20,30)).Z)
local l=CFrame.new(0,0,0):Lerp(CFrame.new(10,20,30),0.5)
print('lerp',l.X,l.Y,l.Z)
print('components',pose:GetComponents())
local ex,ey,ez=pose:ToEulerAnglesXYZ()
print('euler-y',math.abs(ey-pi/2)<1e-10)`;
 const r=await dumpEnvironment(source,{runtime:'legacy',timeoutMs:10000});
 assert.match(r.source,/print\("inverse", -1, -2, -3\)/);
 assert.match(r.source,/print\("points", 10, 0\)/);
 assert.match(r.source,/print\("lerp", 5, 10, 15\)/);
 assert.match(r.source,/print\("components", 10, 20, 30,/);
 assert.match(r.source,/print\("euler-y", true\)/);
});

test('Luau rotation-only CFrame mock rotates Vector3 and computes UpVector',async()=>{
 const source=`local pi=math.pi
local x=CFrame.fromEulerAnglesXYZ(pi/2,0,0)
local z=CFrame.fromEulerAnglesXYZ(0,0,pi/2)
local r=z*Vector3.new(1,2,3)
local u=x.UpVector
print('rotation',math.abs(r.X+2)<1e-10,math.abs(r.Y-1)<1e-10,r.Z,math.abs(u.X)<1e-10,math.abs(u.Y)<1e-10,math.abs(u.Z-1)<1e-10,typeof(x))
local invalid=pcall(function() return x*{} end) print('invalid',invalid)
local identity=CFrame.Angles(0,0,0)*Vector3.new(3,4,5)
print('identity',identity.X,identity.Y,identity.Z)
local combined=CFrame.Angles(pi/2,pi/2,0)*Vector3.new(1,2,3)
print('combined',math.abs(combined.X-3)<1e-10,math.abs(combined.Y-1)<1e-10,math.abs(combined.Z-2)<1e-10)`;
 const r=await dumpEnvironment(source,{runtime:'luau',timeoutMs:10000});
 assert.equal(r.stats.diagnostics.status,'completed');
 assert.match(r.source,/print\("rotation", true, true, 3, true, true, true, "CFrame"\)/);
 assert.match(r.source,/print\("invalid", false\)/);
 assert.match(r.source,/print\("identity", 3, 4, 5\)/);
 assert.match(r.source,/print\("combined", true, true, true\)/);
});
