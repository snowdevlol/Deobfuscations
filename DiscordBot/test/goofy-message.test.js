'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
const {t}=require('../src/i18n');
let selected;
const report={status:'inspection_only_not_deobfuscated',decoded_bytes:512,second_stage_transport_bytes:128,serialized_values:27,root_fields:8,
  bootstrap_vm:{prototypes:3,blocks:17,edges:15,unreachable_blocks:0,slots:22,referenced_slots:18},
  constant_types:{eager_string:2},tag_counts:{'138':2}};
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'sample.lua'});
tools.runTool=async (key,_input,output)=>{selected=key;const data=JSON.stringify(report);fs.writeFileSync(output,data);return {provider:'local',size:Buffer.byteLength(data),inspectionOnly:true,inspectionStatus:report.status};};
const {handleMessage}=require('../src/index');
test('Discord .gof returns only a clearly labelled Goofy v13.3 inspection report',async()=>{
  const sends=[],channel={send:async payload=>{sends.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
  await handleMessage({content:'.gof https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-message-test',bot:false},guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(selected,'goofy-v13-inspect');assert.equal(sends.length,1);assert.equal(sends[0].files.length,1);
  assert.match(sends[0].files[0].name,/\.json$/);assert.match(sends[0].contents,/inspection_only_not_deobfuscated/);
  assert.doesNotMatch(sends[0].files[0].name,/\.lua$/);
  const body=JSON.stringify(sends[0].components);
  assert.ok(body.includes(t('status_goofy_v13_inspection_title','en')));
  assert.ok(body.includes(t('status_goofy_v13_inspection','en')));
  assert.deepEqual(sends[0].allowedMentions,{parse:[]});
});
