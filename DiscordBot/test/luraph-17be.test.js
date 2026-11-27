'use strict';
// Optional real-sample regression. The bot may run the input in its fail-closed sandbox.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const crypto=require('node:crypto');
const os=require('node:os');
const path=require('node:path');
const Parser=require('tree-sitter');
const Luau=require('tree-sitter-luau');
const {runLuraph}=require('../src/luraph');
const sample=process.env.LURAPH_17BE_SAMPLE;

test('real v14.7 sample with invalid string method syntax safely falls back', {skip:!sample,timeout:110000}, async t=>{
  const input=await fs.readFile(sample);
  assert.equal(input.length,596434);
  assert.equal(crypto.createHash('sha256').update(input).digest('hex'),'7a1755024887f64d8c6e6bd7165c91e598b6bf6374cac9dcd909eff6d9923c91');
  const parser=new Parser();parser.setLanguage(Luau);
  const root=parser.parse(input.toString('utf8')).rootNode;
  assert.equal(root.hasError,true);
  assert.equal(root.descendantForPosition({row:2,column:593868}).type,':');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'lph-17be-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const output=path.join(dir,'output.lua');
  const result=await runLuraph(sample,output);
  assert.equal(result.luraphMode,'unchanged');
  assert.deepEqual(await fs.readFile(output),input);
});
