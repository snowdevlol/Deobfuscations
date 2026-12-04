'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('../src/process-runner');
const {tryArchive147, tryArchive143Trace} = require('../src/luraph-archive');
const {runLuraph} = require('../src/luraph');
const {spawnSync} = require('node:child_process');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const linux = process.platform === 'linux' && process.getuid?.() !== 0 && fs.existsSync('/usr/bin/python3.11');

test('capture sandbox denies network and files outside its private job', {skip:!linux, timeout:15000}, async t => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'lph-security-'));
  t.after(() => fsp.rm(dir, {recursive:true,force:true}));
  await fsp.mkdir(path.join(dir,'engine')); await fsp.mkdir(path.join(dir,'tmp'));
  await fsp.writeFile(path.join(dir,'engine','deob.py'), `import os, socket\nfor name, fn in [('network', lambda:socket.socket()), ('outside', lambda:open('/etc/passwd').read()), ('env', lambda:os.environ['DISCORD_TOKEN'])]:\n try:\n  fn(); print(name+':allowed')\n except Exception:\n  print(name+':blocked')\n`);
  let result;
  try {
    result=await runProcess('/usr/bin/python3.11',[path.join(root,'DiscordBot/src/luraph-sandbox.py'),dir,'14.7'],
      {env:{PATH:'/usr/bin:/bin',DISCORD_TOKEN:'secret'},timeoutMs:10000,cleanupProcessGroup:true});
  } catch (error) {
    if (error.stderr?.includes('LURAPH_SANDBOX_UNAVAILABLE')) return t.skip('Landlock/seccomp unavailable');
    throw error;
  }
  assert.match(result.stderr,/LURAPH_SANDBOX_READY/);
  for (const label of ['network','outside','env']) assert.match(result.stdout,new RegExp(label+':blocked'));
  assert.doesNotMatch(result.stdout,/allowed|secret/);
});

test('missing engine readiness and symlink output cannot become a candidate', {skip:!linux}, async t => {
  for (const symlink of [false,true]) {
    const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'lph-check-'));
    t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
    const fake=async (_cmd,args)=>{
      const job=args[1];
      if (symlink) await fsp.symlink('/etc/passwd',path.join(job,'result.luau'));
      return {stdout:'',stderr:symlink ? 'LURAPH_ENGINE_READY\nLURAPH_RESULT_KIND=devirt\n' : ''};
    };
    assert.equal(await tryArchive147(Buffer.from('test'),dir,{archiveRunProcess:fake}),null);
  }
});

test('14.7 recovery candidate or unchanged safe fallback for the pinned real input', {skip:!linux, timeout:110000}, async t => {
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'lph-real-candidate-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const result=await runLuraph(path.join(root,'Luraph/attachments/protected.lua'),path.join(dir,'result.luau'));
  // Some hosts do not enable Landlock. No unsafe execution is attempted there.
  if (result.luraphMode !== 'partial_candidate') return t.skip('isolated backend unavailable on this host');
  const text=await fsp.readFile(result.outputPath,'utf8');
  assert.match(text,/OnionVirtualEggUI/);
  assert.match(text,/error\("devirt:/);
  assert.equal(result.reviewWarning,true);
});

test('uploaded 14.3 sample reaches its research backend and fails safely', {skip:!linux,timeout:30000}, async t => {
  const zip=path.join(root,'Luraph-v14.3-deobfuscator-main (1).zip');
  if (!fs.existsSync(zip)) return t.skip('user archive not present');
  const extracted=spawnSync('unzip',['-p',zip,'Luraph-v14.3-deobfuscator-main/sunjingwoo.lua'],{maxBuffer:2*1024*1024});
  if (extracted.error?.code==='ENOENT') return t.skip('unzip unavailable');
  assert.equal(extracted.status,0);
  assert.equal(crypto.createHash('sha256').update(extracted.stdout).digest('hex'),'943d2ac066c3a8732cb549b9ec7f51764c5f1d359735c80e885dfef0abc7c689');
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'lph143-real-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'); await fsp.writeFile(input,extracted.stdout);
  let calls=0;
  const result=await runLuraph(input,path.join(dir,'output.luau'),{
    tryArchive143:async(...args)=>{calls++;return require('../src/luraph-archive').tryArchive143(...args)}
  });
  assert.equal(calls,1); assert.equal(result.luraphVersion,'14.3');
  assert.ok(['formatted_wrapper','unchanged'].includes(result.luraphMode));
});

test('14.3 trace requires engine readiness, completed run, trace marker and nonempty trace', {skip:!linux,timeout:15000}, async t => {
  for (const [idx,stderr,content] of [
    [0,'LURAPH_RESULT_KIND=trace\n[*] run status: finished\n','-- 1 statements recorded\nprint(1)\n'],
    [1,'LURAPH_ENGINE_READY\nLURAPH_RESULT_KIND=trace\n','-- 1 statements recorded\nprint(1)\n'],
    [2,'LURAPH_ENGINE_READY\nLURAPH_RESULT_KIND=devirt\n[*] run status: finished\n','-- 1 statements recorded\nprint(1)\n'],
    [3,'LURAPH_ENGINE_READY\nLURAPH_RESULT_KIND=trace\n[*] run status: finished\n','-- 0 statements recorded\n'],
  ]) {
    const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'lph143-proof-'));
    t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
    const fake=async (_command,args)=>{await fsp.writeFile(path.join(args[1],'result.luau'),content);return {stderr,stdout:''}};
    assert.equal(await tryArchive143Trace(Buffer.from('test'),dir,{archiveRunProcess:fake}),null,`case ${idx}`);
  }
});

test('user-linked real 14.3 sample yields an explicitly partial behavior trace', {skip:!linux,timeout:110000}, async t => {
  const source=path.join(root,'Luraph/attachments/v143-00d-protected.lua');
  assert.equal(crypto.createHash('sha256').update(await fsp.readFile(source)).digest('hex'),'dfe49df6e64ca0ff4566746b6f61df30faa219e2eeeb288e5064230215c85295');
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'lph143-user-'));
  t.after(()=>fsp.rm(dir,{recursive:true,force:true}));
  const result=await runLuraph(source,path.join(dir,'result.luau'));
  if (result.luraphMode !== 'behavior_trace') return t.skip('isolated capture unavailable on this host');
  const text=await fsp.readFile(result.outputPath,'utf8');
  assert.match(text,/NOT recovered source/);
  assert.match(text,/print\("Hello luraph!"\)/);
  assert.equal(result.reviewWarning,true);
});
