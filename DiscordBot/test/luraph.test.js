'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runLuraph, HEADER, BARRIER} = require('../src/luraph');
const {analyze} = require('../src/detect');
const {parseCommand} = require('../src/commands');

async function withFiles(fn) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'luraph-test-'));
  try {
    const input = path.join(dir,'input.lua'), output = path.join(dir,'result.txt'), exe = path.join(dir,'engine');
    await fs.promises.writeFile(input, 'return 1'); await fs.promises.writeFile(exe, 'stub');
    return await fn({dir,input,output,exe});
  } finally { await fs.promises.rm(dir,{recursive:true,force:true}); }
}
test('detect uses only the leading Luraph generator banner; marker is heuristic', () => {
  assert.equal(analyze('-- This file was protected using Luraph Obfuscator v14.8\nreturn 1').candidates[0].family, 'Luraph');
  assert.equal(analyze('local s="protected using Luraph Obfuscator"; return s').candidates.some(x => x.family === 'Luraph'), false);
  assert.equal(parseCommand('.lur https://example.org/a.lua').tool.key, 'luraph');
});
test('adapter enforces limits, fixed arguments, and guarded inspection-only output', async () => withFiles(async ({dir,input,output,exe}) => {
  let invocation;
  const res = await runLuraph(input,output,{tmpDir:dir,executable:exe,maxOutputBytes:4096,timeoutMs:70000,runProcess:async (cmd,args,opts) => {
    invocation = {cmd,args,opts}; await fs.promises.writeFile(output, HEADER+BARRIER+'return 1\n');
  }});
  assert.equal(invocation.cmd,'/usr/bin/prlimit');
  assert.ok(invocation.args.includes('--fsize=4096')); assert.ok(invocation.args.includes('--no-cache'));
  assert.equal(invocation.opts.timeoutMs,30000); assert.equal(invocation.opts.env.DOTNET_GCHeapHardLimit,'0x20000000');
  assert.equal(res.inspectionOnly,true); assert.equal(res.partialKind,'luraph-candidate');
}));
test('adapter rejects absent barriers, empty output, symlinks, and failed or stale artifacts', async () => {
  for (const kind of ['no-barrier','empty','symlink','failed']) await withFiles(async ({dir,input,output,exe}) => {
    const execute = async () => {
      if (kind === 'no-barrier') await fs.promises.writeFile(output,HEADER+'return 1');
      if (kind === 'empty') await fs.promises.writeFile(output,'');
      if (kind === 'symlink') await fs.promises.symlink(input,output);
      if (kind === 'failed') { await fs.promises.writeFile(output,HEADER+BARRIER+'return 1'); throw Object.assign(Error('failed'),{code:'ENGINE_EXIT'}); }
    };
    await assert.rejects(runLuraph(input,output,{tmpDir:dir,executable:exe,runProcess:execute}),{code:'LURAPH_FAILED'});
    assert.equal(fs.existsSync(output),false);
  });
  await withFiles(async ({dir,input,output,exe}) => {
    await fs.promises.writeFile(output,'old');
    await assert.rejects(runLuraph(input,output,{tmpDir:dir,executable:exe}),{code:'LURAPH_FAILED'});
    assert.equal(fs.readFileSync(output,'utf8'),'old');
  });
});
test('timeouts do not leave a candidate', async () => withFiles(async ({dir,input,output,exe}) => {
  await assert.rejects(runLuraph(input,output,{tmpDir:dir,executable:exe,runProcess:async () => {
    await fs.promises.writeFile(output,HEADER+BARRIER+'return 1'); throw Object.assign(Error('timeout'),{code:'ETIMEDOUT'});
  }}),{code:'ETIMEDOUT'});
  assert.equal(fs.existsSync(output),false);
}));
test('real static engine rejects a non-Luraph input without copying it', {skip:!process.env.LURAPH_EXECUTABLE}, async () => withFiles(async ({dir,input,output}) => {
  await assert.rejects(runLuraph(input,output,{tmpDir:dir,executable:process.env.LURAPH_EXECUTABLE}),{code:'LURAPH_FAILED'});
  assert.equal(fs.existsSync(output),false);
}));


test('only fixed numeric unresolved markers are surfaced', async () => withFiles(async ({dir,input,output,exe}) => {
  const opts = {tmpDir:dir,executable:exe,runProcess:async () => { throw Object.assign(Error('failed'), {
    code:'ENGINE_EXIT', stderr:'LURAPH_ERROR: InvalidDataException: UNRESOLVED instruction 1: unmapped vOp=116\n'
  }); }};
  await assert.rejects(runLuraph(input,output,opts), e => e.code === 'LURAPH_UNRESOLVED' && e.instruction === 1 && e.opcode === 116);
  opts.runProcess = async () => { throw Object.assign(Error('failed'), {code:'ENGINE_EXIT',stderr:'LURAPH_ERROR: InvalidDataException: UNRESOLVED instruction 1: unmapped vOp=116 PRIVATE\n'}); };
  await assert.rejects(runLuraph(input,output,opts), {code:'LURAPH_FAILED'});
}));

test('real corpus sample does not return an unsafe candidate', {skip: !process.env.LURAPH_SAMPLE || !process.env.LURAPH_EXECUTABLE}, async () => withFiles(async ({dir,input,output}) => {
  await fs.promises.copyFile(process.env.LURAPH_SAMPLE,input);
  const original = await fs.promises.readFile(input);
  await assert.rejects(runLuraph(input,output,{tmpDir:dir,executable:process.env.LURAPH_EXECUTABLE,timeoutMs:20000}),
    e => ['LURAPH_FAILED','LURAPH_UNRESOLVED'].includes(e.code));
  assert.equal(fs.existsSync(output),false);
  assert.deepEqual(await fs.promises.readFile(input),original);
}));
