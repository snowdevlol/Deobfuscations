'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {runLuraph,NOTICE}=require('../src/luraph');
const {analyze}=require('../src/detect');
const {parseCommand}=require('../src/commands');
const cli=path.resolve(__dirname,'../../Luraph/ConstantDumper/cli.js');
async function withFiles(fn){
  const dir=await fs.promises.mkdtemp(path.join(os.tmpdir(),'luraph-test-'));
  try {const input=path.join(dir,'input.lua'),output=path.join(dir,'result.json');await fs.promises.writeFile(input,'return 1');return await fn({dir,input,output});}
  finally {await fs.promises.rm(dir,{recursive:true,force:true});}
}
const valid=()=>JSON.stringify({notice:NOTICE,format:'Luraph v1 constant pool',profile:'observed-wrapper-1',prototypes:[]})+'\n';

test('detection uses only a leading Luraph banner, which is heuristic',()=>{
  assert.equal(analyze('-- This file was protected using Luraph Obfuscator v14.8\nreturn 1').candidates[0].family,'Luraph');
  assert.equal(analyze('local s="protected using Luraph Obfuscator"; return s').candidates.some(x=>x.family==='Luraph'),false);
  assert.equal(parseCommand('.lur https://example.org/a.lua').tool.key,'luraph');
});
test('worker limits, environment and labeled JSON result',async()=>withFiles(async ({dir,input,output})=>{
  let invocation;
  const result=await runLuraph(input,output,{tmpDir:dir,timeoutMs:70000,maxOutputBytes:4096,runProcess:async(cmd,args,options)=>{
    invocation={cmd,args,options};return {stdout:valid()};
  }});
  assert.equal(invocation.cmd,'/usr/bin/prlimit');
  assert.ok(invocation.args.includes('--fsize=4096'));assert.ok(invocation.args.includes('--cpu=31'));
  assert.ok(invocation.args.includes('--max-old-space-size=192'));assert.ok(invocation.args.includes(cli));
  assert.equal(invocation.options.timeoutMs,30000);assert.equal(invocation.options.maxOutputBytes,4096);
  assert.equal(invocation.options.env.DISCORD_TOKEN,undefined);assert.equal(invocation.options.env.NODE_OPTIONS,undefined);
  assert.equal(result.inspectionOnly,true);assert.equal(result.partialKind,'luraph-constants');
  assert.equal(fs.readFileSync(output,'utf8'),valid());
}));
test('worker failures, invalid JSON and timeouts leave no artifact',async()=>{
  for(const kind of ['empty','invalid','wrong-notice','wrong-profile','wrong-format','timeout','output-limit','engine']) await withFiles(async({dir,input,output})=>{
    const opts={tmpDir:dir,runProcess:async()=>{
      if(kind==='timeout')throw Object.assign(Error('x'),{code:'ETIMEDOUT'});
      if(kind==='output-limit')throw Object.assign(Error('x'),{code:'OUTPUT_LIMIT'});
      if(kind==='engine')throw Object.assign(Error('x'),{code:'ENGINE_EXIT',exitCode:1,stderr:'PRIVATE'});
      if(kind==='empty')return {stdout:''};if(kind==='invalid')return {stdout:'not json'};
      const report=JSON.parse(valid());
      if(kind==='wrong-notice')report.notice='no';if(kind==='wrong-profile')report.profile='no';if(kind==='wrong-format')report.format='no';
      return {stdout:JSON.stringify(report)};
    }};
    await assert.rejects(runLuraph(input,output,opts),{code:kind==='timeout'?'ETIMEDOUT':kind==='output-limit'?'OUTPUT_LIMIT':'LURAPH_FAILED'});
    assert.equal(fs.existsSync(output),false);
  });
});
test('unsupported input is reported without raw worker text',async()=>withFiles(async({dir,input,output})=>{
  await assert.rejects(runLuraph(input,output,{tmpDir:dir}),{code:'LURAPH_DECODE_UNAVAILABLE'});
  assert.equal(fs.existsSync(output),false);
}));
test('existing files, symlinks and same-path output are never replaced or deleted',async()=>withFiles(async({dir,input,output})=>{
  await fs.promises.writeFile(output,'old');await assert.rejects(runLuraph(input,output,{tmpDir:dir}),{code:'LURAPH_FAILED'});
  assert.equal(fs.readFileSync(output,'utf8'),'old');await fs.promises.rm(output);
  await fs.promises.symlink(input,output);await assert.rejects(runLuraph(input,output,{tmpDir:dir}),{code:'LURAPH_FAILED'});
  assert.equal(fs.readFileSync(input,'utf8'),'return 1');await fs.promises.rm(output);
  await assert.rejects(runLuraph(input,input,{tmpDir:dir}),{code:'LURAPH_FAILED'});
  // Simulate a competing creator between the preflight check and exclusive open.
  await assert.rejects(runLuraph(input,output,{tmpDir:dir,runProcess:async()=>{fs.writeFileSync(output,'racer');return {stdout:valid()};}}),{code:'LURAPH_FAILED'});
  assert.equal(fs.readFileSync(output,'utf8'),'racer');
}));
for(const version of ['v1','v2','v3','v4','v5.1']) test(`worker statically dumps real ${version} sample`,{skip:!process.env.LURAPH_LEGACY_SAMPLES},async()=>withFiles(async({dir,input,output})=>{
  await fs.promises.copyFile(path.join(process.env.LURAPH_LEGACY_SAMPLES,`${version}.lua`),input);
  const before=await fs.promises.readFile(input);const result=await runLuraph(input,output,{tmpDir:dir});
  assert.equal(result.partialKind,'luraph-constants');
  const data=JSON.parse(await fs.promises.readFile(output,'utf8'));assert.equal(data.format,`Luraph ${version} constant pool`);
  assert.deepEqual(await fs.promises.readFile(input),before);
}));

test('real worker enforces the output capture limit', {skip:!process.env.LURAPH_LEGACY_SAMPLES},async()=>withFiles(async({dir,input,output})=>{
  await fs.promises.copyFile(path.join(process.env.LURAPH_LEGACY_SAMPLES,'v3.lua'),input);
  await assert.rejects(runLuraph(input,output,{tmpDir:dir,maxOutputBytes:1024}),{code:'OUTPUT_LIMIT'});
  assert.equal(fs.existsSync(output),false);
}));
