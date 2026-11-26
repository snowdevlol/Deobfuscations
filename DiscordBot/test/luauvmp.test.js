'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {runVmp}=require('../src/luauvmp');
const {parseCommand}=require('../src/commands');
const {analyze}=require('../src/detect');
test('MoonVeil command and detection remain available',()=>{
  assert.equal(parseCommand('.mnv').tool.key,'mnv');
  assert.equal(parseCommand('.lph').tool.key,'luraph');assert.equal(parseCommand('.lur'),null);
  assert.equal(analyze('-- This script was generated using the MoonVeil Obfuscator v1.4.5\nreturn 1').candidates[0].family,'MoonVeil v1.4.5');
});
test('MoonVeil adapter marks incomplete output and isolates process environment',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vmp-test-')),input=path.join(dir,'a.lua');fs.writeFileSync(input,'return 1');
  try {
    const out=path.join(dir,'out.luau');
    const result=await runVmp('mnv',input,out,{tmpDir:dir,runProcess:async(cmd,args,opts)=>{
      assert.equal(cmd,'/usr/bin/prlimit');assert.equal(opts.cleanupProcessGroup,true);assert.equal(opts.env.DISCORD_TOKEN,undefined);
      const base=args[args.indexOf('-o')+1];
      fs.writeFileSync(base+'.deobf.lua','-- unhandled OP7 at 1\n-- unhandled DECSTR at 2\n');
      fs.writeFileSync(base+'.diagnostics.json',JSON.stringify({instructions:100,unmapped:42,unresolved_decryptions:2}));
    }});
    assert.equal(result.reviewWarning,true);assert.equal(result.unhandledComments,2);assert.equal(result.unmappedInstructions,42);assert.equal(result.unresolvedDecryptions,2);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
test('MoonVeil worker processes a supplied sample without executing Lua',{skip:!process.env.MOONVEIL_TEST_SAMPLE},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moonveil-test-'));try{
    const result=await runVmp('mnv',process.env.MOONVEIL_TEST_SAMPLE,path.join(dir,'result.luau'),{tmpDir:dir});
    assert.ok(result.size>0);assert.equal(result.reviewWarning,true);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
