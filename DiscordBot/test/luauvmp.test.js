'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {runVmp}=require('../src/moonveil-v1/luauvmp');
const {parseCommand}=require('../src/commands');
const {analyze}=require('../src/detect');
test('MoonVeil command and detection remain available',()=>{
  assert.equal(parseCommand('.mnv').tool.key,'mnv');
  assert.equal(parseCommand('.lph').tool.key,'luraph');assert.equal(parseCommand('.lur'),null);
  assert.equal(analyze('-- This script was generated using the MoonVeil Obfuscator v1.4.5\nreturn 1').candidates[0].family,'MoonVeil v1.4.5');
});
test('.mnv runs the vendored upstream deobfuscator and nothing else',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vmp-test-')),input=path.join(dir,'a.lua');
  fs.writeFileSync(input,'return 1');
  const cli=path.join(dir,'MoonVeil');fs.writeFileSync(cli,'#!/bin/sh\nexit 0\n',{mode:0o755});
  const luau=path.join(dir,'luau');fs.writeFileSync(luau,'#!/bin/sh\nexit 0\n',{mode:0o755});
  try {
    const out=path.join(dir,'out.luau');
    const result=await runVmp('mnv',input,out,{tmpDir:dir,
      env:{MOONVEIL_CS_ENABLED:'1',MOONVEIL_EXECUTABLE:cli,LUAU_BIN:luau},
      runProcess:async(cmd,args,opts)=>{
        assert.equal(cmd,'/usr/bin/prlimit');assert.equal(opts.cleanupProcessGroup,true);
        assert.equal(opts.env.DISCORD_TOKEN,undefined);
        // The scratch directory is this run's own, and the CLI is the upstream one.
        assert.ok(opts.env.MOONVEIL_WORKDIR.startsWith(opts.env.HOME));
        fs.writeFileSync(args[args.length-1],'print("recovered")\n');
      }});
    assert.equal(result.engine,'moonveil-runtime');
    assert.equal(result.runtimeEngine,true);
    assert.equal(result.reviewWarning,true);
    // No static worker fields: a partial lift is not a MoonVeil result.
    assert.equal(result.unmappedInstructions,undefined);
    assert.equal(fs.readFileSync(out,'utf8'),'print("recovered")\n');
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
test('an unavailable deobfuscator names the missing piece instead of lifting anything',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vmp-test-'));
  try {
    const input=path.join(dir,'a.lua');fs.writeFileSync(input,'return 1');
    const disabled=await runVmp('mnv',input,path.join(dir,'a.out'),{env:{}}).catch(error=>error);
    assert.equal(disabled.code,'MNV_RUNTIME_DISABLED');assert.equal(disabled.detail,'disabled');
    const cli=path.join(dir,'MoonVeil');fs.writeFileSync(cli,'#!/bin/sh\nexit 0\n',{mode:0o755});
    const noLuau=await runVmp('mnv',input,path.join(dir,'b.out'),{env:{MOONVEIL_CS_ENABLED:'1',MOONVEIL_EXECUTABLE:cli}}).catch(error=>error);
    assert.equal(noLuau.code,'MNV_RUNTIME_UNAVAILABLE');assert.equal(noLuau.detail,'no-luau');
    assert.equal(fs.existsSync(path.join(dir,'a.out')),false);
    assert.equal(fs.existsSync(path.join(dir,'b.out')),false);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
test('another mode cannot borrow the MoonVeil adapter',async()=>{
  await assert.rejects(runVmp('lph','/tmp/a','/tmp/b'),{code:'VMP_FAILED'});
});
test('MoonVeil worker processes a supplied sample when one is provided',{skip:!process.env.MOONVEIL_TEST_SAMPLE},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moonveil-test-'));try{
    const result=await runVmp('mnv',process.env.MOONVEIL_TEST_SAMPLE,path.join(dir,'result.luau'),{tmpDir:dir});
    assert.ok(result.size>0);assert.equal(result.reviewWarning,true);assert.equal(result.runtimeEngine,true);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
