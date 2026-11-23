'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const java = spawnSync(process.env.JAVA_BIN || 'java', ['-version'], {stdio:'ignore'}).status === 0;
const fixture = fs.readFileSync(path.resolve(__dirname, '../../77Fuscator/tests/sample-2753.luac'));
const download = require('../src/download');
let input = fixture;
let receivedOptions;
download.downloadFromUrl = async (url, max, options) => { receivedOptions = options; return {buffer: input, name:'sample.luac'}; };
const tools = require('../src/tools');
const actual = tools.runTool;
let output = fixture;
tools.runTool = async (tool, inputPath, outputPath, options) => {
  if (tool === 'luac') return actual(tool, inputPath, outputPath, options);
  fs.writeFileSync(outputPath, output);
  if (tool === 'exfuscator') return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath, exfInputKind:'partial'};
  return {size:output.length, provider:'local'};
};
const {handleMessage} = require('../src/index');
let next = 0;
async function send(content, attachment = false) {
  const sent=[], edits=[];
  const channel = {send:async value => { sent.push({payload:value, files: (value.files || []).map(f => ({name:f.name, data:fs.readFileSync(f.attachment)}))}); return {attachments:{size:value.files?.length || 0}}; }};
  const status = {channel, editable:true, edit:async value => {edits.push(value); return status;}, delete:async()=>{}};
  await handleMessage({content, attachments:{values:()=>attachment ? [{name:'sample.luac',size:input.length,url:'https://example.org/sample.luac'}] : []},
    author:{id:'luac-test-'+next++,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>status});
  return {sent, edits};
}
test('real .luac message path handles binary URL and attachment using unluac', {skip:!java}, async () => {
  input = fixture;
  for (const [command, attached] of [['.luac https://example.org/sample.luac',false],['.luac',true]]) {
    const result = await send(command, attached);
    assert.equal(receivedOptions.allowBytecode,true);
    assert.equal(result.sent.length,1,JSON.stringify(result.edits));
    assert.match(result.sent[0].files[0].name,/\.lua$/);
    assert.match(result.sent[0].files[0].data.toString(),/\bfunction\b/);
    assert.match(JSON.stringify(result.sent[0].payload.components),/unverified/);
  }
});
test('automatic conversion applies to actual engine bytecode and preserves binary on failure', {skip:!java}, async () => {
  input = Buffer.from('return 1'); output = fixture;
  for (const command of ['.psu','.hec','.rbx','.exf']) {
    const result = await send(`${command} https://example.org/input.lua`);
    assert.equal(result.sent.length,1,JSON.stringify(result.edits));
    assert.match(result.sent[0].files[0].name,/\.unluac\.lua$/);
    assert.match(result.sent[0].files[0].data.toString(),/\bfunction\b/);
  }
  output = Buffer.from([0x1b,0x4c,0x75,0x61,0x99,0,0]);
  const failed = await send('.rbx https://example.org/input.lua');
  assert.equal(failed.sent.length,1,JSON.stringify(failed.edits));
  assert.deepEqual(failed.sent[0].files[0].data,output);
  assert.match(failed.sent[0].files[0].name,/\.original\.luac$/);
  assert.match(JSON.stringify(failed.sent[0].payload.components),/retained unchanged/);
});
test('ordinary commands still reject binary input; source outputs are not sent to unluac', async () => {
  input = fixture;
  const invalid = await send('.rbx https://example.org/sample.luac');
  assert.equal(receivedOptions.allowBytecode,false);
  assert.equal(invalid.sent.length,0);
  input=Buffer.from('return 1'); output=Buffer.from('return 42\n');
  const result=await send('.rbx https://example.org/input.lua');
  assert.equal(result.sent.length,1);
  assert.match(result.sent[0].files[0].data.toString(),/return 42/);
  assert.doesNotMatch(JSON.stringify(result.sent[0].payload.components),/unluac output/);
});
