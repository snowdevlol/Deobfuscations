'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const tools = require('../src/tools');
download.downloadFromUrl = async () => ({buffer:Buffer.from('synthetic'), name:'sample.luau'});
tools.runTool = async (key, input, output) => {
  assert.equal(key,'psu');
  fs.writeFileSync(output,'-- PSU READING CANDIDATE\nreturn 1\n');
  const raw = output + '.raw.lua';
  fs.writeFileSync(raw,'-- PSU devirtualized Lua 5.1; unverified reconstruction.\nreturn 1\n');
  return {syntax:'lua51',psuRawCandidate:{outputPath:raw}};
};
const {handleMessage} = require('../src/index');
test('Discord .psu sends candidate and raw output with a warning and Lua extension', async () => {
  const sends = [], channel = {send:async payload=>{
    sends.push({...payload, contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});
    return {};
  }};
  await handleMessage({content:'.psu https://example.org/sample.luau', attachments:{values:()=>[]}, author:{id:'psu-message-test',bot:false}, guildId:null,channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sends.length,1);
  assert.equal(sends[0].files.length,2);
  assert.match(sends[0].files[0].name,/\.lua$/);
  assert.match(sends[0].files[1].name,/\.psu\.unluac\.lua$/);
  assert.match(sends[0].contents[0],/PSU READING CANDIDATE/);
  assert.match(sends[0].contents[1],/PSU devirtualized/);
  assert.match(JSON.stringify(sends[0].components),/Unverified PSU reading candidate/);
});
