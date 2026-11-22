import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanPsuLua52} from '../src/psu-lua52.js';
import {readablePsuLua52} from '../src/psu-readable52.js';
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
