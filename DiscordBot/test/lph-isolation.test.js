'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');

test('LPH sandbox denies host files, environment secrets and network but allows child processes', {skip:process.env.LPH_TEST_ISOLATION!=='1'},t=>{
  const parent=fs.mkdtempSync(path.join(os.tmpdir(),'lph-isolation-'));t.after(()=>fs.rmSync(parent,{recursive:true,force:true}));
  const work=path.join(parent,'work'),secret=path.join(parent,'secret');fs.mkdirSync(work);fs.mkdirSync(path.join(work,'engine'));fs.mkdirSync(path.join(work,'tmp'));fs.writeFileSync(secret,'secret');
  const code=`const fs=require('fs'),cp=require('child_process');\nlet denied=false;try{fs.readFileSync(${JSON.stringify(secret)});}catch(e){denied=['EACCES','EPERM'].includes(e.code)}\nconst child=cp.spawnSync('/usr/bin/python3.11',['-c','import socket; socket.socket()'],{encoding:'utf8'});\nlet hostSignal;try{process.kill(${process.pid},0);hostSignal='visible'}catch(e){hostSignal=e.code}\nconst sleeper=cp.spawn('/usr/bin/python3.11',['-c','import time; time.sleep(10)']);\nsleeper.on('exit',(_code,signal)=>fs.writeFileSync(${JSON.stringify(path.join(work,'probe.json'))},JSON.stringify({denied,secret:process.env.TEST_PRIVATE||null,child:child.status,network:child.stderr,hostSignal,signal})));\nsleeper.kill('SIGKILL');`;
  fs.writeFileSync(path.join(work,'engine','deob.js'),code);
  const r=spawnSync('/usr/bin/unshare',['--map-current-user','--pid','--fork','--kill-child','/usr/bin/python3.11',path.join(__dirname,'../src/lph-sandbox.py'),work,process.execPath],{env:{...process.env,TEST_PRIVATE:'not-visible'},encoding:'utf8',timeout:15000});
  assert.equal(r.status,0,r.stderr);assert.match(r.stderr,/LPH_SANDBOX_READY/);
  const obj=JSON.parse(fs.readFileSync(path.join(work,'probe.json'),'utf8'));assert.equal(obj.denied,true);assert.equal(obj.secret,null);assert.equal(obj.child,1);assert.match(obj.network,/Operation not permitted/);assert.equal(obj.hostSignal,'ESRCH');assert.equal(obj.signal,'SIGKILL');
});
