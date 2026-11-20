'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const {t}=require('../src/i18n');
const sample=process.env.GOOFY_V13_SAMPLE;
download.downloadFromUrl=async()=>({buffer:fs.readFileSync(sample),name:'sample.lua'});
const {handleMessage}=require('../src/index');
test('private v13 sample produces one warned structured Luau candidate end-to-end',
  {skip:!sample||!process.env.GOOFY_DEPS||process.getuid?.()===0,timeout:30000},async()=>{
    const sent=[],channel={send:async payload=>{sent.push({name:payload.files[0].name,count:payload.files.length,
      content:fs.readFileSync(payload.files[0].attachment,'utf8'),components:JSON.stringify(payload.components)});return {};}};
    const edits=[];
    await handleMessage({content:'.gof https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-v13-real-e2e',bot:false},guildId:null,channelId:'c',channel,
      reply:async()=>({channel,edit:async payload=>{edits.push(payload);return {};},delete:async()=>{}})});
    assert.equal(sent.length,1,'expected one attachment, not an error');
    assert.equal(sent[0].count,1);
    assert.match(sent[0].name,/\.goofy-v13\.unverified-candidate\.luau$/);
    assert.ok(sent[0].content.startsWith('-- GoofyScrator V13.3 BETA - UNVERIFIED STRUCTURED LUAU CANDIDATE\n'));
    assert.ok(sent[0].content.includes('local L_'));
    assert.ok(!sent[0].content.includes('factories['));
    assert.ok(!sent[0].content.includes('cells['));
    assert.ok(sent[0].components.includes(t('status_goofy_luau_note','en')));
    // No input strings or candidate data are logged.
  });
