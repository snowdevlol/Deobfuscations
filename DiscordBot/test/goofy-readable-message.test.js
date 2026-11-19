'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'input.lua'});
const tools=require('../src/tools');
tools.runTool=async (_key,_input,out)=>{
  const report={status:'inspection_only_not_deobfuscated',decoded_bytes:1};
  fs.writeFileSync(out,JSON.stringify(report));
  return {size:Buffer.byteLength(JSON.stringify(report)),inspectionOnly:true,
    goofyReadableCandidate:{outputPath:'/tmp/must-not-be-attached.lua',size:42}};
};
const {handleMessage}=require('../src/index');
const {t}=require('../src/i18n');
test('.gof never attaches a Lua candidate even if a result carries one',async()=>{
  const sent=[],channel={send:async payload=>{sent.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content:'.gof https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'goofy-readable-msg',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].name,/\.json$/);assert.doesNotMatch(sent[0].contents,/UNVERIFIED GOOFY READING CANDIDATE|print\(1\)/);
  const body=JSON.stringify(sent[0].components);
  assert.ok(body.includes(t('status_goofy_v13_inspection','en')));
});
