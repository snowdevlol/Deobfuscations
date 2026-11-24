'use strict';
// Optional pinned public specimen: read/decompile as data only, never execute Lua.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');

test('XHider refuses the public basic sample with an unclassified decoded opcode',
  {skip:!process.env.XHIDER_EXECUTABLE||!process.env.XHIDER_BASIC_SAMPLE}, t=>{
    const input=process.env.XHIDER_BASIC_SAMPLE;
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),
      '99464a510b3fa28406bcb8c8221c38e4437f9c240ad019a296d491a871e36c8e');
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xhider-static-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const output=path.join(dir,'candidate.lua');
    const r=spawnSync(process.env.XHIDER_EXECUTABLE,[input,output],{timeout:30000,encoding:'utf8',maxBuffer:1024*1024});
    assert.equal(r.status,3,r.stderr);assert.match(r.stderr,/XHIDER_UNSUPPORTED_OPCODE/);
    assert.equal(fs.existsSync(output),false);
  });
