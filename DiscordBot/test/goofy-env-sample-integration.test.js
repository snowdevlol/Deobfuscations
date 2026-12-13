'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sandbox=process.env.PSU_LOGGER_TEST_BWRAP;
const sample=process.env.GOOFY_SAMPLE_PATH;
// Only the download is stubbed. The real bot router, tool dispatcher and
// bubblewrap-isolated logger all run on the supplied local sample.
test('.gofenv bot delivers the attached sample observation end to end', {skip:!sandbox||!sample,timeout:60000},async()=>{
 process.env.PSU_LOGGER_BWRAP=sandbox;
 require('../src/download').downloadFromUrl=async()=>({buffer:fs.readFileSync(sample),name:'hello_world.protected.lua'});
 const {handleMessage}=require('../src/index');
 const sends=[],channel={send:async payload=>{sends.push({...payload,contents:fs.readFileSync(payload.files[0].attachment,'utf8')});return {};}};
 await handleMessage({content:'.gofenv https://example.org/fixture.lua',attachments:{values:()=>[]},author:{id:'goofy-real-sandbox-test',bot:false},guildId:'1562196937506295928',channelId:'test-channel',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(sends.length,1);
 assert.match(sends[0].files[0].name,/\.goofy\.environment\.luau$/);
 assert.match(sends[0].contents,/print\("Hello,, world!"\)/);
 assert.match(sends[0].contents,/Observation complete: no/);
 assert.match(JSON.stringify(sends[0].components),/not deobfuscated source/);
});
