'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {runVmp}=require('../src/luauvmp');
const {parseCommand}=require('../src/commands');
const {analyze}=require('../src/detect');
test('commands and banners select their respective versions',()=>{
  assert.equal(parseCommand('.lph').tool.key,'lph');assert.equal(parseCommand('.mnv').tool.key,'mnv');assert.equal(parseCommand('.lur').tool.key,'luraph');
  assert.equal(analyze('-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\nreturn 1').candidates[0].family,'Luraph v14.7');
  assert.equal(analyze('-- This script was generated using the MoonVeil Obfuscator v1.4.5\nreturn 1').candidates[0].family,'MoonVeil v1.4.5');
});
test('adapter selects upstream arguments, uses private environment and returns result unchanged',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vmp-test-')),input=path.join(dir,'a.lua');fs.writeFileSync(input,'return 1');
  const old=process.env.LUNE_EXECUTABLE;process.env.LUNE_EXECUTABLE='/bin/true';
  try {
    for(const mode of ['lph','mnv']) {
      const out=path.join(dir,mode+'.luau');
      const result=await runVmp(mode,input,out,{tmpDir:dir,runProcess:async(cmd,args,opts)=>{
        assert.equal(cmd,'/usr/bin/prlimit');assert.equal(opts.cleanupProcessGroup,true);assert.equal(opts.env.DISCORD_TOKEN,undefined);
        const idx=args.indexOf('-o');const base=args[idx+1];
        if(mode==='lph'){assert.ok(args.includes('--no-lua-expert'));fs.mkdirSync(base);fs.writeFileSync(path.join(base,'program.decompiled.luau'),'return 7\n');fs.writeFileSync(path.join(base,'decompiler.json'),JSON.stringify({fallback_instructions:0,unresolved_dispatcher_conditionals:0,compile_checked:true}));}
        else fs.writeFileSync(base+'.deobf.lua','-- unhandled OP7 at 1\n');
      }});
      assert.equal(fs.readFileSync(out,'utf8'),mode==='lph'?'return 7\n':'-- unhandled OP7 at 1\n');
      assert.equal(result.reviewWarning,mode==='mnv');assert.equal(result.unresolvedInstructions,mode==='mnv'?1:0);
    }
  } finally {if(old===undefined)delete process.env.LUNE_EXECUTABLE;else process.env.LUNE_EXECUTABLE=old;fs.rmSync(dir,{recursive:true,force:true});}
});
test('upstream MoonVeil worker processes a supplied sample without executing Lua', {skip:!process.env.MOONVEIL_TEST_SAMPLE},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moonveil-test-'));try{
    const output=path.join(dir,'result.luau');const result=await runVmp('mnv',process.env.MOONVEIL_TEST_SAMPLE,output,{tmpDir:dir});
    assert.ok(result.size>0);assert.equal(result.reviewWarning,true);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('Luraph failures expose fixed categories, without leaking engine text',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vmp-diag-')),input=path.join(dir,'a.lua'),old=process.env.LUNE_EXECUTABLE, logs=[],log=console.warn;
  fs.writeFileSync(input,'return 1');process.env.LUNE_EXECUTABLE='/bin/true';console.warn=s=>logs.push(s);
  try {
    for(const [stderr,stdout,code] of [
      ['Luraph v15 wrapper detected. The v14.x loader/capture pipeline cannot process this family; private','', 'VMP_LPH_VERSION'],
      ['luraph-full failed: input is not a supported Luraph v14.x loader: private','', 'VMP_LPH_UNSUPPORTED'],
      ['private source text','[2/7] strictly capturing the parsed prototype tree\n','VMP_FAILED'],
    ]) {
      await assert.rejects(runVmp('lph',input,path.join(dir,'out.luau'),{tmpDir:dir,runProcess:async()=>{throw Object.assign(Error('exit'),{code:'ENGINE_EXIT',exitCode:1,stderr,stdout});}}),{code});
    }
    assert.deepEqual(logs,['[lph] worker failure: unsupported-v15','[lph] worker failure: unsupported-wrapper','[lph] worker failure: lph-stage-2']);
  }finally{console.warn=log;if(old===undefined)delete process.env.LUNE_EXECUTABLE;else process.env.LUNE_EXECUTABLE=old;fs.rmSync(dir,{recursive:true,force:true});}
});
