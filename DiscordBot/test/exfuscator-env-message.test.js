'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
const {t}=require('../src/i18n');
let received, receivedOptions;
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'input.lua'});
tools.runTool=async (engine,_input,output,options)=>{
  received=engine; receivedOptions=options;
  fs.writeFileSync(output,'-- ExFuscator Env: simulated partial behavioral trace\nprint(1)\n');
  return {outputPath:output, syntax:'luau', diagnostic:{status:'completed',taskErrors:0},partialAnalysis:true,partialKind:'exf-env-trace', ...(options.compat ? {compat:true} : {}), exploration:{completed:2,attempted:4,errors:1,skipped:0,timeouts:1,limited:true}};
};
const {handleMessage}=require('../src/index');

test('separate .exfenv command attaches only Luau and warns about simulation',async()=>{
  const sends=[]; const channel={send:async payload=>{sends.push(payload);return {}}};
  const message={content:'.exfenv https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'exf-env-message',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})};
  await handleMessage(message);
  assert.equal(received,'exfenv');
  assert.equal(sends.length,1);
  assert.equal(sends[0].files.length,1);
  assert.match(sends[0].files[0].name,/\.luau$/);
  assert.ok(JSON.stringify(sends[0]).includes(t('status_exfenv_note','en')));
  assert.deepEqual(sends[0].allowedMentions,{parse:[]});
});

test('.exfenv --explore enables synthetic replays and labels them',async()=>{
  const sends=[]; const channel={send:async payload=>{sends.push(payload);return {}}};
  const message={content:'.exfenv --explore https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'exf-env-explore-message',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})};
  await handleMessage(message);
  assert.equal(received,'exfenv');
  assert.equal(receivedOptions.exploreEvents,true);
  assert.equal(sends.length,1);
  assert.match(sends[0].files[0].name,/\.luau$/);
  assert.ok(JSON.stringify(sends[0]).includes(t('status_exfenv_explore','en',{completed:2,attempted:4,errors:1,skipped:0,timeouts:1})));
  assert.ok(JSON.stringify(sends[0]).includes(t('status_dump_limits','en')));
});

test('.exfenv --compat passes opt-in and explicitly warns about changed introspection',async()=>{
  const sends=[]; const channel={send:async payload=>{sends.push(payload);return {}}};
  const message={content:'.exfenv --compat https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'exf-env-compat-message',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})};
  await handleMessage(message);
  assert.equal(received,'exfenv');
  assert.equal(receivedOptions.compat,true);
  assert.equal(sends.length,1);
  assert.ok(JSON.stringify(sends[0]).includes(t('status_exfenv_compat','en')));
});
