'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createDeletedAttachmentMonitor,downloadAttachment}=require('../src/deleted-attachment-monitor');
const guildId='12345';
function setup(options={}) {
 const sent=[];
 const channel={send:async p=>{sent.push(p);}};
 const monitor=createDeletedAttachmentMonitor({guildId,fetchAttachment:async()=>Buffer.from('abc'),...options});
 function message(id='123', username='uyk2', authorId='99999', files=[{url:'https://cdn.discordapp.com/attachments/1/2/a.lua',size:3,name:'a.lua'}]) {
  return {id,guildId,author:{id:authorId,username,bot:false},channel,attachments:new Map(files.map((f,i)=>[i,f]))};
 }
 return {monitor,message,sent};
}
test('reposts target attachments once on deletion, in same channel without mentions',async()=>{
 const {monitor,message,sent}=setup();const msg=message(); monitor.create(msg);
 await Promise.all([monitor.removeMessage({id:msg.id,guildId}),monitor.removeMessage({id:msg.id,guildId})]);
 assert.equal(sent.length,1);assert.equal(sent[0].files[0].attachment.toString(),'abc');
 assert.equal(sent[0].files[0].name,'1-a.lua');assert.deepEqual(sent[0].allowedMentions,{parse:[]});
 assert.match(JSON.stringify(sent[0].components),/Deleted attachment rescued/);
});
test('only configured guild and username, or explicit stable id, are captured',async()=>{
 const {monitor,message,sent}=setup({userId:'55555'});
 let wrong=message('1','uyk2','99999');monitor.create(wrong); await monitor.removeMessage(wrong);
 let renamed=message('3','renamed','55555'); monitor.create(renamed); await monitor.removeMessage(renamed);
 let right=message('2','uyk2','55555');monitor.create({...right,guildId:'another'}); await monitor.removeMessage(right);
 monitor.create(right);await monitor.removeMessage(right);assert.equal(sent.length,1);
});
test('delete while downloading waits for bytes, and failed fetch sends nothing',async()=>{
 let resolve;const {monitor,message,sent}=setup({fetchAttachment:()=>new Promise(r=>resolve=r)});
 const msg=message();monitor.create(msg);const deleted=monitor.removeMessage(msg);resolve(Buffer.from('abc'));await deleted;assert.equal(sent.length,1);
 const fail=setup({fetchAttachment:async()=>{throw new Error('no');}});const m=fail.message();fail.monitor.create(m);await fail.monitor.removeMessage(m);assert.equal(fail.sent.length,0);
});
test('bounded size, capacity, expiration and filenames',async()=>{
 let time=0; const {monitor,message,sent}=setup({now:()=>time,ttlMs:100000,maxEntries:1,maxBytes:3});
 const first=message('1','uyk2','99999',[{url:'x',size:3,name:'../@everyone\n.exe'}]); monitor.create(first);
 const second=message('2');monitor.create(second);await monitor.removeMessage(second);assert.equal(sent.length,0);
 await monitor.removeMessage(first);assert.equal(sent[0].files[0].name,'1-_@everyone_.exe'.replace('@','_'));
 const third=message('3');monitor.create(third);time=100001;await monitor.removeMessage(third);assert.equal(sent.length,1);
 const oversized=message('4','uyk2','99999',[{url:'x',size:4,name:'a'}]);monitor.create(oversized);await monitor.removeMessage(oversized);assert.equal(sent.length,1);
});
test('disabling monitoring cancels pending reposts and new captures',async()=>{
 let enabled=true,resolve;
 const {monitor,message,sent}=setup({isEnabled:()=>enabled,fetchAttachment:()=>new Promise(r=>resolve=r)});
 const msg=message();monitor.create(msg);const deleting=monitor.removeMessage(msg);
 enabled=false;monitor.clear();resolve(Buffer.from('abc'));await deleting;assert.equal(sent.length,0);
 monitor.create(message('other'));await monitor.removeMessage(message('other'));assert.equal(sent.length,0);
 enabled=true;
 const fresh=message('new');monitor.create(fresh);const next=monitor.removeMessage(fresh);resolve(Buffer.from('abc'));await next;assert.equal(sent.length,1);
});
test('download rejects non-Discord URLs without network access',async()=>{
 for (const url of ['https://example.com/attachments/1/2/a','http://cdn.discordapp.com/attachments/1/2/a','https://cdn.discordapp.com.evil.test/attachments/1/2/a','https://cdn.discordapp.com/other']) await assert.rejects(downloadAttachment(url,10));
});
