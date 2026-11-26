'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {cleanXHiderCandidate}=require('../src/xhider-cleaner');
const {decompileEmbedded}=require('../src/xhider-unluac');
const {runXHider}=require('../src/xhider');

test('conservative XHider cleaner removes proven self-assignment, preserves unknowns',async()=>{
  const input='local v1\nv1 = v1\nprint("hi")\n-- unresolved pc=1 opcode=AA operand=000000\n';
  const result=await cleanXHiderCandidate(input);
  assert.equal(result.valid,true);assert.ok(result.changes>0);
  assert.doesNotMatch(result.source,/v1 = v1/);assert.match(result.source,/print\("hi"\)/);
  assert.match(result.source,/-- unresolved pc=1 opcode=AA/);
  const dependency='local url = "https://example.invalid/library.lua?x=1&y=2"\nlocal v1\nv1 = v1\nloadstring(game:HttpGet(url))()\n';
  const kept=await cleanXHiderCandidate(dependency);
  assert.equal(kept.valid,true);
  assert.match(kept.source,/https:\/\/example\.invalid\/library\.lua\?x=1&y=2/);
  assert.match(kept.source,/loadstring\(game:HttpGet\(url\)\)\(\)/);
  const invalid='this is not valid Lua !';
  const bad=await cleanXHiderCandidate(invalid);
  assert.equal(bad.source,invalid);assert.equal(bad.valid,false);
});

test('XHider names are inferred conservatively from visible calls and properties',async()=>{
  const input='local v1\nv1 = game:GetService("Players")\nlocal v2 = v1.LocalPlayer\nprint(v2, v1.v1) -- keep v1 here\n';
  const result=await cleanXHiderCandidate(input);
  assert.equal(result.valid,true);
  assert.match(result.source,/local players\nplayers = game:GetService\("Players"\)/);
  assert.match(result.source,/local localPlayer = players.LocalPlayer/);
  assert.match(result.source,/print\(localPlayer, players\.v1\) -- keep v1 here/);
  const multi=await cleanXHiderCandidate('local v1, v2\nv1 = game:GetService("Players")\nv2 = workspace.CurrentCamera\nprint(v1, v2)');
  assert.match(multi.source,/local players, currentCamera/);
  assert.match(multi.source,/print\(players, currentCamera\)/);
  for(const input of [
    'local v1 = game:GetService("Players")\nlocal players = 1\nprint(v1, players)',
    'local v1 = game:GetService("Players")\nfunction f(v1) return v1 end\nprint(v1)',
    'local v1 = game:GetService("Players")\nv1 = other\nprint(v1)',
    'local v1 = unknown\nprint(v1)',
  ]) {
    const out=await cleanXHiderCandidate(input);
    assert.match(out.source,/local v1/,input);
  }
});

test('Unluac is not invoked for XHider VM bytes or ambiguous embedded chunks',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xh-unluac-unit-'));
  try {
    const fake=Buffer.from('\x1bLua\x51\x00'+'a'.repeat(20),'latin1').toString('base64');
    const other=Buffer.from('\x1bLua\x51\x00'+'b'.repeat(20),'latin1').toString('base64');
    const prefix='-- Functions: 1; constants: 2; instructions: 1\n';
    assert.equal(await decompileEmbedded(prefix+'-- constant[1] string base64=YWJj\n',dir,{java:'/not/installed'}),null);
    assert.equal(await decompileEmbedded(prefix+`-- constant[1] string base64=${fake}\n-- constant[2] string base64=${other}\n`,dir,{java:'/not/installed'}),null);
    assert.deepEqual(fs.readdirSync(dir),[]);
    if(process.env.XHIDER_TEST_JAVA) {
      const malformed=prefix+`-- constant[1] string base64=${fake}\n-- 00001 00 000000\n`;
      assert.equal(await decompileEmbedded(malformed,dir,{java:process.env.XHIDER_TEST_JAVA}),null);
      assert.deepEqual(fs.readdirSync(dir),[]);
    }
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

function ascii85(bytes){
  let out='';
  for(let offset=0;offset<bytes.length;offset+=4){
    const count=Math.min(4,bytes.length-offset);let value=0;
    for(let i=0;i<4;i++) value=value*256+(i<count?bytes[offset+i]:0);
    if(count===4 && value===0){out+='z';continue;}
    const digits=Array(5);
    for(let i=4;i>=0;i--){digits[i]=String.fromCharCode(33+(value%85));value=Math.floor(value/85);}
    out+=digits.join('').slice(0,count+1);
  }
  return out;
}

test('real Unluac recovers a trusted synthetic embedded Lua chunk without executing it',
  {skip:!(process.env.XHIDER_TEST_EXECUTABLE && process.env.XHIDER_TEST_LUAC && process.env.XHIDER_TEST_JAVA)},async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xh-unluac-real-'));
  try {
    const plain=path.join(dir,'trusted.lua'),chunk=path.join(dir,'trusted.luac');
    fs.writeFileSync(plain,'local value = "synthetic only"\nprint(value)\n');
    const compiled=spawnSync(process.env.XHIDER_TEST_LUAC,['-o',chunk,plain],{encoding:'utf8',timeout:10000});
    assert.equal(compiled.status,0,compiled.stderr);
    const bytes=fs.readFileSync(chunk),length=Buffer.alloc(4);length.writeUInt32LE(bytes.length);
    // One function, two constants (a Lua chunk and a dependency URL), one VM instruction.
    const url=Buffer.from('https://example.invalid/dependency.lua');
    const offset=Buffer.alloc(4);offset.writeUInt32LE(5+bytes.length);
    const urlLength=Buffer.alloc(4);urlLength.writeUInt32LE(url.length);
    const image=Buffer.concat([Buffer.from('01000001000002000000000000','hex'),offset,
      Buffer.from('0100000000000000','hex'),length,bytes,Buffer.from([0]),urlLength,url]);
    const input=path.join(dir,'image.lua');
    fs.writeFileSync(input,`return [=[XHD:${ascii85(image)}]=]`);
    const result=await runXHider(input,path.join(dir,'out.txt'),{tmpDir:dir,paths:{xhiderExecutable:process.env.XHIDER_TEST_EXECUTABLE,java:process.env.XHIDER_TEST_JAVA}});
    const out=fs.readFileSync(result.outputPath,'utf8');
    assert.equal(result.xhiderMode,'embedded_candidate');assert.equal(result.xhiderMissing,1);
    assert.match(out,/embedded chunk only/);assert.match(out,/synthetic only/);assert.match(out,/print\(/);
    assert.doesNotMatch(out,/-- unresolved pc=/);
    assert.match(out,/Enclosing VM constants/);
    assert.ok(out.includes(url.toString('base64')));
    assert.ok(out.includes('https://example.invalid/dependency.lua'));
    // When Java is missing, preserve the full static partial rather than lose it.
    const fallback=await runXHider(input,path.join(dir,'fallback.txt'),{tmpDir:dir,paths:{xhiderExecutable:process.env.XHIDER_TEST_EXECUTABLE,java:'/not/installed'}});
    assert.equal(fallback.xhiderMode,'partial_image');assert.match(fs.readFileSync(fallback.outputPath,'utf8'),/base64=/);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
