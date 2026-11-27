'use strict';
// Optional user-provided *fragments*, never checked in. Hashes prevent silently
// replacing them with a different program in this regression test.
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), crypto=require('node:crypto');
const {runDump}=require('../src/tools');
const dir=process.env.TAMPER_SAMPLE_DIR;
const entries=[
  {name:'Wyn anti tamper.txt',hash:'3f42cc6ebfabf0d614f24eda5feb04557bbf20af7f03275bfa43a04bc2e79367',kind:'missing-context'},
  {name:'mercury antitamper.lua.txt',hash:'a7d4d832840e89114e4bccfdbad9a241b32fea2a2e4ee3871a67df5a404f0370',kind:'syntax'},
  {name:'snowveil38_antitamper.txt',hash:'c0a0eb0a2b78c30ded8dc2b468723cfbce991b62b961cebee711aa3ec1da773f',kind:'module'},
];
for (const item of entries) test(`submitted ${item.name}: honest fragment diagnostics`, {skip:!dir,timeout:20000}, async t=>{
  const input=path.join(dir,item.name);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),item.hash);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'arena-fragment-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  for(const compat of [false,true]) {
    const output=path.join(tmp,compat?'compat.luau':'default.luau');
    if(item.kind==='syntax') {
      await assert.rejects(runDump(input,output,{timeoutMs:6000,compat}),{code:'SYNTAX_INVALID'});
    } else {
      const result=await runDump(input,output,{timeoutMs:6000,compat});
      const text=fs.readFileSync(output,'utf8');
      if(item.kind==='missing-context') {
        assert.match(text,/Runtime(?: error)?:/);
        assert.match(text,compat ? /target:65:.*number and nil/ : /nil value \(global 'noiseModulus'\)/);
      } else {
        assert.equal(result.stats.diagnostics.status,'completed');
        assert.match(text,/function body not captured/);
        assert.match(text,/observed top-level return values/);
        // A returned module doesn't exercise its functions or attest guards.
        assert.doesNotMatch(text,/tamper bypassed|tamper defeated/i);
      }
    }
  }
});

test('Snowveil fragment: one checksum routine with explicitly synthetic inputs', {skip:!dir,timeout:20000},async t=>{
  const original=fs.readFileSync(path.join(dir,'snowveil38_antitamper.txt'),'utf8');
  assert.equal(crypto.createHash('sha256').update(original).digest('hex'),entries[2].hash);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'arena-checksum-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  // Caller and data are a separate owned harness: the submitted file itself
  // only returns a table and doesn't invoke this routine.
  const driver=`\nend)()\nlocal refs={fn_type=type,fn_typeof=typeof,fn_pcall=pcall,fn_error=error,lib_bit32=bit32,lib_math=math,fn_abs=math.abs,fn_bxor=bit32.bxor,fn_lrotate=bit32.lrotate}\nlocal ok,value=pcall(module.compute_environment_checksum,refs,{{1,2,3,4,5,6,32,-3,6,-3}},123)\nprint("synthetic checksum",ok,value)\n`;
  const input=path.join(tmp,'harness.lua');fs.writeFileSync(input,'local module=(function()\n'+original+driver);
  const output=path.join(tmp,'out.luau');
  const normal=path.join(tmp,'normal.luau');
  await runDump(input,normal,{runtime:'luau',timeoutMs:12000});
  assert.match(fs.readFileSync(normal,'utf8'),/print\("synthetic checksum", false/);
  const result=await runDump(input,output,{compat:true,timeoutMs:12000});
  assert.equal(result.stats.diagnostics.status,'completed');
  const text=fs.readFileSync(output,'utf8');
  assert.match(text,/print\("synthetic checksum", true, 3904\)/);
  assert.match(text,/selected simulated objects and Vector3 values as userdata/);
});

test('Snowveil fragment: synthetic four-rotation decrypt routine is modeled', {skip:!dir,timeout:20000},async t=>{
  const original=fs.readFileSync(path.join(dir,'snowveil38_antitamper.txt'),'utf8');
  assert.equal(crypto.createHash('sha256').update(original).digest('hex'),entries[2].hash);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'arena-rotation-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const driver=`\nend)()\nlocal params={target_x=4,target_y=5,target_z=6,base_x=1,base_y=2,base_z=3,weight_x=1,weight_y=1,weight_z=1}\nlocal ok,s=pcall(module.decrypt_v3b_proto_record,string.rep(string.char(0),512),3,4,params)\nif ok then print('rotation harness',ok,#s,string.byte(s,1),string.byte(s,128),string.byte(s,129),string.byte(s,256),string.byte(s,257),string.byte(s,384),string.byte(s,385),string.byte(s,512)) else print('rotation harness',ok) end\n`;
  const input=path.join(tmp,'harness.lua'), output=path.join(tmp,'out.luau');
  fs.writeFileSync(input,'local module=(function()\n'+original+driver);
  const r=await runDump(input,output,{runtime:'luau',timeoutMs:12000});
  assert.equal(r.stats.diagnostics.status,'completed');
  assert.match(fs.readFileSync(output,'utf8'),/print\("rotation harness", true, 512, 45, 154, 34, 46, 245, 84, 7, 11\)/);
});

test('Snowveil fragment: synthetic two-point geometry check', {skip:!dir,timeout:20000},async t=>{
  const original=fs.readFileSync(path.join(dir,'snowveil38_antitamper.txt'),'utf8');
  assert.equal(crypto.createHash('sha256').update(original).digest('hex'),entries[2].hash);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'arena-snow-geometry-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const driver=`\nend)()\nlocal tracker=module.create_instance_tracker()\nlocal ok,x,y=pcall(module.verify_path2d_and_rect_geometry,tracker,120,80)\nprint('geometry check',ok,x,y) tracker.destroy_all_or_fail()\n`;
  const input=path.join(tmp,'harness.lua'), output=path.join(tmp,'out.luau');
  fs.writeFileSync(input,'local module=(function()\n'+original+driver);
  const r=await runDump(input,output,{runtime:'luau',timeoutMs:12000});
  assert.equal(r.stats.diagnostics.status,'completed');
  const text=fs.readFileSync(output,'utf8');
  assert.match(text,/Path2D curve length uses a 128-segment approximation/);
  assert.match(text,/print\("geometry check", true, 60, 60\)/);
});
