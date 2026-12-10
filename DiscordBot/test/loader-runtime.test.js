'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createLoaderRuntime, resolvePlaceNames, candidate}=require('../src/loader-runtime');

test('engine adapter preserves raw input, rejects partial Luraph, and cleans temporary files', async () => {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'loader-runtime-'));
  try {
    const calls=[];
    const runtime=createLoaderRuntime({dir, runner:async (engine,input,output,opts)=>{
      calls.push([engine,await fs.readFile(input,'utf8'),opts.runtime]);
      await fs.writeFile(output, 'return 42');
      return engine==='luraph' ? {luraphMode:'vm_analysis',inspectionOnly:true} : {size:9};
    }});
    assert.equal(await runtime.deobfuscate('luraph','input'),null);
    assert.deepEqual(await runtime.deobfuscate('moonsec','input'),{kind:'candidate',source:'return 42'});
    assert.deepEqual(await runtime.observe('input'),{source:'return 42'});
    assert.equal(calls[2][2], 'luau');
    assert.deepEqual(await fs.readdir(dir),[]);
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});

test('unavailable names stay unknown and universe names remain advisory',async()=>{
  const places=[{placeId:'123',url:'https://example.org/a'},{placeId:'456',url:'https://example.org/b'}];
  const fetcher=async url=>{
    if(url.includes('/places/456/')) throw new Error('offline');
    if(url.includes('/places/')) return {status:200,buffer:Buffer.from('{"universeId":7}')};
    return {status:200,buffer:Buffer.from('{"data":[{"id":7,"name":"Test game"}]}')};
  };
  const results=await resolvePlaceNames(places,{fetcher});
  assert.equal(results[0].name,'Test game'); assert.equal(results[1].name,null);
});

test('candidate check does not promote a protected Luraph wrapper',()=>{
  for(const mode of ['unchanged','formatted_wrapper','vm_analysis','partial_candidate']) assert.equal(candidate({luraphMode:mode,inspectionOnly:true},'luraph'),false);
  assert.equal(candidate({luraphMode:'candidate',inspectionOnly:true},'luraph'),true);
  assert.equal(candidate({inspectionOnly:true},'moonsec'),false);
});

test('safe mode blocks actual execution-backed adapters before processing source',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'loader-safe-'));
  const previous=process.env.SAFE_MODE;process.env.SAFE_MODE='1';
  try {
    const runtime=createLoaderRuntime({dir});
    await assert.rejects(runtime.deobfuscate('luraph','return 1'),e=>e.code==='SAFE_MODE');
    await assert.rejects(runtime.observe('return 1'),e=>e.code==='SAFE_MODE');
    assert.deepEqual(await fs.readdir(dir),[]);
  } finally {
    if(previous===undefined) delete process.env.SAFE_MODE; else process.env.SAFE_MODE=previous;
    await fs.rm(dir,{recursive:true,force:true});
  }
});

test('simulated place IDs stay fixed while session and HWID are fresh per run',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'loader-identity-'));
  try {
    const identities=[];
    const runtime=createLoaderRuntime({dir,runner:async (engine,input,output,options)=>{
      identities.push(options.simulationIdentity); await fs.writeFile(output,'-- observed'); return {size:11};
    }});
    await runtime.observe('input','12345'); await runtime.observe('input','12345');
    assert.equal(identities[0].placeId,12345); assert.equal(identities[1].placeId,12345);
    assert.notEqual(identities[0].jobId,identities[1].jobId);assert.notEqual(identities[0].hwid,identities[1].hwid);
    assert.equal(identities[0].gameId,undefined);
    await assert.rejects(runtime.observe('input','9007199254740992'));
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});

test('runtime enforces one shared analysis deadline and does not start a new engine late',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'loader-deadline-'));
 try {
  let calls=0;
  const runtime=createLoaderRuntime({dir,timeoutMs:1,runner:async()=>{calls++;}});
  await new Promise(r=>setTimeout(r,10));
  await assert.rejects(runtime.deobfuscate('moonsec','input'),e=>e.code==='ETIMEDOUT');
  assert.equal(calls,0);assert.deepEqual(await fs.readdir(dir),[]);
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('disabled environment logger cannot run even with an injected runner',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'loader-disabled-'));
 const previous=process.env.DISABLE_ENV_LOGGER; process.env.DISABLE_ENV_LOGGER='1';
 try {
  let calls=0;const runtime=createLoaderRuntime({dir,runner:async()=>{calls++;}});
  assert.equal(await runtime.observe('return 1'),null);assert.equal(calls,0);
 } finally {
  if(previous===undefined) delete process.env.DISABLE_ENV_LOGGER;else process.env.DISABLE_ENV_LOGGER=previous;
  await fs.rm(dir,{recursive:true,force:true});
 }
});
