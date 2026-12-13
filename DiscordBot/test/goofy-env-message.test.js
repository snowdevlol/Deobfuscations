'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const download=require('../src/download');const tools=require('../src/tools');
download.downloadFromUrl=async()=>({buffer:Buffer.from('print(1)'),name:'sample.luau'});
let receivedOptions, curveLimited=false;
tools.runTool=async(key,_input,output,options)=>{receivedOptions=options;assert.equal(key,'goofyenv');const data='-- partial simulated trace\nerror(\"Do not execute\")\n';fs.writeFileSync(output,data);return {outputPath:output,logger:'goofy-env',observationStatus:'runtime_error',curveLimited,size:Buffer.byteLength(data)};};
const {handleMessage}=require('../src/index');
test('.gof14 delivers Luau observation and displays stopped status',async()=>{
 const sends=[],channel={send:async payload=>{sends.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
 await handleMessage({content:'.gof14 https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-env-test',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(sends.length,1);assert.match(sends[0].files[0].name,/\.goofy\.environment\.luau$/);assert.match(sends[0].contents,/partial simulated trace/);assert.match(JSON.stringify(sends[0].components),/runtime_error/);assert.match(JSON.stringify(sends[0].components),/not deobfuscated source/);
 assert.match(JSON.stringify(sends[0].components),/Partial simulated environment trace/);assert.doesNotMatch(JSON.stringify(sends[0].components),/Constants only/);
});
test('.gofenv is routed by the existing bot and returns a Luau observation',async()=>{
 const sends=[],channel={send:async payload=>{sends.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
 await handleMessage({content:'.gofenv https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-env-alias-test',bot:false},guildId:'1562196937506295928',channelId:'alias-c',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(sends.length,1);assert.match(sends[0].files[0].name,/\.goofy\.environment\.luau$/);assert.match(sends[0].contents,/partial simulated trace/);assert.match(JSON.stringify(sends[0].components),/runtime_error/);
});
test('.gofenv --raw passes the raw trace option through the bot',async()=>{
 const sends=[],channel={send:async payload=>{sends.push(payload);return {};}};
 await handleMessage({content:'.gofenv --raw https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-env-raw-test',bot:false},guildId:'1562196937506295928',channelId:'raw-c',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(sends.length,1);assert.equal(receivedOptions.rawGoofyEnv,true);
});
test('curve approximation warning is shown in the Goofyscator result',async()=>{
 const sends=[],channel={send:async payload=>{sends.push(payload);return {};}};curveLimited=true;
 try {
  await handleMessage({content:'.gofenv https://example.org/sample.lua',attachments:{values:()=>[]},author:{id:'goofy-env-curve-test',bot:false},guildId:'1562196937506295928',channelId:'curve-c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sends.length,1);assert.match(JSON.stringify(sends[0].components),/approximate simulated math/);
 } finally {curveLimited=false;}
});
