'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), crypto=require('node:crypto'),os=require('node:os'),path=require('node:path');
const {runIronBrew2}=require('../src/ironbrew2-edition');
const {cleanIronBrewSource}=require('../src/ironbrew2-cleaner');
const sample=process.env.IB2_PUBLIC_045A;
const download=require('../src/download');
download.downloadFromUrl=async()=>({buffer:fs.readFileSync(sample),name:'input.lua'});
const {handleMessage}=require('../src/index');

test('direct bot message delivers the package result with validated cleanup when available',
  {skip: !sample || !process.env.IB2_EXECUTABLE}, async()=>{
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(sample)).digest('hex'), '045a98b481e5b500baea5c2c8e7f5f9b4271e157c7f3d85c31bb392feaa9d88d');
  const sent=[],edits=[];
  const channel={send:async payload=>{sent.push({payload,files:(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}))});return {attachments:{size:payload.files?.length||0}};}};
  const status={id:'status-ib2-package',channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  await handleMessage({content:'.ib2 https://example.org/input.lua',author:{id:'ib2-package-user',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status});
  assert.equal(sent.length,1,JSON.stringify(edits));assert.deepEqual(sent[0].files.map(x=>x.name),['input.deobfuscated.lua']);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ib2-original-compare-'));
  try {
    const result=await runIronBrew2(sample,path.join(dir,'out.lua'),{tmpDir:dir});
    const raw=fs.readFileSync(result.outputPath);
    assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),'1e27eca27ba6150c406c936d5e1fab5e560ee2b0c66bd6e1e96ec94538006654');
    const clean=await cleanIronBrewSource(raw,path.resolve(__dirname,'../..'));
    assert.deepEqual(sent[0].files[0].bytes,clean?.data||raw);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
