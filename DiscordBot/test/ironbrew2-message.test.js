'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {chooseMethod} = require('./helpers/method');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const engineDir=fs.mkdtempSync(path.join(os.tmpdir(),'ib2-msg-engine-'));
const engine=path.join(engineDir,'engine');
fs.writeFileSync(engine, '#!/bin/sh\nif grep -q "^-- IronBrew 2$" "$1"; then exit 2; fi\nmkdir -p "$2"\nprintf "print(\\"total\\", 42)\\n" > "$2/input_deobfuscated.lua"\n', {mode:0o700});
const oldEngine=process.env.IB2_EXECUTABLE; process.env.IB2_EXECUTABLE=engine;
test.after(()=>{if(oldEngine===undefined) delete process.env.IB2_EXECUTABLE; else process.env.IB2_EXECUTABLE=oldEngine; fs.rmSync(engineDir,{recursive:true,force:true});});
const {BANNER}=require('../src/output-branding');
const download=require('../src/download'); let data, downloads;
download.downloadFromUrl=async()=>{downloads++;return {buffer:data,name:'input.lua'};};
// Exercise bot delivery through the Editon route with a deterministic CLI.
require.cache[require.resolve('../src/ironbrew2-axom')]={id:require.resolve('../src/ironbrew2-axom'),filename:require.resolve('../src/ironbrew2-axom'),loaded:true,exports:{runIronBrew2:async()=>{throw Object.assign(new Error('unsupported'),{code:'IRONBREW2_UNSUPPORTED'});}}};
const {handleMessage,handleObfuscatorSelection}=require('../src/index');
const fixture=fs.readFileSync(path.resolve(__dirname,'../../IronBrew2/tests/fixtures/descriptor/trusted.obfuscated.lua'));
const guildId='1562196937506295928';
function setup(id,command,input){
  data=input;downloads=0;const sent=[],edits=[];
  const channel={send:async payload=>{const files=(payload.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}));sent.push({payload,files});return {attachments:{size:files.length}};}};
  const status={id:'status-'+id,channel,editable:true,edit:async p=>{edits.push(p);return status;},delete:async()=>{}};
  const message={content:`${command} https://example.org/input.lua`,author:{id,bot:false},guildId,channelId:'c',channel,attachments:{values:()=>[]},reply:async()=>status};return {sent,edits,status,message};
}
function buttons(payload){return payload.components.flatMap(c=>c.components||[]).flatMap(c=>c.components||[]).filter(c=>c.type===2);}
function interaction(id,status,button){return {isButton:()=>true,customId:button.custom_id,guildId,user:{id},message:status,deferUpdate:async()=>{},reply:async()=>{}};}
function verify(e){
  assert.equal(downloads,1);assert.equal(e.sent.length,1);const {files,payload}=e.sent[0];
  assert.deepEqual(files.map(x=>x.name),['input.deobfuscated.lua']);
  const output=files[0].bytes.toString('utf8');
  assert.equal(output, `${BANNER}\n\nprint("total", 42)\n`);
  assert.doesNotMatch(output, /that.?s not original source/i);
  const content=JSON.stringify(payload.components);
  assert.doesNotMatch(content,/Unverified|assum|warning/i);
  assert.doesNotMatch(content,/Result report|raw-candidate|recovery-report/i);
}
test('direct .ib2 sends only the candidate Lua file',async()=>{const e=setup('ib2-direct','.ib2',fixture);await handleMessage(e.message);verify(e);});
test('direct .ib2 handles a trusted uncompressed mixed-byte Edited fixture',async()=>{
  const input=fs.readFileSync(path.resolve(__dirname,'../../IronBrew2/tests/fixtures/uncompressed/edited.obfuscated.lua'));
  const e=setup('ib2-uncompressed','.ib2',input);await handleMessage(e.message);verify(e);
});
test('manual .deobf selection uses exactly the detected input',async()=>{
  const e=setup('ib2-manual','.deobf',fixture);await handleMessage(e.message);
  const b=buttons(e.edits.at(-1)).find(x=>x.custom_id.endsWith(':ironbrew2'));assert.ok(b);
  await chooseMethod(handleObfuscatorSelection, interaction('not-owner',e.status,b));assert.equal(e.sent.length,0);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id,e.status,b));verify(e);
});
test('stale alternative settings do not replace the original bot engine',async()=>{
  const os=require('node:os'), dir=fs.mkdtempSync(path.join(os.tmpdir(),'ib2-message-removed-'));
  const exe=path.join(dir,'engine'),jar=path.join(dir,'unluac.jar'),marker=path.join(dir,'called');
  const previousExe=process.env.IB2_ALTERNATIVE_EXECUTABLE, previousJar=process.env.UNLUAC_JAR;
  try {
    fs.writeFileSync(exe,`#!/bin/sh\ntouch '${marker}'\n`,{mode:0o700}); fs.writeFileSync(jar,'stub');
    process.env.IB2_ALTERNATIVE_EXECUTABLE=exe; process.env.UNLUAC_JAR=jar;
    const e=setup('ib2-removed-message','.ib2',fixture); await handleMessage(e.message); verify(e);
    assert.equal(fs.existsSync(marker),false);
  } finally {
    if(previousExe===undefined) delete process.env.IB2_ALTERNATIVE_EXECUTABLE; else process.env.IB2_ALTERNATIVE_EXECUTABLE=previousExe;
    if(previousJar===undefined) delete process.env.UNLUAC_JAR; else process.env.UNLUAC_JAR=previousJar;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
test('forged IronBrew 2 banner cannot bypass engine refusal',async()=>{
  const e=setup('ib2-forged','.detect',Buffer.from('-- IronBrew 2\nreturn 1'));await handleMessage(e.message);
  const b=buttons(e.edits.at(-1)).find(x=>x.custom_id.startsWith('detect-deobf:'));assert.ok(b);assert.equal(b.disabled,false);
  await chooseMethod(handleObfuscatorSelection, interaction(e.message.author.id,e.status,b));assert.equal(e.sent.length,0);
  assert.match(JSON.stringify(e.edits.at(-1)),/IronBrew 2 static analysis failed/i);
});
