'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {parseCommand}=require('../src/commands');
const {runTool}=require('../src/tools');
const {runProcess}=require('../src/process-runner');
const root=path.resolve(__dirname,'../..');
const deps=process.env.GOOFY_DEPS || path.join(root,'GoofyScrator/.bot-deps');
const available=process.platform==='linux' && fs.existsSync('/usr/bin/python3.11') && fs.existsSync(path.join(deps,'lupa'));

test('.gof is a dedicated Goofy reconstruction command with the normal attachment/URL interface',()=>{
  const parsed=parseCommand('.gof https://example.org/script.lua');
  assert.equal(parsed.tool.key,'goofy'); assert.equal(parsed.tool.outputExtension,'.lua'); assert.equal(parsed.remainder,'https://example.org/script.lua');
  assert.equal(parseCommand('.goofy'),null);
});

test('Goofy v11 real samples are reconstructed; unsupported input is not attached', {skip:!available,timeout:40000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const name of ['obfuscated (13).txt','obfuscated (19).lua']) {
    const input=path.join(root,'GoofyScrator/results/v11-validated',name), output=path.join(dir,'out.lua');
    const result=await runTool('goofy',input,output,{timeoutMs:25000});
    assert.ok(result.goofyReport.functions>0);assert.ok(result.goofyReport.instructions>0);
    const raw=fs.readFileSync(output,'utf8');
    assert.equal(raw,fs.readFileSync(path.join(root,'GoofyScrator/results/v11-validated',name.replace(/\.(txt|lua)$/,'.deobfuscated.lua')),'utf8'));
    assert.ok(result.goofyReadableCandidate);
    const candidate=fs.readFileSync(result.goofyReadableCandidate.outputPath,'utf8');
    assert.match(candidate,/UNVERIFIED GOOFY READING CANDIDATE/);
    assert.match(candidate,/guard bundle.*removed/);
    assert.doesNotMatch(candidate,/task\.defer|debug\.traceback/);
  }
  const input=path.join(dir,'bad.lua'),output=path.join(dir,'out.lua');fs.writeFileSync(input,'print("unsupported")');
  await assert.rejects(runTool('goofy',input,output,{timeoutMs:15000}),{code:'GOOFY_FAILED'});
  assert.equal(fs.existsSync(output),false);
});

test('non-ASCII comments on supported v11 inputs still fall back to v11', {skip:!available,timeout:30000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-utf8-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const source=fs.readFileSync(path.join(root,'GoofyScrator/results/v11-validated/obfuscated (13).txt'),'utf8');
  const input=path.join(dir,'input.lua'),output=path.join(dir,'output.lua');
  fs.writeFileSync(input,source+'\n-- تعليق\n');
  const result=await runTool('goofy',input,output,{timeoutMs:25000,skipGoofyDecompiler:true});
  assert.ok(result.goofyReport.functions>0);assert.equal(result.partialAnalysis,undefined);
  assert.equal(fs.readFileSync(output,'utf8'),fs.readFileSync(path.join(root,'GoofyScrator/results/v11-validated/obfuscated (13).deobfuscated.lua'),'utf8'));
});

test('a guardless reading candidate can behave differently when a Roblox guard fails', {skip:!available,timeout:15000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-differential-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const original=path.join(root,'GoofyScrator/results/v11-validated/obfuscated (13).deobfuscated.lua');
  const candidate=path.join(dir,'candidate.lua');
  fs.writeFileSync(candidate,require('../../Decompliers/Goofy/bot-adapter').transform(fs.readFileSync(original,'utf8')).source);
  // Only the trusted checked-in sample is evaluated in the project's Lua mock.
  const python=`from pathlib import Path\nfrom test_deobf import execute,MOCK\nimport sys\na,b=(Path(x).read_text() for x in sys.argv[1:])\nmock=MOCK+"\\nenv.workspace={CurrentCamera={CFrame={Inverse=function() error('camera failure',0) end}}}"\nx,y=execute(a,mock,with_arity=True),execute(b,mock,with_arity=True)\nassert x != y\nprint('different')\n`;
  const result=await runProcess('/usr/bin/python3.11',['-c',python,original,candidate],{cwd:path.join(root,'GoofyScrator'),env:{PATH:'/usr/bin:/bin',PYTHONPATH:deps,PYTHONDONTWRITEBYTECODE:'1'},timeoutMs:12000});
  assert.match(result.stdout,/different/);
});

test('Goofy sandbox blocks sockets and filesystem outside the job', {skip:!available,timeout:15000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-sandbox-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,'engine'));fs.mkdirSync(path.join(dir,'tmp'));
  fs.writeFileSync(path.join(dir,'engine/deobf.py'),`import os, socket\ntry:\n open('/etc/passwd').read(); print('FS_BAD')\nexcept OSError: print('FS_DENIED')\ntry:\n socket.socket(); print('NET_BAD')\nexcept OSError: print('NET_DENIED')\nprint('SECRET_SET' if os.environ.get('DISCORD_TOKEN') else 'SECRET_ABSENT')\n`);
  const result=await runProcess('/usr/bin/python3.11',[path.join(root,'DiscordBot/src/goofy-sandbox.py'),dir],{env:{PATH:'/usr/bin:/bin',DISCORD_TOKEN:'canary'},timeoutMs:10000});
  assert.match(result.stderr,/GOOFY_SANDBOX_READY/);assert.match(result.stdout,/FS_DENIED/);assert.match(result.stdout,/NET_DENIED/);assert.match(result.stdout,/SECRET_ABSENT/);
  assert.doesNotMatch(result.stdout,/FS_BAD|NET_BAD|SECRET_SET/);
});

test('Goofy v13 sandbox mode invokes only the synthetic inspection entrypoint', {skip:process.platform!=='linux'||!fs.existsSync('/usr/bin/python3.11')||process.getuid?.()===0,timeout:15000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-v13-sandbox-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,'engine','v13.3'),{recursive:true});fs.mkdirSync(path.join(dir,'tmp'));
  fs.writeFileSync(path.join(dir,'input.lua'),'synthetic input');
  fs.writeFileSync(path.join(dir,'engine','v13.3','inspect_v13.py'),`print('{"status":"inspection_only_not_deobfuscated"}')\n`);
  const result=await runProcess('/usr/bin/python3.11',[path.join(root,'DiscordBot/src/goofy-sandbox.py'),dir,'inspect-v13'],{env:{PATH:'/usr/bin:/bin',DISCORD_TOKEN:'canary'},timeoutMs:10000});
  assert.match(result.stderr,/GOOFY_SANDBOX_READY/);assert.equal(result.stdout.trim(),' {"status":"inspection_only_not_deobfuscated"}'.trim());
  assert.doesNotMatch(result.stdout,/DISCORD_TOKEN|canary/);
});
