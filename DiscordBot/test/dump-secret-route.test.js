'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dump-route-secret-'));process.env.ACCESS_STATE_PATH=path.join(dir,'state.json');
const sentinel='not-a-real-discord-token-4938484192';process.env.DISCORD_TOKEN=sentinel;
let data=Buffer.from(`print(${JSON.stringify(sentinel)})`);
require('../src/download').downloadFromUrl=async()=>({buffer:data,name:'input.lua'});
const {handleMessage}=require('../src/index');
test.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
test('Discord dump does not attach or display a configured secret in output',async()=>{
 const sent=[];const channel={send:async p=>{sent.push(p);return {attachments:{size:p.files?.length||0}};}};
 const msg={content:'.dump --legacy https://example.org/input.lua',author:{id:'123456789012345678',bot:false},guildId:'1562196937506295928',channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>({channel,delete:async()=>{},edit:async p=>{sent.push(p);return {};}})};
 await handleMessage(msg);const visible=JSON.stringify(sent);
 assert.match(visible,/withheld by the configured-secret safety check/);assert.doesNotMatch(visible,new RegExp(sentinel));
 assert.ok(sent.every(p=>!p.files?.length));
});
