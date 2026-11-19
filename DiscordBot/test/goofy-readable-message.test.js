'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const download=require('../src/download');download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'input.lua'});
const tools=require('../src/tools');
tools.runTool=async (_key,_input,out)=>{
  fs.writeFileSync(out,'original guard\n'); const candidate=out+'.candidate.lua';
  fs.writeFileSync(candidate,'-- UNVERIFIED GOOFY READING CANDIDATE; NOT THE ORIGINAL PROGRAM.\n-- Heuristic payload view: a matched guard bundle, including calls and early returns, was removed.\n-- This can change errors, side effects and execution paths; the original output is the authoritative reference.\n-- Arena Goofy v11 reconstructed source; behavior not verified.\n\nprint(1)');
  return {size:15,goofyReadableCandidate:{outputPath:candidate,size:42},universalScan:{status:'unavailable'}};
};
const {handleMessage}=require('../src/index');const {t}=require('../src/i18n');
test('.gof attaches both main output and explicitly unverified reading candidate',async()=>{
  const sent=[],channel={send:async payload=>{sent.push({...payload, contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});return {};}};
  await handleMessage({content:'.gof https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'goofy-readable-msg',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,2);assert.match(sent[0].files[1].name,/\.readable-candidate\.lua$/);
  assert.equal(sent[0].contents[0],'-- This File Deobfuscation By Arena Devs,\n\noriginal guard\n');
  assert.equal(sent[0].contents[1],'-- This File Deobfuscation By Arena Devs,\n\nprint(1)');
  assert.ok(JSON.stringify(sent[0].components).includes(t('status_goofy_readable_candidate','en')));
  assert.ok(JSON.stringify(sent[0].components).includes(t('status_universal_unavailable','en')));
});
