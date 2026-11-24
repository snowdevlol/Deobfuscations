'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),luaparse=require('luaparse');
const {cleanIronBrewSource}=require('../src/ironbrew2-cleaner');
const root=path.resolve(__dirname,'../..');
for(const [env,digest] of [
  ['IB2_USER_00E','b5c7e4a80cd5806b57f508b3b4a6bdad81d7a68a152e99b94b2c310b1f9247c0'],
  ['IB2_USER_08F8','6c263f353b66d2c7fc80f10c0e7feef41a1a70d7589dd02dac933059b7890f7f'],
]) test(`clean ${env} statically without running it`,{skip:!process.env[env]},async()=>{
  const raw=fs.readFileSync(process.env[env]);assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),digest);
  const result=await cleanIronBrewSource(raw,root);assert.ok(result);assert.ok(result.changes>0);
  const code=result.data.toString('latin1');assert.doesNotThrow(()=>luaparse.parse(code,{luaVersion:'5.2',scope:true}));
  assert.ok((code.match(/\bL\d+_\d+\b/g)||[]).length<(raw.toString('latin1').match(/\bL\d+_\d+\b/g)||[]).length);
});
