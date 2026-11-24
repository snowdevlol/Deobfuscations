'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const fixture = path.resolve(__dirname, '../../77Fuscator/tests/sample-2753.luac');
const bytes = fs.readFileSync(fixture);
const java = spawnSync(process.env.JAVA_BIN || 'java', ['-version'], {stdio:'ignore'}).status === 0;
const { decompileBytecode, isLuaBytecode } = require('../src/luac');
const { validateFilename } = require('../src/download');
const { parseCommand } = require('../src/commands');

test('binary file names are permitted only for .luac; chunk magic does not match Luau or text', () => {
  assert.equal(parseCommand('.luac').tool.key, 'luac');
  assert.equal(parseCommand('.lph').tool.key, 'lph');
  assert.throws(() => validateFilename('file.luac'));
  assert.equal(validateFilename('file.luac', {allowBytecode:true}), 'file.luac');
  assert.ok(isLuaBytecode(bytes));
  assert.equal(isLuaBytecode(Buffer.from('return 1')), false);
  assert.equal(isLuaBytecode(Buffer.from([6,0,0,0,0])), false);
});

test('actual unluac decompiles Lua 5.1 chunk without executing it', {skip: !java}, async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'luac-test-'));
  try {
    const output = path.join(dir, 'output.lua');
    const result = await decompileBytecode(fixture, output, {tmpDir:dir});
    const source = await fsp.readFile(output, 'utf8');
    assert.ok(source.length > 100);
    assert.match(source, /\bfunction\b/);
    assert.equal(result.syntax, 'lua52'); // unluac may emit goto for a 5.1 chunk
    assert.equal(isLuaBytecode(Buffer.from(source)), false);
  } finally { await fsp.rm(dir, {recursive:true,force:true}); }
});

test('malformed, unsupported and failed validation leave no output', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'luac-test-'));
  try {
    const inp = path.join(dir,'input'), out = path.join(dir,'output');
    for (const value of [Buffer.from('return 1'), Buffer.from([0x1b,0x4c,0x75,0x61,0x99])]) {
      await fsp.writeFile(inp,value);
      await assert.rejects(decompileBytecode(inp,out,{tmpDir:dir}), {code:'LUAC_FAILED'});
      assert.equal(fs.existsSync(out),false);
    }
    await fsp.writeFile(inp, bytes);
    await assert.rejects(decompileBytecode(inp,out,{tmpDir:dir, runProcess:async () => { throw new Error('failed'); }}), {code:'LUAC_FAILED'});
    assert.equal(fs.existsSync(out),false);
    await assert.rejects(decompileBytecode(inp,inp,{tmpDir:dir}), {code:'LUAC_FAILED'});
    assert.deepEqual(await fsp.readFile(inp),bytes);
  } finally { await fsp.rm(dir,{recursive:true,force:true}); }
});

test('a parser failure, timeout or output limit never overwrites a previous result', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'luac-test-'));
  try {
    const out = path.join(dir,'out.lua');
    for (const run of [
      async () => { throw Object.assign(new Error('timeout'), {code:'ETIMEDOUT'}); },
      async () => ({stdout:'return ' + 'x'.repeat(1000)}),
      async command => { if (command === process.execPath) throw new Error('syntax invalid'); return {stdout:'this is not lua @'}; },
    ]) {
      await fsp.writeFile(out,'previous');
      await assert.rejects(decompileBytecode(fixture,out,{tmpDir:dir,maxOutputBytes:100, maxInputBytes:bytes.length, runProcess:run}), {code:'LUAC_FAILED'});
      assert.equal(await fsp.readFile(out,'utf8'),'previous');
    }
  } finally { await fsp.rm(dir,{recursive:true,force:true}); }
});

test('decompiler applies bounded cleanup only after validating the recovered Lua', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'luac-clean-'));
  try {
    const output=path.join(dir,'out.lua');
    const source='local v1=2\nv1=v1\ngoto done\n::done::\nreturn v1\n';
    const run=async (cmd)=>cmd===process.execPath?{stdout:'5.2'}:{stdout:source};
    const result=await decompileBytecode(fixture,output,{tmpDir:dir,runProcess:run});
    const candidate=await fsp.readFile(output,'utf8');
    assert.equal(result.syntax,'lua51');assert.equal(result.cleanupChanges,3);
    assert.equal(result.size,Buffer.byteLength(candidate));
    assert.doesNotMatch(candidate,/goto|::|v1=v1/);
    require('luaparse').parse(candidate,{luaVersion:'5.1',scope:true});
  } finally {await fsp.rm(dir,{recursive:true,force:true});}
});

test('real writer → unluac → reading pass simplifies a trusted synthetic return', {skip:!java}, async () => {
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'lua-bytecode-e2e-'));
  try {
    const {writeLua51Chunk}=await import('../../PSU/src/bytecode/lua51Writer.js');
    const input=path.join(dir,'input.luac'),output=path.join(dir,'output.lua');
    const p={upvalueCount:0,parameterCount:0,stackSize:2,isVararg:false,constants:['writer smoke'],protos:[],instructions:[
      {mode:'ABx',opcode:1,a:0,bx:0},{mode:'ABC',opcode:30,a:0,b:2,c:0},{mode:'ABC',opcode:30,a:0,b:1,c:0}]};
    await fsp.writeFile(input,writeLua51Chunk(p));
    const result=await decompileBytecode(input,output,{tmpDir:dir});
    const text=await fsp.readFile(output,'utf8');assert.equal(result.syntax,'lua51');assert.ok(result.cleanupChanges>=3);
    assert.match(text,/return "writer smoke"/);assert.doesNotMatch(text,/L0_1|L1_1/);
    const {LuaFactory}=require('wasmoon');const engine=await new LuaFactory().createEngine();
    try {assert.equal(await engine.doString(text),'writer smoke');} finally {engine.global.close();}
  } finally {await fsp.rm(dir,{recursive:true,force:true});}
});

test('cleanup never replaces a validated chunk with empty source', async () => {
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'luac-empty-'));
  try {
    const source='goto done\n::done::\n',out=path.join(dir,'out.lua');
    const result=await decompileBytecode(fixture,out,{tmpDir:dir,runProcess:async cmd=>cmd===process.execPath?{stdout:'5.2'}:{stdout:source}});
    assert.equal(await fsp.readFile(out,'utf8'),source);assert.equal(result.cleanupChanges,0);assert.equal(result.syntax,'lua52');
  } finally {await fsp.rm(dir,{recursive:true,force:true});}
});

test('relative input and jar paths remain valid when unluac runs in a temporary directory', async () => {
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'luac-paths-'));
  try {
    const relative=path.relative(process.cwd(),fixture), jar='relative-unluac.jar';
    await decompileBytecode(relative,path.join(dir,'out.lua'),{tmpDir:dir,jar,
      runProcess:async (cmd,args)=>{
        if(cmd===process.execPath)return {stdout:'5.1'};
        assert.equal(args.at(-1),fixture);assert.equal(args.at(-2),path.resolve(jar));return {stdout:'return 1'};
      }});
  } finally {await fsp.rm(dir,{recursive:true,force:true});}
});
