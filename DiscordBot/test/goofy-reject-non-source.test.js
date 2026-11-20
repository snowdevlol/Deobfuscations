'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const tools=require('../src/tools');
download.downloadFromUrl=async()=>({buffer:Buffer.from('return 1'),name:'input.lua'});
let resultFlag;
tools.runTool=async (_key,_input,out)=>{
  fs.writeFileSync(out,'{"status":"inspection_only_not_deobfuscated"}');
  return resultFlag;
};
const {handleMessage}=require('../src/index');
for (const [name, flag] of [['inspection-only report',{inspectionOnly:true}],['partial analysis',{partialAnalysis:true}]]) {
  test('.gof rejects '+name+' instead of attaching it as Lua',async()=>{
    resultFlag=flag;
    const sent=[]; const edits=[];
    const channel={send:async payload=>{sent.push(payload);return {};}};
    const status={channel,edit:async payload=>{edits.push(payload);return {};},delete:async()=>{}};
    await handleMessage({content:'.gof https://example.org/input.lua',attachments:{values:()=>[]},
      author:{id:'goofy-reject-'+name,bot:false},guildId:null,channelId:'c',channel,reply:async()=>status});
    assert.equal(sent.length,0,'no attachment should be sent');
    assert.ok(edits.length>0,'a failure must be shown');
    const body=JSON.stringify(edits);
    assert.match(body,/Goofy failed or encountered UNRESOLVED/i);
    assert.doesNotMatch(body,/inspection_only_not_deobfuscated/);
  });
}
