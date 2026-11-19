'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
const {t}=require('../src/i18n');
download.downloadFromUrl=async()=>({buffer:Buffer.from('synthetic'),name:'sample.lua'});
tools.runTool=async (_key,_input,out)=>{
  const partial=out+'.v13.constants.txt';
  fs.writeFileSync(partial,'GOOFY V13.3 - PARTIAL UNVERIFIED CANDIDATE CONSTANTS\nL1: candidate string\n');
  return {partialAnalysis:true,partialKind:'constants',analysisStatus:'UNVERIFIED_CONSTANTS',goofyCandidateConstants:true,outputPath:partial};
};
const {handleMessage}=require('../src/index');
test('.gof attaches one labelled candidate constants file, not source',async()=>{
  const sent=[],channel={send:async payload=>{sent.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content:'.gof https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-constants-msg',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].name,/\.goofy-v13\.unverified-constants\.txt$/);
  assert.match(sent[0].contents,/^GOOFY V13\.3 - PARTIAL UNVERIFIED/);
  const components=JSON.stringify(sent[0].components);
  assert.ok(components.includes(t('status_goofy_constants_title','en')));
  assert.ok(components.includes(t('status_goofy_constants_note','en')));
  assert.doesNotMatch(components,/Deobfuscation complete/i);
  assert.deepEqual(sent[0].allowedMentions,{parse:[]});
});
