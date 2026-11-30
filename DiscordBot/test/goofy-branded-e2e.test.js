'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const deps=process.env.GOOFY_DEPS || path.join(root,'GoofyScrator/.bot-deps');
const available=process.platform==='linux' && fs.existsSync('/usr/bin/python3.11') && fs.existsSync(path.join(deps,'lupa'));
const download=require('../src/download');
download.downloadFromUrl=async()=>({buffer:fs.readFileSync(path.join(root,'GoofyScrator/results/v11-validated/obfuscated (13).txt')),name:'sample.txt'});
const {handleMessage}=require('../src/index');
test('real Goofy sample yields only the branded reconstructed Lua', {skip:!available,timeout:30000},async()=>{
  const sent=[],channel={send:async payload=>{sent.push({...payload,contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});return {attachments:{size:payload.files.length}};}};
  await handleMessage({content:'.gof https://example.org/sample.txt',attachments:{values:()=>[]},author:{id:'real-gof-brand-e2e',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
  assert.equal(sent.length,1); assert.equal(sent[0].files.length,1);
  assert.equal(sent[0].files[0].name,'sample.goofy.deobfuscated.lua');
  assert.match(sent[0].contents[0],/^-- =+\n--  Reconstructed by Arena Deobfuscations\n[^\n]*\n-- =+\n\ntask\.defer/);
  assert.match(JSON.stringify(sent[0].components),/unverified/i);
});
