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

test('.gof is a dedicated command with the normal attachment/URL interface',()=>{
  const parsed=parseCommand('.gof https://example.org/script.lua');
  assert.equal(parsed.tool.key,'goofy'); assert.equal(parsed.remainder,'https://example.org/script.lua');
  assert.equal(parseCommand('.goofy'),null);
});

test('Goofy v11 real samples are reconstructed; unsupported input is not attached', {skip:!available,timeout:40000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const name of ['obfuscated (13).txt','obfuscated (19).lua']) {
    const input=path.join(root,'GoofyScrator/results/v11-validated',name), output=path.join(dir,'out.lua');
    const result=await runTool('goofy',input,output,{timeoutMs:25000});
    assert.ok(result.goofyReport.functions>0);assert.ok(result.goofyReport.instructions>0);
    assert.ok(fs.readFileSync(output,'utf8').includes('function'));
  }
  const input=path.join(dir,'bad.lua'),output=path.join(dir,'out.lua');fs.writeFileSync(input,'print("unsupported")');
  await assert.rejects(runTool('goofy',input,output,{timeoutMs:15000}),{code:'GOOFY_FAILED'});
  assert.equal(fs.existsSync(output),false);
});

test('Goofy sandbox blocks sockets and filesystem outside the job', {skip:!available,timeout:15000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-sandbox-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,'engine'));fs.mkdirSync(path.join(dir,'tmp'));
  fs.writeFileSync(path.join(dir,'engine/deobf.py'),`import os, socket\ntry:\n open('/etc/passwd').read(); print('FS_BAD')\nexcept OSError: print('FS_DENIED')\ntry:\n socket.socket(); print('NET_BAD')\nexcept OSError: print('NET_DENIED')\nprint('SECRET_SET' if os.environ.get('DISCORD_TOKEN') else 'SECRET_ABSENT')\n`);
  const result=await runProcess('/usr/bin/python3.11',[path.join(root,'DiscordBot/src/goofy-sandbox.py'),dir],{env:{PATH:'/usr/bin:/bin',DISCORD_TOKEN:'canary'},timeoutMs:10000});
  assert.match(result.stderr,/GOOFY_SANDBOX_READY/);assert.match(result.stdout,/FS_DENIED/);assert.match(result.stdout,/NET_DENIED/);assert.match(result.stdout,/SECRET_ABSENT/);
  assert.doesNotMatch(result.stdout,/FS_BAD|NET_BAD|SECRET_SET/);
});
