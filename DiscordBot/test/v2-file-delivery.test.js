'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {ContainerComponent} = require('discord.js');
const download = require('../src/download');
const tools = require('../src/tools');
const inputName = 'obf_lpUyGjG30K0Otr50Wd4TkA4A23DZA95FBpJn2PsYz5LvAl827KD9boM904iM6NO1.lua';
download.downloadFromUrl = async () => ({buffer:Buffer.from('return 1'), name:inputName});
tools.runTool = async (key, _input, output) => {
  fs.writeFileSync(output, 'return 1\n');
  if (key === 'exfuscator') {
    const readable = output + '.readable.lua';
    fs.writeFileSync(readable, 'return 2\n');
    return {partialAnalysis:true,partialKind:'exfuscator-candidate',outputPath:output,
      exfInputKind:'partial',syntax:'lua52',exfLift2srcCandidate:{outputPath:readable}};
  }
  return {syntax:'lua51'};
};
const {handleMessage} = require('../src/index');
function responseComponent(name, i = 0) {
  return {type:13,name,size:9,file:{url:`https://cdn.discordapp.com/attachments/100/20${i}/${encodeURIComponent(name)}`,attachment_id:`20${i}`}};
}
async function exercise(command, id, responder) {
  const sends=[], deleted=[];
  const channel={send:async payload=>{
    sends.push(payload);
    if (payload.files) for (const f of payload.files) assert.ok(fs.readFileSync(f.attachment).length);
    return responder(payload, sends.length, deleted);
  }};
  await handleMessage({content:`${command} https://example.org/sample.lua`,attachments:{values:()=>[]},
    author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,
    reply:async()=>({channel,delete:async()=>deleted.push('status')})});
  return {sends,deleted};
}
test('V2 resolved File component is accepted even with an empty message attachments collection',async()=>{
  const {sends,deleted}=await exercise('.lob','v2-file-one',(payload,_n,deleted)=>{
    assert.equal(payload.files.length,1);
    const name=payload.files[0].name;
    assert.equal(payload.components[0].components.find(x=>x.type===13).file.url,`attachment://${name}`);
    return {attachments:new Map(),components:[new ContainerComponent({type:17,components:[responseComponent(name)]})],
      delete:async()=>deleted.push('result')};
  });
  assert.equal(sends.length,1);assert.deepEqual(deleted,['status']);
  assert.ok(sends[0].flags & (1<<15));assert.equal(sends[0].content,undefined);assert.equal(sends[0].embeds,undefined);
});
test('all files in a multi-file V2 response must be resolved, including mixed response forms',async()=>{
  const {sends,deleted}=await exercise('.exf','v2-file-two',(payload,_n,deleted)=>{
    assert.equal(payload.files.length,2);
    const [a,b]=payload.files.map(f=>f.name);
    return {attachments:new Map([['100',{name:a}]]),components:[{type:17,components:[responseComponent(b,1)]}],
      delete:async()=>deleted.push('result')};
  });
  assert.equal(sends.length,1);assert.deepEqual(deleted,['status']);
});
test('an unresolved or incomplete component response is not mistaken for a successful upload',async()=>{
  const {sends,deleted}=await exercise('.exf','v2-file-missing',(payload,_n,deleted)=>{
    if (!payload.files) return {};
    const [a,b]=payload.files.map(f=>f.name);
    return {attachments:new Map(),components:[new ContainerComponent({type:17,components:[responseComponent(a),
      {type:13,file:{url:`attachment://${b}`}}]})],delete:async()=>deleted.push('result')};
  });
  assert.equal(sends.length,3);assert.deepEqual(deleted,['result','result','status']);
  assert.match(JSON.stringify(sends[2].components),/ATTACHMENT_UPLOAD_FAILED/);
  assert.ok(sends.every(x=>x.flags & (1<<15)));assert.ok(sends.every(x=>x.content===undefined));
});
test('a resolved wrong filename does not satisfy the requested file and retries',async()=>{
  const {sends,deleted}=await exercise('.lob','v2-file-wrong-name',(payload,n,deleted)=>{
    const name=n===1?'other.lua':payload.files[0].name;
    return {attachments:new Map(),components:[{type:17,components:[responseComponent(name)]}],delete:async()=>deleted.push('result')};
  });
  assert.equal(sends.length,2);assert.deepEqual(deleted,['result','status']);
});
