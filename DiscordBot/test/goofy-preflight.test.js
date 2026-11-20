'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {runProcess}=require('../src/process-runner');
const root=path.resolve(__dirname,'../..');
const deps=process.env.GOOFY_DEPS || path.join(root,'GoofyScrator/.bot-deps');
const available=process.platform==='linux' && process.getuid?.()!==0 && fs.existsSync('/usr/bin/python3.11') && fs.existsSync(path.join(deps,'luaparser'));

test('sandboxed v11 preflight rejects unknown shapes before the engine starts', {skip:!available,timeout:30000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-preflight-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,'engine'));fs.mkdirSync(path.join(dir,'tmp'));
  fs.cpSync(deps,path.join(dir,'deps'),{recursive:true});
  for (const name of ['bot_v11.py','lua_parse.py','v11_codecs.py','v11_final_static.py','v11_final_lift.py','v11_final_candidate.py']) fs.copyFileSync(path.join(root,'GoofyScrator',name),path.join(dir,'engine',name));
  fs.writeFileSync(path.join(dir,'engine/deobf.py'),"from pathlib import Path\nPath('engine-ran').write_text('bad')\n");
  const sandbox=path.join(root,'DiscordBot/src/goofy-sandbox.py');
  const inputs = [Buffer.from('print(1)'), Buffer.from('return ("x"):gsub(".", function() end)'), Buffer.alloc(1024*1024+1, 120)];
  if (process.env.GOOFY_UNSUPPORTED_SAMPLE) inputs.push(fs.readFileSync(process.env.GOOFY_UNSUPPORTED_SAMPLE));
  for(const source of inputs) {
    fs.writeFileSync(path.join(dir,'input.lua'),source);
    await assert.rejects(runProcess('/usr/bin/python3.11',[sandbox,dir],{env:{PATH:'/usr/bin:/bin'},timeoutMs:15000}));
    assert.equal(fs.existsSync(path.join(dir,'engine-ran')),false);
  }
});


test('new IIFE profiles never start the legacy engine and return a fixed unsupported marker', {skip:!available,timeout:30000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-iife-preflight-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.mkdirSync(path.join(dir,'engine'));fs.mkdirSync(path.join(dir,'tmp'));
  fs.cpSync(deps,path.join(dir,'deps'),{recursive:true});
  for (const name of ['bot_v11.py','lua_parse.py','v11_codecs.py','v11_final_static.py','v11_final_lift.py','v11_final_candidate.py']) fs.copyFileSync(path.join(root,'GoofyScrator',name),path.join(dir,'engine',name));
  fs.writeFileSync(path.join(dir,'engine/deobf.py'),"from pathlib import Path\nPath('engine-ran').write_text('bad')\n");
  fs.writeFileSync(path.join(dir,'input.lua'),'return ({value=(function() return function() end end)(), entry=function() end}):entry()');
  const sandbox=path.join(root,'DiscordBot/src/goofy-sandbox.py');
  await assert.rejects(runProcess('/usr/bin/python3.11',[sandbox,dir],{env:{PATH:'/usr/bin:/bin'},timeoutMs:15000}),e=>{
    assert.match(e.stderr,/GOOFY_SANDBOX_READY/);assert.match(e.stderr,/GOOFY_UNSUPPORTED_IIFE_PROFILE/);return true;
  });
  assert.equal(fs.existsSync(path.join(dir,'engine-ran')),false);
  assert.equal(fs.existsSync(path.join(dir,'result.lua')),false);
});
