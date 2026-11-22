'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
const {t}=require('../src/i18n');
let selected, selectedOptions;
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'sample.lua'});
tools.runTool=async (key,_input,output,options)=>{
  selected=key; selectedOptions=options;
  const data='return 42\n'; fs.writeFileSync(output,data);
  return {provider:'local',size:Buffer.byteLength(data)};
};
const {handleMessage}=require('../src/index');
test('Discord .gof returns one reconstructed Lua file, not an inspection report',async()=>{
  const sends=[],channel={send:async payload=>{sends.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content:'.gof https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-message-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(selected,'goofy'); assert.equal(selectedOptions.skipGoofyDecompiler,false);
  assert.equal(sends.length,1); assert.equal(sends[0].files.length,1);
  assert.match(sends[0].files[0].name,/\.goofy\.deobfuscated\.lua$/);
  assert.match(sends[0].contents,/return 42/); assert.doesNotMatch(sends[0].contents,/inspection_only_not_deobfuscated/);
  assert.ok(JSON.stringify(sends[0].components).includes(t('status_goofy_note','en')));
  assert.deepEqual(sends[0].allowedMentions,{parse:[]});
});
