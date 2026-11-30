'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const download=require('../src/download');
const detect=require('../src/detect');
const tools=require('../src/tools');
const decomplier=require('../src/decomplier');
const source='-- tool original comment\nlocal a={1,2}\nreturn a[1]\n';
download.downloadFromUrl=async()=>({buffer:Buffer.from('-- synthetic protected input'),name:'input.lua'});
detect.detectStatic=async()=>({status:'identified',candidates:[{family:'Luast'}]});
tools.runTool=async(_key,_input,output)=>{fs.writeFileSync(output,source);return {syntax:'lua51',stringsCandidate:{outputPath:'must-not-be-attached',decoded:1,unexaminedFunctionReferences:0}};};
decomplier.decompile=async(input,output)=>{fs.writeFileSync(input,'modified');fs.writeFileSync(output,'partial');throw Object.assign(new Error('private'),{code:'DECOMPLIER_FAILED'});};
const {BANNER}=require('../src/output-branding');
const {handleMessage}=require('../src/index');
test('failed optional Decomplier sends only the unchanged engine result and a result card',async()=>{
 const sends=[];let deleted=false;
 const channel={send:async payload=>{sends.push({...payload,contents:payload.files.map(f=>fs.readFileSync(f.attachment,'utf8'))});return {attachments:{size:1},delete:async()=>{deleted=true;}};}};
 await handleMessage({content:'.decomplier https://example.org/input.lua',attachments:{values:()=>[]},author:{id:'fallback-message',bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})});
 assert.equal(sends.length,1);assert.equal(sends[0].files.length,1);
 // The attached file is the engine's own result, carrying the delivery banner.
 assert.equal(sends[0].contents[0],`${BANNER}\n\n${source}`);
 assert.match(JSON.stringify(sends[0].components),/Decompiler failed; original Luast output is attached/);
 assert.equal(deleted,false);
});
