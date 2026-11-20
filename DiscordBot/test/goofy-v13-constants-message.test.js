'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
const {t}=require('../src/i18n');
download.downloadFromUrl=async()=>({buffer:Buffer.from('synthetic'),name:'sample.lua'});
tools.runTool=async (_key,_input,out)=>{
  const partial=out+'.v13.candidate.luau';
  fs.writeFileSync(partial,'-- GoofyScrator V13.3 BETA - UNVERIFIED LUAU CANDIDATE; NOT A RECOVERED PROGRAM\ndo error("disabled") end\n');
  return {partialAnalysis:true,partialKind:'candidate',analysisStatus:'UNVERIFIED_LUAU_CANDIDATE',goofyCandidateLuau:true,outputPath:partial};
};
const {handleMessage}=require('../src/index');
test('.gof attaches one labelled disabled Luau candidate',async()=>{
  const sent=[],channel={send:async payload=>{sent.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content:'.gof https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-constants-msg',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].name,/\.goofy-v13\.unverified-candidate\.luau$/);
  assert.match(sent[0].contents,/^-- GoofyScrator V13\.3 BETA - UNVERIFIED LUAU CANDIDATE/);
  const components=JSON.stringify(sent[0].components);
  assert.ok(components.includes(t('status_goofy_luau_title','en')));
  assert.ok(components.includes(t('status_goofy_luau_note','en')));
  assert.doesNotMatch(components,/Deobfuscation complete/i);
  assert.deepEqual(sent[0].allowedMentions,{parse:[]});
});
