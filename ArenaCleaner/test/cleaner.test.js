import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clean} from '../src/cleaner.js';

test('renames explicit service and captured references with complete edit locations',()=>{
  const source='local v1=game:GetService("Players") -- keep v1\nlocal function f() return v1.LocalPlayer, "v1" end\nreturn f';
  const r=clean(source); assert.equal(r.ok,true);
  assert.equal(r.code,'local players=game:GetService("Players") -- keep v1\nlocal function f() return players.LocalPlayer, "v1" end\nreturn f');
  assert.equal(r.report.renamedVariables.length,1);
  assert.equal(r.report.renamedVariables[0].locations.length,2);
  assert.deepEqual(r.report.removedStatements,[]);
  for(const location of r.report.renamedVariables[0].locations) assert.equal(source.slice(location.start,location.end),'v1');
  assert.equal(r.report.confidence,'UNVERIFIED');
});
test('separate proven shadowed bindings while retaining reused variables',()=>{
  const source='local v1=game:GetService("Players")\ndo local v1=game:GetService("Teams") print(v1) end\nreturn v1';
  const r=clean(source);assert.equal(r.ok,true);assert.match(r.code,/local players=game/);assert.match(r.code,/local teams=game/);assert.match(r.code,/return players/);assert.equal(r.report.renamedVariables.length,2);
  const r2=clean('local v1=game:GetService("Players")\nv1=game:GetService("Teams")\nreturn v1');assert.equal(r2.report.renamedVariables.length,0);
});
test('name collisions, globals, table keys, strings, comments and unresolved placeholders stay intact',()=>{
  const source='local players=1\nlocal v1=game:GetService("Players")\nlocal data={v1=v1, ["v1"]=unresolved_1}\nprint(data.v1, v1) -- v1\nreturn UNKNOWN_CALL, players';
  const r=clean(source); assert.equal(r.ok,true);
  assert.match(r.code,/local players2=game/); assert.match(r.code,/\{v1=players2, \["v1"\]=unresolved_1\}/);assert.match(r.code,/data\.v1, players2\) -- v1/);
  assert.equal(r.report.confidence,'PARTIAL'); assert.equal(r.report.original.unresolvedCount,2);
});
test('generated parameters are named from a sole explicit assignment, preserving varargs and returns',()=>{
  const source='local function f(A0_2, ...) obj.WalkSpeed=A0_2 return ... end\nreturn f';
  const r=clean(source);assert.equal(r.ok,true);assert.equal(r.code,'local function f(walkSpeed, ...) obj.WalkSpeed=walkSpeed return ... end\nreturn f');
});
test('large repeated tables and guards remain unchanged',()=>{
  const source=`local v1,v2\nlocal data={${Array.from({length:201},(_,i)=>`[${i+1}]=v${i%2+1}`).join(',')}}\nif UNKNOWN_ENV then error("guard") end\nreturn data`;
  const r=clean(source);assert.equal(r.ok,true);assert.equal(r.code,source);assert.equal(r.report.original.largestTable,201);assert.equal(r.report.original.tableDetails[0].period,2);assert.equal(r.report.original.unresolvedCount,1);
});
test('no change from direct property lookup to GetService and no invented missing constants',()=>{
  const source='local v1=game.Players\nlocal v2=v1.LocalPlayer\nlocal unresolved_9\nreturn v2.Character:WaitForChild(unresolved_9)';
  const r=clean(source);assert.equal(r.ok,true);assert.match(r.code,/game\.Players/);assert.doesNotMatch(r.code,/GetService|"Humanoid"/);assert.match(r.code,/WaitForChild\(unresolved_9\)/);
});
test('unsupported syntax, unknown dialect, size and parse errors fail closed',()=>{
  assert.equal(clean('local x: number = 1',{dialect:'luau'}).ok,true);
  assert.equal(clean('::x:: goto x',{dialect:'luau'}).ok,false);
  assert.equal(clean('local x <const> = 1',{dialect:'lua54'}).ok,true);
  assert.equal(clean('if )').code,'PARSE_FAILED');
  assert.equal(clean('x'.repeat(1048577)).code,'INPUT_LIMIT');
  assert.equal(clean('return 1',{dialect:'lua53'}).ok,true);
});
test('untrusted source is parsed as data and stays present',()=>{
  const source='os.execute("touch /tmp/arena-cleaner-should-not-exist")\nloadstring("bad")()';
  const r=clean(source);assert.equal(r.ok,true);assert.equal(r.code,source);
});
test('multi-return assignments, closures, function calls and guards are not deleted or reordered',()=>{
  const source='local function f(...)\n local v1,v2 = ...\n if UNKNOWN_ENV then error("guard") end\n local function g() return v1,v2 end\n return g(), ...\nend\nreturn f';
  const r=clean(source); assert.equal(r.ok,true); assert.equal(r.code,source);assert.equal(r.report.original.functions,2);assert.equal(r.report.removedStatements.length,0);
});
test('does not infer table repetition for expressions with side effects or nonsequential keys',()=>{
  const r=clean('local a={f(),f(),f(),f()}\nlocal b={[1]=x,[3]=x}\nreturn a,b');
  assert.equal(r.ok,true); assert.equal(r.report.original.tableDetails[0].period,null);assert.equal(r.report.original.tableDetails[1].sequential,false);
});
