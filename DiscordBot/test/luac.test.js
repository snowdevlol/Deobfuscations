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
  assert.equal(parseCommand('.lph'), null);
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
