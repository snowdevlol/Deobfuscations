'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const download = require('../src/download');
const tools = require('../src/tools');
const pipeline = require('../src/decomplier-pipeline');
const originalRun = tools.runTool;
const originalPipeline = pipeline.runDecomplier;
const header = '-- UNVERIFIED PARTIAL CANDIDATE; NOT THE ORIGINAL PROGRAM.\n';
const candidate = header + '-- UNRESOLVED: guards and control flow.\nlocal environment = ...\nenvironment["synthetic"]("value")\n';
download.downloadFromUrl = async () => ({buffer:Buffer.from('return 1'), name:'sample.lua'});
let mockRun, mockPipeline;
tools.runTool = (...args) => mockRun(...args);
pipeline.runDecomplier = (...args) => mockPipeline(...args);
const {handleMessage} = require('../src/index');

async function send(command, id) {
  const sent = [], edits = [];
  const channel = {send:async payload => {sent.push({...payload, contents:fs.readFileSync(payload.files[0].attachment,'utf8')}); return {};}};
  await handleMessage({content:command+' https://example.org/sample.lua', attachments:{values:()=>[]},
    author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,
    reply:async()=>({channel,edit:async p=>{edits.push(p);return {};},delete:async()=>{}})});
  return {sent, edits};
}

test('.gof and --raw attach one partial Lua with explicit warning', async () => {
  mockRun = async (_key,_input,out) => {
    fs.writeFileSync(out,candidate);
    return {partialAnalysis:true, partialKind:'goofy-final-candidate', outputPath:out};
  };
  for (const [i,cmd] of ['.gof','.gof --raw'].entries()) {
    const {sent}=await send(cmd, 'partial-goofy-'+i);
    assert.equal(sent.length,1); assert.equal(sent[0].files.length,1);
    assert.match(sent[0].files[0].name,/\.goofy\.partial-candidate\.lua$/);
    assert.equal(sent[0].contents,candidate);
    const status=JSON.stringify(sent[0].components);
    assert.match(status,/Unverified partial Goofy candidate/);
    assert.match(status,/not the original program/i);
    assert.match(status,/decoder binding/i);
  }
});

test('.decomplier displays a Goofy partial as partial Lua, not decompiled source', async () => {
  mockPipeline=async (_input,out)=>{fs.writeFileSync(out,candidate);return {family:'Goofy',mode:'partial-candidate'};};
  const {sent}=await send('.decomplier','partial-decomplier');
  assert.equal(sent.length,1);assert.match(sent[0].files[0].name,/\.goofy\.partial-candidate\.lua$/);
  assert.equal(sent[0].contents,candidate);
  assert.match(JSON.stringify(sent[0].components),/Unverified partial Goofy candidate/);
});

const deps = process.env.GOOFY_DEPS || path.resolve(__dirname,'../../GoofyScrator/.bot-deps');
const available=process.platform==='linux' && process.getuid?.()!==0 && fs.existsSync('/usr/bin/python3.11') && fs.existsSync(path.join(deps,'luaparser')) && fs.existsSync(path.join(deps,'lupa'));
const sample=process.env.GOOFY_FINAL_SAMPLE;
test('private V11 sample is statically extracted in the real bot sandbox, never run as Lua', {skip:!available||!sample,timeout:60000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-final-static-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const output=path.join(dir,'result.lua');
  const result=await originalRun('goofy',sample,output,{timeoutMs:45000,tmpDir:dir});
  assert.equal(result.partialAnalysis,true);assert.equal(result.partialKind,'goofy-final-candidate');
  assert.equal(result.goofyReadableCandidate,undefined);
  const data=fs.readFileSync(output,'utf8');
  assert.ok(data.startsWith(header));assert.match(data,/UNRESOLVED: control flow/);
  assert.match(data,/environment\["print"\]\("Hello World"\)/);
  const result2=await originalPipeline(sample,path.join(dir,'decomplier.lua'),{timeoutMs:45000,tmpDir:dir});
  assert.equal(result2.mode,'partial-candidate');
  assert.equal(fs.readFileSync(path.join(dir,'decomplier.lua'),'utf8'),data);
  // Modifying the known wrapper invalidates its fingerprint. It must not be
  // passed to the legacy engine or yield a candidate.
  const bad=path.join(dir,'bad.lua'), badOut=path.join(dir,'bad-output.lua');
  const input=fs.readFileSync(sample,'utf8');
  fs.writeFileSync(bad,input.replace('goofyscator.lua.cz','unknown.example'));
  await assert.rejects(originalRun('goofy',bad,badOut,{timeoutMs:45000,tmpDir:dir}),{code:'GOOFY_UNSUPPORTED_PROFILE'});
  assert.equal(fs.existsSync(badOut),false);
});

const newSample = process.env.GOOFY_NEW_PROFILE_SAMPLE;
test('a different private IIFE profile is rejected by the static reader, without Lua execution', {skip:!available||!newSample,timeout:45000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'goofy-unknown-profile-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const output=path.join(dir,'candidate.lua');
  await assert.rejects(originalRun('goofy',newSample,output,{timeoutMs:40000,tmpDir:dir}),{code:'GOOFY_UNSUPPORTED_PROFILE'});
  assert.equal(fs.existsSync(output),false);
});

test('.gof reports unsupported VM profile without a file',async()=>{
  mockRun=async()=>{throw Object.assign(new Error('unsupported'),{code:'GOOFY_UNSUPPORTED_PROFILE'});};
  const {sent,edits}=await send('.gof','unsupported-profile-msg');
  assert.equal(sent.length,0);assert.ok(edits.length);
  assert.match(JSON.stringify(edits),/VM wrapper or instruction sequence is not supported/i);
});
