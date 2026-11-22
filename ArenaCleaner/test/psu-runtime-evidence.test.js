import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyPsuRuntimeEvidence} from '../src/psu-runtime-evidence.js';
const events=[{type:'call',path:'Instance.new',args:'"ScreenGui"'},{type:'call',path:'game:GetService',args:'"Players"'}];
test('counts an exact register sequence without emitting logs and labels a matching single-write local',()=>{
 const source='local L0_1,L1_1\nL0_1=Instance\nL0_1=L0_1.new\nL1_1="ScreenGui"\nL0_1=L0_1(L1_1)\nlocal v1=game:GetService("Players")\nreturn L0_1,v1\n';
 const r=applyPsuRuntimeEvidence(source,'lua51',events);assert.equal(r.ok,true);assert.deepEqual(r.summary,{renamed:1,annotated:1,observations:2});
 assert.match(r.code,/L0_1=L0_1\(L1_1\)/);assert.doesNotMatch(r.code,/simulated observation|Runtime observations/);
 assert.match(r.code,/local playersService=game:GetService\("Players"\)/);assert.match(r.code,/return L0_1,playersService/);
});
test('does not guess a name without exact evidence, with shadowing, reuse or multiple returns',()=>{
 const sources=[
  'local v1=game:GetService("Lighting")\nreturn v1',
  'local Instance=other\nlocal v1=Instance.new("ScreenGui")\nreturn v1',
  'local game=other\nlocal v1=game:GetService("Players")\nreturn v1',
  'local v1=game:GetService("Players")\nv1=other\nreturn v1',
  'local v1,v2=game:GetService("Players")\nreturn v1,v2',
  'local v1=game:GetService(name)\nreturn v1',
 ];
 for(const source of sources){const r=applyPsuRuntimeEvidence(source,'lua51',events);assert.equal(r.ok,true);assert.equal(r.summary.renamed,0,source);}
});
test('scope, captures, labels and name collisions remain valid',()=>{
 const s='local playersService=0\nlocal v1=game:GetService("Players")\nlocal f=function() return v1 end\n::again::\nif false then goto again end\nreturn f,playersService';
 const r=applyPsuRuntimeEvidence(s,'lua52',events);assert.equal(r.ok,true);assert.equal(r.summary.renamed,1);
 assert.match(r.code,/local playersService2=game:GetService/);assert.match(r.code,/return playersService2/);assert.match(r.code,/::again::/);
});
test('never matches non-adjacent writes, untrusted paths, malicious arguments or unknown events',()=>{
 const src='local L0_1,L1_1\nL0_1=Instance\ncall()\nL0_1=L0_1.new\nL1_1="ScreenGui"\nL0_1=L0_1(L1_1)';
 const r=applyPsuRuntimeEvidence(src,'lua51',events);assert.equal(r.ok,true);assert.equal(r.summary.annotated,0);
 const n=applyPsuRuntimeEvidence('return 7','lua51',[{type:'call',path:'Instance.new',args:'"a\")\nmalicious() --"'},{type:'call',path:'v1.doSomething',args:'"Players"'}]);
 assert.equal(n.code,'return 7');assert.equal(n.summary.observations,0);
});
test('annotates only a matching straight-line saved-receiver service call',()=>{
 const src='local L1_2,L2_2,L3_2\nL1_2=game\nL2_2=L1_2\nL1_2=L1_2.GetService\nL3_2="Players"\nL1_2=L1_2(L2_2,L3_2)\nreturn L1_2';
 const r=applyPsuRuntimeEvidence(src,'lua51',events);assert.equal(r.ok,true);assert.equal(r.summary.annotated,1);assert.equal(r.code,src);assert.doesNotMatch(r.code,/simulated observation/);
 for(const altered of [src.replace('L2_2=L1_2','L2_2=other'),src.replace('L1_2(L2_2,L3_2)','L1_2(L1_2,L3_2)'),src.replace('"Players"','"Lighting"')])assert.equal(applyPsuRuntimeEvidence(altered,'lua51',events).summary.annotated,0);
});

test('role-labels an uninitialized local assigned once to an observed call, not a reused register',()=>{
 const source='local v1,v2\nv1=Instance.new("ScreenGui")\nv2=game:GetService("Players")\nreturn v1,v2';
 const r=applyPsuRuntimeEvidence(source,'lua51',events);assert.equal(r.ok,true);assert.equal(r.summary.renamed,2);
 assert.match(r.code,/local screenGuiInstance,playersService/);assert.match(r.code,/return screenGuiInstance,playersService/);
 const reused=source.replace('return v1,v2','v1=other\nreturn v1,v2');const x=applyPsuRuntimeEvidence(reused,'lua51',events);
 assert.equal(x.summary.renamed,1);assert.match(x.code,/local v1,playersService/);
 const initialized='local v1=other\nv1=Instance.new("ScreenGui")\nreturn v1';
 assert.equal(applyPsuRuntimeEvidence(initialized,'lua51',events).summary.renamed,0);
});
