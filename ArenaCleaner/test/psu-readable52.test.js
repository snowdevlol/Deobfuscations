import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanPsuLua52} from '../src/psu-lua52.js';
import {readablePsuLua52} from '../src/psu-readable52.js';
import {inlineDominatingConstants} from '../src/psu-constant52.js';
import {parse} from '../src/parser.js';
import {analyzeBindings} from '../src/binding-analyzer.js';
function run(source) {const first=cleanPsuLua52(source);assert.equal(first.ok,true);const result=readablePsuLua52(first.code);assert.equal(result.ok,true,result.code);return result.code;}
test('collapses repeated register lookup and SELF into an actual property use',()=>{
 const source=`local L0_1,L1_1,L2_1,L3_1
 L0_1 = {}
 L1_1 = game
 L1_1 = L1_1.Players
 L1_1 = L1_1.LocalPlayer
 L2_1 = L1_1
 L1_1 = L1_1.WaitForChild
 L3_1 = "PlayerGui"
 L1_1 = L1_1(L2_1, L3_1)
 L0_1.Parent = L1_1
 L1_1 = 42
 L2_1 = 0
 ::done::
 return L0_1, L1_1, L2_1`;
 const out=run(source);
 assert.match(out,/\.Parent = game\.Players\.LocalPlayer:WaitForChild\(\s*"PlayerGui"\)/);
 assert.doesNotMatch(out,/\bL\d+_\d+\b/);
 assert.match(out,/::done::/);
});
test('gives single-role registers meaningful names without claiming original names',()=>{
 const out=run('local L0_1\nL0_1=game\nL0_1=L0_1.Players\nL0_1=L0_1.LocalPlayer\n::done::\nreturn L0_1');
 assert.match(out,/local localPlayer/);assert.match(out,/localPlayer=game.Players.LocalPlayer/);
});
test('does not merge operations across labels or comment blocks',()=>{
 const out=run('local L0_1\nL0_1=game\n::label::\nL0_1=L0_1.Players\n-- preserve\nL0_1=L0_1.LocalPlayer\nreturn L0_1');
 assert.match(out,/::label::/);assert.match(out,/-- preserve/);assert.doesNotMatch(out,/game\.Players/);
});
test('keeps the alias when it is live and retains captured register assignments',()=>{
 const src='local L0_1,L1_1\nlocal function get() return L0_1 end\nL0_1=object\nL1_1=L0_1\nL0_1=L0_1.foo\nL0_1=L0_1(L1_1)\n::done::\nreturn get(),L1_1';
 const out=run(src);assert.doesNotMatch(out,/:foo\(/);assert.match(out,/=object/);assert.match(out,/\.foo/);
});
test('retains global names and avoids name collisions and variable shadowing',()=>{
 const out=run('local value1=3\nlocal L0_1=7\ndo local L0_1=8; value1=value1+L0_1 end\n::done::\nreturn value1,L0_1,L4_1');
 assert.match(out,/return value1,\s*value\d+,L4_1/);assert.doesNotMatch(out,/local L0_1/);
});

test('splits a final Instance lifetime into a descriptive local and preserves closures',()=>{
 const src=`local L0_1, L1_1
 L0_1 = "previous"
 print(L0_1)
 L0_1 = Instance
 L0_1 = L0_1.new
 L1_1 = "ScreenGui"
 L0_1 = L0_1(L1_1)
 local function read() return L0_1 end
 return read()`;
 const out=run(src);assert.match(out,/local screenGui\s*=\s*Instance\.new\("ScreenGui"\)/);
 assert.match(out,/function read\(\) return screenGui end/);
});
test('does not split when an earlier closure can observe the old binding',()=>{
 const src=`local L0_1
 local function read() return L0_1 end
 L0_1=Instance.new("ScreenGui")
 return read()`;
 const out=run(src);assert.doesNotMatch(out,/local screenGui\s*=/);assert.match(out,/function read\(\) return /);
});
test('does not split around goto or a subsequent write',()=>{
 for(const middle of ['::again::','L0_1=2']) {
  const src=`local L0_1\nL0_1=Instance.new("ScreenGui")\n${middle}\nreturn L0_1`;
  assert.doesNotMatch(run(src),/local screenGui\s*=/);
 }
});
test('locally shadowed Instance is not used as evidence for a role',()=>{
 const out=run('local Instance={}\nlocal L0_1\nL0_1=Instance.new("ScreenGui")\nreturn L0_1');
 assert.doesNotMatch(out,/local screenGui\s*=/);
});
test('uses a valid nonconflicting role name for acronyms and reserved words',()=>{
 const src='local L0_1,L1_1\nlocal uiCorner=0\nL0_1=Instance.new("UICorner")\nL1_1=Instance.new("End")\nreturn L0_1,L1_1,uiCorner';
 const out=run(src);assert.match(out,/local uiCorner2=/);assert.match(out,/local endInstance=/);
});
test('inlines numeric arguments and callable into a field store',()=>{
 const src=`local L0_1,L1_1,L2_1,L3_1
 local frame={}
 L0_1=Color3.fromRGB
 L1_1=225
 L2_1=202
 L3_1=85
 L0_1=L0_1(L1_1,L2_1,L3_1)
 frame.Color=L0_1
 L0_1=0
 L1_1=0
 L2_1=0
 L3_1=0
 return frame`;
 const out=run(src);assert.match(out,/frame\.Color=Color3\.fromRGB\(225,202,85\)/);
});
test('keeps argument writes that are live or captured',()=>{
 const src=`local L0_1,L1_1
 local function read() return L1_1 end
 L1_1=4
 L0_1=fn(L1_1)
 L1_1=5
 return L0_1,read()`;
 const out=run(src);assert.match(out,/=4/);assert.doesNotMatch(out,/fn\(4\)/);
});

test('inlines a property value into its use when the register is overwritten',()=>{
 const src=`local L0_1,L1_1
 local box={}
 L0_1=Enum.Font.SourceSans
 box.Font=L0_1
 L0_1=19
 box.Size=L0_1
 L0_1=0
 return box`;
 const out=run(src);assert.match(out,/box\.Font=Enum\.Font\.SourceSans/);assert.match(out,/box\.Size=19/);
});
test('inlines an adjacent local alias into a call without removing the call',()=>{
 const src=`local L0_1,L1_1
 local items={1,2}
 L0_1=table.concat
 L1_1=items
 L0_1(L1_1,",")
 L0_1=0
 L1_1=0
 return items`;
 const out=run(src);assert.match(out,/table\.concat\(items,","\)/);assert.doesNotMatch(out,/=items/);
});
test('does not inline an alias past an effectful earlier argument',()=>{
 const src=`local L0_1,L1_1
 local items={}
 L1_1=items
 L0_1(L1_1,change())
 L1_1=0
 return L0_1`;
 // Here the alias is the first argument, so change() occurs after it; safe.
 assert.match(run(src),/\(items,change\(\)\)/);
 const blocked=src.replace('L0_1(L1_1,change())','L0_1(change(),L1_1)');
 assert.doesNotMatch(run(blocked),/\(change\(\),items\)/);
});
test('reconstructs a direct method receiver without inventing arguments',()=>{
 const src=`local L0_1,L1_1
 local obj={}
 L0_1=obj
 L1_1=obj.Find
 L1_1=L1_1(L0_1,"x")
 L0_1=0
 return L1_1`;
 // The equivalent explicit receiver can also be recovered.
 const out=run(src);assert.match(out,/:Find\("x"\)/);
 const direct=`local L0_1\nlocal obj={}\nlocal target={}\nL0_1=obj\ntarget.Item=obj.Find(L0_1,"x")\nL0_1=0\nreturn target`;
 const transformed=run(direct);assert.match(transformed,/target\.Item=obj:Find\("x"\)/);assert.doesNotMatch(transformed,/=obj\n/);
});

test('puts proven numeric loop bounds in place without deleting values used by the body',()=>{
 const src=`local L0_1,L1_1,L2_1
 local limit=3
 L0_1=1
 L1_1=limit
 L2_1=1
 for i=L0_1,L1_1,L2_1 do print(i) end
 L0_1=0
 L1_1=0
 L2_1=0
 return limit`;
 const out=run(src);assert.match(out,/for i=1,limit,1 do/);
 const live=src.replace('print(i)','print(i,L0_1)');const l=run(live);assert.match(l,/for i=1,limit,1 do/);assert.match(l,/=1\s+for i=/);
});
test('loop bound snapshots remain correct when source registers change or depend on each other',()=>{
 const src=`local L0_1,L1_1
 L0_1=1
 L1_1=L0_1
 for i=L0_1,L1_1,1 do print(i) end
 L0_1=0
 L1_1=0
 return L0_1`;
 const out=run(src);assert.match(out,/=1\s+/);assert.match(out,/for i=1,/);
 const changed=`local L0_1,L1_1\nL0_1=L1_1\nL1_1=3\nfor i=1,L0_1,1 do print(i) end\nL0_1=0\nL1_1=0\nreturn L0_1`;
 const c=run(changed);assert.doesNotMatch(c,/for i=1,3,1/);
});
test('does not inline numeric-for bounds with effectful bounds or goto in the body',()=>{
 for(const loop of ['for i=L0_1,getLimit(),1 do print(i) end','for i=L0_1,3,1 do goto done end\n::done::']){
  const src=`local L0_1\nL0_1=1\n${loop}\nL0_1=0\nreturn L0_1`;
  assert.doesNotMatch(run(src),/for i=1,/);
 }
});

test('does not move a receiver snapshot past an effectful global field target',()=>{
 const src=`local L0_1
 local obj={}
 L0_1=obj
 globalTarget.Item=obj.Find(L0_1,"x")
 L0_1=0
 return obj`;
 const out=run(src);assert.doesNotMatch(out,/globalTarget\.Item=obj:Find\(/);assert.match(out,/\.Find\(/);
});

test('splits and composes a final LocalPlayer role instead of keeping a register',()=>{
 const src=`local L0_1
 L0_1=12
 print(L0_1)
 L0_1=game:GetService("Players")
 L0_1=L0_1.LocalPlayer
 return L0_1`;
 const out=run(src);assert.match(out,/local localPlayer=game:GetService\("Players"\)\.LocalPlayer/);assert.match(out,/return localPlayer/);
});
test('does not split a role visible to an earlier closure or through a goto',()=>{
 const closure=`local L0_1\nlocal function read() return L0_1 end\nL0_1=game.Players.LocalPlayer\nreturn read()`;
 assert.doesNotMatch(run(closure),/local localPlayer=/);
 const jump=`local L0_1\n::again::\nL0_1=game.Players.LocalPlayer\nreturn L0_1`;
 assert.doesNotMatch(run(jump),/local localPlayer=/);
});

test('inlines an event callback while preserving its real method and argument',()=>{
 const source=`local L0_1,L1_1,L2_1
 local event={}
 L0_1=event
 L1_1=L0_1
 L0_1=L0_1.Connect
 function L2_1(key)
   print(key)
 end
 L0_1(L1_1,L2_1)
 L0_1=0
 L1_1=0
 L2_1=0
 return event`;
 const out=run(source);assert.match(out,/event:Connect\(function\(key\)/);assert.match(out,/print\(key\)/);
 assert.doesNotMatch(out,/\.Connect\s*\n\s*function/);
});
test('keeps callback registers when their values are live or captured',()=>{
 const live=`local L0_1,L1_1,L2_1\nlocal event={}\nL0_1=event\nL1_1=L0_1\nL0_1=L0_1.Connect\nfunction L2_1() end\nL0_1(L1_1,L2_1)\nreturn L2_1`;
 assert.doesNotMatch(run(live),/:Connect\(function/);
 const captured=`local L0_1,L1_1,L2_1\nlocal event={}\nL0_1=event\nL1_1=L0_1\nL0_1=L0_1.Connect\nfunction L2_1() return L0_1 end\nL0_1(L1_1,L2_1)\nL0_1=0\nL1_1=0\nL2_1=0\nreturn event`;
 assert.doesNotMatch(run(captured),/:Connect\(function/);
});
test('folds a call result into an adjacent field without erasing the call',()=>{
 const s='local L0_1\nL0_1=getObject()\nL0_1=L0_1.Event\nreturn L0_1';
 assert.match(run(s),/getObject\(\)\.Event/);
});
test('removes generated local self-assignments and unreferenced uninitialized registers only',()=>{
 const src='local L0_1,L1_1\nL0_1=L0_1\nL1_1=L1_1\nexternal=external\nreturn 4';
 const out=run(src);assert.doesNotMatch(out,/\bL\d+_\d+\b|\bvalue\d+\b/);assert.match(out,/external=external/);
});

test('puts an immutable dominating numeric register directly into loop bounds',()=>{
 const s=`local L0_1,L1_1
 L0_1=2000
 local items={}
 items[1]='a'
 L1_1=L0_1
 for i=1,L1_1,1 do print(i) end
 L1_1=0
 return items`;
 const out=run(s);assert.match(out,/for i=1,2000,1/);assert.doesNotMatch(out,/=2000\s*\n/);
});
test('does not propagate constants across jumps, later writes, earlier reads, or captured bindings',()=>{
 for(const s of [
  'local L0_1\nL0_1=2\n::again::\nprint(L0_1)\nreturn L0_1',
  'local L0_1\nL0_1=2\nprint(L0_1)\nL0_1=3\nreturn L0_1',
  'local L0_1\nprint(L0_1)\nL0_1=2\nreturn L0_1',
  'local L0_1\nlocal function read() return L0_1 end\nL0_1=2\nreturn read()'
 ]){const parsed=parse(s,'lua52');assert.equal(parsed.ok,true);assert.equal(inlineDominatingConstants(parsed.ast,analyzeBindings(parsed.ast),s).length,0);}
});
test('keeps comments around callback declarations and preserves nested callbacks',()=>{
 const s=`local L0_1,L1_1,L2_1
 local ev={}
 L0_1=ev
 L1_1=L0_1
 L0_1=L0_1.Connect
 function L2_1(x)
   -- callback comment
   print(x)
 end
 L0_1(L1_1,L2_1)
 L0_1=0
 L1_1=0
 L2_1=0
 return ev`;
 const out=run(s);assert.match(out,/:Connect\(function/);assert.match(out,/-- callback comment/);
});

test('handles nested event callbacks in separate validated rounds',()=>{
 const s=`local L0_1,L1_1,L2_1
 local outer,inner={},{}
 L0_1=outer
 L1_1=L0_1
 L0_1=L0_1.Connect
 function L2_1()
   local L0_2,L1_2,L2_2
   L0_2=inner
   L1_2=L0_2
   L0_2=L0_2.Connect
   function L2_2(x) print(x) end
   L0_2(L1_2,L2_2)
   L0_2=0
   L1_2=0
   L2_2=0
 end
 L0_1(L1_1,L2_1)
 L0_1=0
 L1_1=0
 L2_1=0
 return outer`;
 const out=run(s);assert.equal((out.match(/:Connect\(function/g)||[]).length,2);assert.match(out,/outer:Connect\(function/);assert.match(out,/inner:Connect\(function/);
});
test('does not erase callback declaration comments between function keyword and name',()=>{
 const s=`local L0_1,L1_1,L2_1\nlocal event={}\nL0_1=event\nL1_1=L0_1\nL0_1=L0_1.Connect\nfunction -- name comment\n L2_1() end\nL0_1(L1_1,L2_1)\nL0_1=0\nL1_1=0\nL2_1=0\nreturn event`;
 const out=run(s);assert.match(out,/-- name comment/);assert.doesNotMatch(out,/:Connect\(function/);
});

test('inlines negative numeric call arguments without changing their signs',()=>{
 const s=`local L0_1,L1_1,L2_1,L3_1
 local obj={}
 L0_1=Vector3.new
 L1_1=-90
 L2_1=200
 L3_1=-90
 obj.Rotation=L0_1(L1_1,L2_1,L3_1)
 L0_1=0
 L1_1=0
 L2_1=0
 L3_1=0
 return obj`;
 const out=run(s);assert.match(out,/obj\.Rotation=Vector3\.new\(-90,200,-90\)/);
});

test('collapses block-local constructor results and field receivers when dead at branch exit',()=>{
 const s=`local L0_1,L1_1,L2_1,L3_1
 local part={}
 if enabled then
   L0_1=Vector3.new
   L1_1=0
   L2_1=-1.5
   L3_1=1
   L0_1=L0_1(L1_1,L2_1,L3_1)
   part.Position=L0_1
 end
 return part`;
 const out=run(s);assert.match(out,/part\.Position=Vector3\.new\(0,-1\.5,1\)/);assert.doesNotMatch(out,/\b(?:value\d+|L\d+_\d+)\b/);
});
test('does not treat a loop register as block-local dead when read on the next iteration',()=>{
 const s=`local L0_1
 local part={}
 while condition do
   print(L0_1)
   L0_1=compute()
   part.Value=L0_1
 end
 return part`;
 const out=run(s);assert.match(out,/print\(value\d+\)/);assert.doesNotMatch(out,/part\.Value=compute\(\)/);
});
test('does not remove a register whose value escapes its branch or is captured',()=>{
 const outside=`local L0_1\nlocal part={}\nif flag then\n L0_1=compute()\n part.Value=L0_1\nend\nreturn part,L0_1`;
 assert.doesNotMatch(run(outside),/part\.Value=compute\(\)/);
 const capture=`local L0_1\nlocal part={}\nlocal function read() return L0_1 end\nif flag then\n L0_1=compute()\n part.Value=L0_1\nend\nreturn part,read()`;
 assert.doesNotMatch(run(capture),/part\.Value=compute\(\)/);
});
test('keeps register lifetimes when a goto could skip the first write',()=>{
 const s=`local L0_1\nlocal part={}\nif flag then\n goto later\n L0_1=compute()\n ::later::\n part.Value=L0_1\nend\nreturn part`;
 assert.doesNotMatch(run(s),/part\.Value=compute\(\)/);
});
test('inlines a dead field receiver without moving the rhs ahead of it',()=>{
 const s=`local L0_1
 local obj={}
 L0_1=getObject()
 L0_1.Position=compute()
 L0_1=0
 return obj`;
 const out=run(s);assert.match(out,/getObject\(\)\.Position=compute\(\)/);
});
test('labels explicit KeyDown callback parameters and an Ex1 table role',()=>{
 const s=`local L0_1
 L0_1={}
 L0_1.Ex1=character
 local mouse={}
 mouse.KeyDown:Connect(function(A0_2)
   if A0_2=='q' then print(L0_1.Ex1) end
 end)
 return L0_1`;
 const out=run(s);assert.match(out,/local ex1Entries=\{\}/);assert.match(out,/function\(key\)/);assert.match(out,/key=='q'/);
});
test('does not label callback arguments without KeyDown evidence or with parameter writes',()=>{
 const plain='local mouse={}\nmouse.Other:Connect(function(A0_2) if A0_2=="q" then print(A0_2) end end)';
 assert.doesNotMatch(run(plain),/function\(key\)/);
 const overwritten='local mouse={}\nmouse.KeyDown:Connect(function(A0_2) A0_2="q"; if A0_2=="q" then print(A0_2) end end)';
 assert.doesNotMatch(run(overwritten),/function\(key\)/);
});

test('inlines a final event callback when a later loop cannot read its old registers',()=>{
 const s=`local L0_1,L1_1,L2_1
 local ev={} local go=false
 L0_1=ev
 L1_1=L0_1
 L0_1=L0_1.Connect
 function L2_1() end
 L0_1(L1_1,L2_1)
 while go do
   L0_1=ev
   if go then
     L1_1=L0_1
     print(L1_1)
     break
   end
 end
 return ev`;
 const out=run(s);assert.match(out,/ev:Connect\(function\(\) end\)/);
});
test('retains a callback when a later loop or one branch can read the old registers',()=>{
 const prefix=`local L0_1,L1_1,L2_1\nlocal ev={}\nL0_1=ev\nL1_1=L0_1\nL0_1=L0_1.Connect\nfunction L2_1() end\nL0_1(L1_1,L2_1)\n`;
 const condition=prefix+'while L0_1 do break end\nreturn ev';
 const branch=prefix+'if flag then L0_1=0 end\nprint(L0_1)\nreturn ev';
 const conditionalLoop=prefix+'while flag do if flag2 then L1_1=0 end print(L1_1) break end\nreturn ev';
 for(const source of [condition,branch,conditionalLoop])assert.doesNotMatch(run(source),/ev:Connect\(function/);
});
test('folds generic iterator register setup without inventing method arguments',()=>{
 const source=`local L0_1,L1_1,L2_1
 local entries={}
 L0_1=next
 L1_1=entries
 L2_1=nil
 for key,item in L0_1,L1_1,L2_1 do print(key,item) end
 L0_1=0
 L1_1=0
 L2_1=0
 return entries`;
 const out=run(source);assert.match(out,/for key,item in next,entries,nil do/);
});
test('keeps generic iterator snapshots when used in or after the loop, or dependent on each other',()=>{
 const prefix=`local L0_1,L1_1,L2_1\nlocal entries={}\nL0_1=next\nL1_1=entries\nL2_1=nil\n`;
 const variants=[
 `for key,item in L0_1,L1_1,L2_1 do print(L1_1) end\nL0_1=0\nL1_1=0\nL2_1=0`,
 `for key,item in L0_1,L1_1,L2_1 do print(item) end\nprint(L1_1)\nL0_1=0\nL1_1=0\nL2_1=0`,
 ];
 for(const tail of variants)assert.doesNotMatch(run(prefix+tail),/in next,entries,nil/);
});
test('preserves comments and avoids crossing goto when simplifying field receivers',()=>{
 const commented=`local L0_1\nlocal object={}\nL0_1=object -- receiver comment\nL0_1.Value=call()\nL0_1=0\nreturn object`;
 const out=run(commented);assert.match(out,/-- receiver comment/);assert.doesNotMatch(out,/object\.Value=call\(\)/);
 const jump=`local L0_1\nlocal object={}\nif flag then\n goto use\n L0_1=object\n ::use::\n L0_1.Value=call()\nend\nreturn object`;
 assert.doesNotMatch(run(jump),/object\.Value=call\(\)/);
});
test('retains literal setup when the old value can be read on loop re-entry',()=>{
 const source=`local L0_1\nlocal flag=true\nwhile flag do\n print(L0_1)\n L0_1=7\n consume(L0_1)\n flag=false\nend`;
 const out=run(source);assert.match(out,/=7/);assert.match(out,/print\(value\d+\)/);
});

test('inlines explicit string snapshots into numeric stores without eliminating the dynamic pool',()=>{
 const source=`local L0_1,L1_1,L2_1
 L0_1={}
 L1_1='alpha'
 L2_1='beta'
 L0_1[1]=L1_1
 L0_1[2]=L2_1
 L1_1='later'
 L2_1='last'
 return L0_1[math.random(1,#L0_1)],L1_1,L2_1`;
 const out=run(source);assert.match(out,/\[1\]='alpha'/);assert.match(out,/\[2\]='beta'/);assert.match(out,/math\.random\(1,#/);
 assert.match(out,/='later'/);assert.match(out,/='last'/);
});
test('string table stores keep captured values, comments, and barriers',async()=>{
 const {inlineStringTableStores}=await import('../src/psu-string-stores52.js');
 const source=`local L0_1,L1_1
 local tbl={}
 local function mutate() L0_1='changed' end
 L0_1='first'
 L1_1='second'
 tbl[1]=L1_1 -- keep this comment
 tbl[2]=L0_1
 ::barrier::
 tbl[3]=L1_1
 return tbl,mutate`;
 const p=parse(source,'lua52');assert.equal(p.ok,true);const edits=inlineStringTableStores(p.ast,analyzeBindings(p.ast),source);
 assert.deepEqual(edits.map(x=>source.slice(x.start,x.end)),['L1_1']);assert.equal(edits[0].text,"'second'");
 const out=run(source);assert.match(out,/-- keep this comment/);assert.match(out,/\[2\]\s*=\s*value\d+/);
});
test('string facts do not survive calls, multi-assignment, branches, or labels',async()=>{
 const {inlineStringTableStores}=await import('../src/psu-string-stores52.js');
 for(const barrier of ['touch()', 'L0_1,L1_1="new","new"','if flag then touch() end','::label::']){
  const source=`local L0_1,L1_1\nlocal tbl={}\nL0_1='old'\n${barrier}\ntbl[1]=L0_1\nreturn tbl`;
  const p=parse(source,'lua52');assert.equal(p.ok,true);assert.equal(inlineStringTableStores(p.ast,analyzeBindings(p.ast),source).length,0,barrier);
 }
});
test('folds call results into a stable local table index but retains changing bases',()=>{
 const source=`local L0_1\nlocal pool={'a','b'}\nL0_1=choose()\nL0_1=pool[L0_1]\nreturn L0_1`;
 assert.match(run(source),/pool\[choose\(\)\]/);
 const captured=`local L0_1\nlocal pool={'a','b'}\nlocal function choose() pool={'c'};return 1 end\nL0_1=choose()\nL0_1=pool[L0_1]\nreturn L0_1`;
 assert.doesNotMatch(run(captured),/pool\[choose\(\)\]/);
 const global=`local L0_1\nL0_1=choose()\nL0_1=pool[L0_1]\nreturn L0_1`;
 assert.doesNotMatch(run(global),/pool\[choose\(\)\]/);
});

test('does not split a register lifetime if its initializer creates a closure over that register',()=>{
 const source=`local L0_1
 local saved
 local function factory(cb) saved=cb;return {WaitForChild=function() return 'new' end} end
 L0_1=factory(function() return L0_1 end):WaitForChild("Child")
 return saved(),L0_1`;
 const out=run(source);assert.doesNotMatch(out,/local child\s*=/);assert.match(out,/function\(\) return (?:value\d+|child) end/);
});
test('names final explicit Instance constructor lifetimes with parent or other arguments',()=>{
 const source=`local L0_1,L1_1
 local parent={}
 L0_1=Instance.new
 L0_1=L0_1("Attachment",parent)
 L1_1=Instance.new
 L1_1=L1_1("AlignPosition",parent,42)
 L0_1.Name='one'
 L1_1.Name='two'
 return L0_1,L1_1`;
 const out=run(source);assert.match(out,/local attachment=Instance\.new\("Attachment",parent\)/);assert.match(out,/local alignPosition=Instance\.new\("AlignPosition",parent,42\)/);
});
test('keeps constructor initializer closures referring to the original register',()=>{
 const source=`local L0_1
 L0_1=Instance.new("Part",function() return L0_1 end)
 return L0_1`;
 assert.doesNotMatch(run(source),/local part\s*=/);
});
