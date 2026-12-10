'use strict';
const test=require('node:test'); const assert=require('node:assert/strict');
const download=require('../src/download');
const detect=require('../src/detect');
const scriptHost=require('../src/script-host');
let downloads=[], hostCalls=[];
scriptHost.fetchScriptHost=async (url, max, opts)=>{hostCalls.push({url,placeId:opts.robloxId});return {buffer:Buffer.from('return 17\n'),status:200};};
download.downloadFromUrl=async url=>{downloads.push(url); return url.endsWith('/source.lua')
 ? {buffer:Buffer.from('if game.PlaceId == 123 then loadstring(game:HttpGet("https://example.org/payload"))() end'),name:'source.lua'}
 : {buffer:Buffer.from('return 42\n'),name:'payload.lua'};};
download.fetchRobloxUrl=async url=>url.includes('/universe')
  ? {status:200,buffer:Buffer.from('{"universeId":7}')}
  : {status:200,buffer:Buffer.from('{"data":[{"id":7,"name":"Example game"}]}')};
detect.detectStatic=async()=>({status:'unknown',candidates:[]});
const {handleMessage,handleLoaderSelection}=require('../src/index');
const guildId='1562196937506295928';
function request(id='loader-owner-test', url='https://example.org/payload', place='123'){
  const edits=[], sent=[];
  const channel={send:async p=>{sent.push(p);return {id:'result',attachments:{size:1}};}};
  const status={id:'loader-status',channel,delete:async()=>{},edit:async p=>{edits.push(p);return status;}};
  const input=`if game.PlaceId == ${place} then loadstring(game:HttpGet("${url}"))() end`;
  return {edits,sent,status,message:{content:`.loader \`\`\`lua\n${input}\n\`\`\``, attachments:{values:()=>[]},
    author:{id,bot:false},guildId,channelId:'c',channel,reply:async()=>status}};
}
function picker(payload){return payload.components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).find(c=>c.type===3);}
function select(id,status,menu,value='0'){
 const replies=[];return {replies,isStringSelectMenu:()=>true,customId:menu.custom_id,values:[value],guildId,
  user:{id},message:status,deferUpdate:async()=>{},reply:async p=>replies.push(p)};
}
test('loader code block retains links, picker is bound to owner and returns selected raw bytes',async()=>{
 downloads=[]; const r=request();await handleMessage(r.message);
 const menu=picker(r.edits.at(-1)); assert.ok(menu);assert.equal(menu.options[0].label,'Example game — 123'); assert.equal(downloads.length,0);
 const stranger=select('other',r.status,menu);await handleLoaderSelection(stranger);assert.equal(stranger.replies.length,1);assert.equal(downloads.length,0);
 const invalid=select(r.message.author.id,r.status,menu,'99');await handleLoaderSelection(invalid);assert.equal(invalid.replies.length,1);assert.equal(downloads.length,0);
 await handleLoaderSelection(select(r.message.author.id,r.status,menu));
 assert.deepEqual(downloads,['https://example.org/payload']);
 assert.equal(r.sent.length,1); assert.equal(r.sent[0].files[0].name,'place-123.lua');
 assert.deepEqual(r.sent[0].files[0].attachment,Buffer.from('return 42\n'));
 assert.match(JSON.stringify(r.sent[0].components),/returned unchanged/);
 const replay=select(r.message.author.id,r.status,menu);await handleLoaderSelection(replay);assert.equal(replay.replies.length,1);
});
test('known script host receives exactly the selected PlaceId, not a random one',async()=>{
 hostCalls=[];const r=request('loader-owner-host','https://obscuravm.com/scripts/abc','12345');
 await handleMessage(r.message);const menu=picker(r.edits.at(-1));assert.ok(menu);
 await handleLoaderSelection(select(r.message.author.id,r.status,menu));
 assert.deepEqual(hostCalls,[{url:'https://obscuravm.com/scripts/abc',placeId:'12345'}]);
 assert.deepEqual(r.sent[0].files[0].attachment,Buffer.from('return 17\n'));
});
test('loader accepts a source attachment and never downloads the selected link before selection',async()=>{
 downloads=[];const r=request('loader-owner-file');r.message.content='.loader';
 r.message.attachments={values:()=>[{name:'source.lua',size:90,url:'https://example.org/source.lua'}]};
 await handleMessage(r.message);const menu=picker(r.edits.at(-1));assert.ok(menu);
 assert.deepEqual(downloads,['https://example.org/source.lua']);
 await handleLoaderSelection(select(r.message.author.id,r.status,menu));
 assert.deepEqual(downloads,['https://example.org/source.lua','https://example.org/payload']);
});
test('loader accepts a direct source URL',async()=>{
 downloads=[];const r=request('loader-owner-url');r.message.content='.loader https://example.org/source.lua';
 await handleMessage(r.message);assert.ok(picker(r.edits.at(-1)));
 assert.deepEqual(downloads,['https://example.org/source.lua']);
});
test('loader selection is bound to the exact message and consumes no URL on mismatch',async()=>{
 downloads=[];const r=request('loader-owner-wrong-message'); await handleMessage(r.message);
 const menu=picker(r.edits.at(-1));assert.ok(menu);
 const wrong=select(r.message.author.id,{id:'other-message'},menu);await handleLoaderSelection(wrong);
 assert.equal(wrong.replies.length,1);assert.equal(downloads.length,0);
 await handleLoaderSelection(select(r.message.author.id,r.status,menu));assert.equal(downloads.length,1);
});
