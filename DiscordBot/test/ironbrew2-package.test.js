'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {runIronBrew2} = require('../src/ironbrew2-edition');
const root = path.resolve(__dirname, '../..');
const input = path.join(root, 'IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua');
async function temporary(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ib2-package-test-'));
  try { await fn(dir); } finally { fs.rmSync(dir, {recursive:true, force:true}); }
}

test('package output is delivered byte-for-byte even if not valid Lua', async()=>temporary(async dir=>{
  const exe=path.join(dir,'engine'); fs.writeFileSync(exe,'');
  const bytes=Buffer.from([0x72,0x65,0x74,0x75,0x72,0x6e,0x20,0x28,0xff]);
  let seen;
  const result=await runIronBrew2(input,path.join(dir,'result.lua'),{tmpDir:dir,paths:{ironbrewExecutable:exe},
    runProcess:async (cmd,args,opts)=>{seen={cmd,args,opts}; const output=args.at(-1); fs.mkdirSync(output);fs.writeFileSync(path.join(output,'input_deobfuscated.lua'),bytes);fs.writeFileSync(path.join(output,'input.map.txt'),'sidecar');return {stdout:''};}});
  assert.equal(seen.cmd,'/usr/bin/prlimit'); assert.equal(seen.args.at(-3),exe);
  assert.equal(seen.opts.env.DOTNET_EnableWriteXorExecute,'0');
  assert.ok(seen.args.includes(`--fsize=${32 * 1024 * 1024}`));
  assert.deepEqual(fs.readFileSync(result.outputPath),bytes); assert.equal(result.size,bytes.length);
  assert.deepEqual(fs.readdirSync(dir).sort(),['engine','result.lua']);
}));

test('source created before CLI failure is still returned',async()=>temporary(async dir=>{
  const exe=path.join(dir,'engine');fs.writeFileSync(exe,'');const out=path.join(dir,'result.lua');
  await runIronBrew2(input,out,{tmpDir:dir,paths:{ironbrewExecutable:exe},runProcess:async (_cmd,args)=>{
    fs.mkdirSync(args.at(-1));fs.writeFileSync(path.join(args.at(-1),'input_deobfuscated.lua'),'partial');
    throw Object.assign(new Error('exit'),{code:'ENGINE_EXIT',exitCode:2});}});
  assert.equal(fs.readFileSync(out,'utf8'),'partial');
}));

test('missing output and size limits do not leave artifacts',async()=>temporary(async dir=>{
  const exe=path.join(dir,'engine');fs.writeFileSync(exe,''); const out=path.join(dir,'result.lua');
  await assert.rejects(runIronBrew2(input,out,{tmpDir:dir,paths:{ironbrewExecutable:exe},runProcess:async()=>({stdout:''})}),{code:'IRONBREW2_FAILED'});
  await assert.rejects(runIronBrew2(input,out,{tmpDir:dir,maxOutputBytes:3,paths:{ironbrewExecutable:exe},runProcess:async(_cmd,args)=>{fs.mkdirSync(args.at(-1));fs.writeFileSync(path.join(args.at(-1),'input_deobfuscated.lua'),'large');return {stdout:''};}}),{code:'OUTPUT_LIMIT'});
  assert.equal(fs.existsSync(out),false);assert.deepEqual(fs.readdirSync(dir),['engine']);
}));

test('real package worker runs trusted fixture', {skip: !process.env.IB2_EXECUTABLE}, async()=>temporary(async dir=>{
  const result=await runIronBrew2(input,path.join(dir,'out.lua'),{tmpDir:dir});
  assert.ok(result.size>0);assert.equal(fs.statSync(result.outputPath).size,result.size);
}));

test('real package worker reproduces pinned user sample output without executing it', {skip: !process.env.IB2_PUBLIC_045A || !process.env.IB2_EXECUTABLE}, async()=>temporary(async dir=>{
  const crypto=require('node:crypto'); const source=process.env.IB2_PUBLIC_045A;
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'),'045a98b481e5b500baea5c2c8e7f5f9b4271e157c7f3d85c31bb392feaa9d88d');
  const result=await runIronBrew2(source,path.join(dir,'out.lua'),{tmpDir:dir});
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(result.outputPath)).digest('hex'),'1e27eca27ba6150c406c936d5e1fab5e560ee2b0c66bd6e1e96ec94538006654');
}));
