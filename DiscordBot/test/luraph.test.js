'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {runLuraph, preserved} = require('../src/luraph');
const {parseCommand} = require('../src/commands');
const header = '-- This file was protected using Luraph Obfuscator v14.7 [https://lura.ph/]\n';
const fixture = header + 'local x=[=[LPH!abcde]=];local url="https://example.org/x";return function() return x,loadstring(game:HttpGet(url))() end\n';

test('Luraph command is registered', () => assert.equal(parseCommand('.lph').tool.key, 'luraph'));
test('formatting checks preserve URLs and LPH blocks', () => {
  assert.equal(preserved(fixture, fixture.replace(';local url', ';\nlocal url')), true);
  assert.equal(preserved(fixture, fixture.replace('example.org', 'other.org')), false);
  assert.equal(preserved(fixture, fixture.replace('LPH!abcde', 'LPH!ABCDE')), false);
});
test('formatter produces only verified formatted wrapper, retaining links and payload', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    const input = path.join(dir,'in'), output = path.join(dir,'out'); await fs.writeFile(input, fixture);
    const result = await runLuraph(input, output);
    assert.equal(result.luraphMode, 'formatted_wrapper');
    const text = await fs.readFile(output, 'utf8');
    assert.ok(text.includes('LPH!abcde')); assert.ok(text.includes('https://example.org/x'));
    assert.match(text, /loadstring\(game:HttpGet\(url\)\)\(\)/);
    assert.match(text, /local url =/); assert.doesNotMatch(text, /^PK/);
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});
test('missing, failed, or unsafe formatter never changes the original input', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    const input = path.join(dir,'in'); await fs.writeFile(input, fixture);
    for (const [i, options] of [
      {paths:{styluaExecutable:'/not/installed'}},
      {runProcess:async()=>{throw Error('fail');}},
      {runProcess:async()=>({stdout: fixture.replace('example.org','evil.org')})},
      {runProcess:async()=>({stdout: fixture.replace('LPH!abcde','LPH!xxxxx')})},
    ].entries()) {
      const output=path.join(dir,'out'+i), result=await runLuraph(input,output,options);
      assert.equal(result.luraphMode,'unchanged'); assert.equal(await fs.readFile(output,'utf8'),fixture);
    }
    await assert.rejects(runLuraph(input, input));
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});
test('unknown source remains unchanged and binary input is rejected', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    const input=path.join(dir,'in'), output=path.join(dir,'out');
    await fs.writeFile(input,'print("hello")'); const result=await runLuraph(input,output);
    assert.equal(result.luraphMode,'unchanged'); assert.equal(await fs.readFile(output,'utf8'),'print("hello")');
    await fs.writeFile(input,Buffer.from([0xff,0,1])); await assert.rejects(runLuraph(input,path.join(dir,'binary')));
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});
