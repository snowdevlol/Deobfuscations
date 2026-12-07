'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const launcher=path.join(__dirname,'../src/luraph-sandbox.py');

test('live constant session is enabled only in the bounded 14.7 retry', {skip:process.platform!=='linux'}, t=>{
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'lph-live-policy-'));
 t.after(()=>fs.rmSync(work,{recursive:true,force:true}));
 fs.mkdirSync(path.join(work,'engine'));fs.mkdirSync(path.join(work,'tmp'));
 // Trusted probe: the launcher execs this instead of a real capture engine.
 fs.writeFileSync(path.join(work,'engine','deob.py'),
   'import json, os\nprint(json.dumps({"no_serve":os.environ.get("DEOB_NO_SERVE"),"bounded":os.environ.get("ARENA_LURAPH_BOUNDED_LIFT")}))\n');
 for (const [version,flags,expected] of [
  ['14.7',[],{no_serve:'1',bounded:null}],
  ['14.7',['--bounded-lift'],{no_serve:null,bounded:'1'}],
  ['14.3-trace',[],{no_serve:'1',bounded:null}],
 ]) {
  const r=spawnSync('/usr/bin/python3.11',[launcher,work,version,'--unconfined',...flags],{encoding:'utf8',timeout:5000});
  assert.equal(r.status,0,r.stderr);assert.match(r.stderr,/LURAPH_ENGINE_READY/);
  assert.deepEqual(JSON.parse(r.stdout),expected);
 }
});
