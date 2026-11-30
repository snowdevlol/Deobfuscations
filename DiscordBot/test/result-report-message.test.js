'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const {chooseMethod} = require('./helpers/method');
const download=require('../src/download');
const detector=require('../src/detect');
const tools=require('../src/tools');
let input=Buffer.from('-- sample\nreturn 1'), calls=0, mode='identified';
download.downloadFromUrl=async()=>({buffer:input,name:'input.lua'});
detector.detectStatic=async()=>{calls++;if(mode==='unavailable') throw new Error('timeout');if(mode==='unknown')return {status:'unknown',candidates:[]};return {status:'identified',candidates:[{family:'Hercules',confidence:'low',evidence:['banner']}]};};
tools.runTool=async(tool,source,output)=>{fs.writeFileSync(output,'return 1\n');if(tool==='hercules')return {size:9,partialAnalysis:true,partialKind:'candidate',outputPath:output};return {size:9};};
const {handleMessage,handleObfuscatorSelection}=require('../src/index');
let n=0;
function make(command){const sent=[],edits=[];const channel={send:async payload=>{sent.push(payload);return {attachments:{size:payload.files?.length||0}};}};
 const status={id:'status-'+n,editable:true,channel,delete:async()=>{},edit:async value=>{edits.push(value);return status;}};
 const message={content:command,attachments:{values:()=>[]},author:{id:'report-'+n++,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status};return {message,channel,status,sent,edits};}
const content=x=>JSON.stringify(x.components);
test('direct commands include detector evidence, actual tool, partial status and existing warnings',async()=>{
 calls=0;mode='identified';const x=make('.hec https://example.org/input.lua');await handleMessage(x.message);
 assert.equal(calls,1);assert.equal(x.sent.length,1,JSON.stringify(x.edits));
 const text=content(x.sent[0]);for(const value of ['Result report','Possible Hercules','low confidence','**Tool:** Hercules','Partial analysis','unverified']) assert.ok(text.includes(value),value);
});
test('detector failures do not discard successful engine output or falsely claim an identified family',async()=>{
 mode='unavailable';const x=make('.rbx https://example.org/input.lua');await handleMessage(x.message);
 assert.equal(x.sent.length,1);const text=content(x.sent[0]);assert.match(text,/Unavailable; no identification/);assert.match(text,/completeness is unknown/);assert.doesNotMatch(text,/Possible Hercules/);
});
test('.deobf reuses the detection and input selected by the user',async()=>{
 calls=0;mode='identified';const x=make('.deobf https://example.org/input.lua');await handleMessage(x.message);
 const buttons=x.edits.at(-1).components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).filter(c=>c.type===2);
 const auto=buttons.find(b=>b.custom_id.endsWith(':auto'));assert.ok(auto);assert.equal(auto.disabled,false);assert.equal(calls,1);
 await chooseMethod(handleObfuscatorSelection, {isButton:()=>true,customId:auto.custom_id,guildId:'1562196937506295928',user:{id:x.message.author.id},message:x.status,deferUpdate:async()=>{},reply:async()=>{throw Error('unexpected denial');}});
 assert.equal(calls,1);assert.equal(x.sent.length,1);assert.match(content(x.sent[0]),/Possible Hercules/);assert.match(content(x.sent[0]),/Partial analysis/);
});
test('binary .luac input is marked not applicable and is never sent to text detection',async()=>{
 calls=0;input=Buffer.from([0x1b,0x4c,0x75,0x61,0x51,0]);const x=make('.luac https://example.org/input.luac');await handleMessage(x.message);
 assert.equal(calls,0);assert.equal(x.sent.length,1);assert.match(content(x.sent[0]),/Not applicable \(Lua bytecode input\)/);input=Buffer.from('-- sample\nreturn 1');
});
