'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const download=require('../src/download');const tools=require('../src/tools');
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'sample.luau'});
tools.runTool=async(key,_input,output)=>{assert.equal(key,'goofyenv');const data=JSON.stringify({kind:'goofy-environment-observation',partial:true,trace:{diagnostics:{status:'runtime_error'}}});fs.writeFileSync(output,data);return {outputPath:output,logger:'goofy-env',observationStatus:'runtime_error',size:Buffer.byteLength(data)};};
const {handleMessage}=require('../src/index');
test('.gof14 delivers JSON observation and displays stopped status',async()=>{
 const sends=[],channel={send:async payload=>{sends.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
 await handleMessage({content:'.gof14 https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-env-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(sends.length,1);assert.match(sends[0].files[0].name,/\.goofy\.environment\.json$/);assert.equal(JSON.parse(sends[0].contents).kind,'goofy-environment-observation');assert.match(JSON.stringify(sends[0].components),/runtime_error/);assert.match(JSON.stringify(sends[0].components),/not deobfuscated source/);
});
