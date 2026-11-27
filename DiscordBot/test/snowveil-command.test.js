'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {parseCommand,resolveInputChoice,HELP}=require('../src/commands');
const download=require('../src/download');
let source=Buffer.from('print("synthetic test")');
download.downloadFromUrl=async()=>({buffer:source,name:'input.lua'});
const {handleMessage,isToolCommand}=require('../src/index');

async function run(content,id){
 const sent=[];
 const channel={send:async p=>{sent.push({payload:p,files:(p.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}))});return {attachments:{size:p.files?.length||0}};}};
 const msg={content,attachments:{values:()=>[]},author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{}})};
 await handleMessage(msg);return sent;
}

test('.snv is a Luau dump command with explicit optional modes and safe inputs',()=>{
 assert.equal(isToolCommand('.snv'),true);
 const parsed=parseCommand('.SNV --compat --trace https://example.org/a.lua');
 assert.equal(parsed.tool.key,'dump');assert.equal(parsed.runtime,'luau');assert.equal(parsed.dumpCompat,true);assert.equal(parsed.trace,true);
 assert.equal(resolveInputChoice({attachments:{values:()=>[]}},parsed).url,'https://example.org/a.lua');
 assert.equal(parseCommand('.snv').runtime,'luau');
 assert.equal(parseCommand('.snv --legacy').kind,'invalid');
 assert.equal(parseCommand('.snv --compat --compat').kind,'invalid');
 assert.equal(parseCommand('.snv --wrong').kind,'invalid');
 assert.match(HELP,/\.snv/);
});

test('.snv real Discord route records Luau, warns and names a trace',async()=>{
 const sent=await run('.snv https://example.org/input.lua','snv-test-basic');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 assert.match(sent[0].files[0].name,/\.snowveil\.trace\.luau$/);
 assert.match(sent[0].files[0].bytes.toString(),/print\("synthetic test"\)/);
 assert.match(JSON.stringify(sent[0].payload),/SnowVeil Dumper uses the .dump Luau simulation/);
 assert.deepEqual(sent[0].payload.allowedMentions,{parse:[]});
});

test('.snv structured trace and compatibility use actual Luau backend',async()=>{
 const sent=await run('.snv --compat --trace https://example.org/input.lua','snv-test-json');
 assert.equal(sent.length,1);assert.match(sent[0].files[0].name,/\.snowveil\.trace\.json$/);
 const json=JSON.parse(sent[0].files[0].bytes.toString());
 assert.ok(json);assert.match(JSON.stringify(json),/synthetic test/);
 assert.match(JSON.stringify(sent[0].payload),/Compatibility mode alters/);
});

const sampleDir=process.env.TAMPER_SAMPLE_DIR;
for (const [name,hash] of [['output2.snowveil.txt','44657a5177e27086ae93922fab2d1c853324168bb7db7bc71b5cee23c853b0d5'],['output3.snowveil.txt','b9bdee4115b8d6a3494f02cbe6e97a22925f6be24efdd0411ce381084f79832c']]) {
 test(`.snv real Discord route: ${name}`,{skip:!sampleDir,timeout:30000},async()=>{
  source=fs.readFileSync(path.join(sampleDir,name));assert.equal(crypto.createHash('sha256').update(source).digest('hex'),hash);
  const sent=await run('.snv https://example.org/input.lua','snv-'+name);
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].bytes.toString(),/print\("v3\.9 passed lmao"\)/);
  assert.match(sent[0].files[0].bytes.toString(),/Path2D uses a simulated/);
  assert.match(sent[0].files[0].bytes.toString(),/simulated Path2D result v\d+ = UDim2\.fromOffset\(/);
  assert.match(JSON.stringify(sent[0].payload),/partial/);
 });
}

test('.snv exposes runtime errors instead of calling the trace complete recovery',async()=>{
 source=Buffer.from('error("synthetic failure")');
 const sent=await run('.snv https://example.org/input.lua','snv-test-error');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 assert.match(sent[0].files[0].bytes.toString(),/synthetic failure/);
 assert.match(JSON.stringify(sent[0].payload),/runtime error/i);
 assert.match(JSON.stringify(sent[0].payload),/partial/i);
});

test('.snv --clean processes existing traces without executing them',async()=>{
 const {HEADER}=require('../src/snowveil-trace-cleaner');
 source=Buffer.from(HEADER+'\nerror("never run") --[[ simulated return ]]\n');
 const sent=await run('.snv --clean https://example.org/input.lua','snv-test-clean');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 assert.match(sent[0].files[0].bytes.toString(),/error\("never run"\)/);
 assert.doesNotMatch(sent[0].files[0].bytes.toString(),/\[\[ simulated return \]\]/);
 assert.match(JSON.stringify(sent[0].payload),/without executing it/);
 assert.equal(parseCommand('.snv --clean --trace').kind,'invalid');
 assert.equal(parseCommand('.snv --clean --explore').kind,'invalid');
 assert.equal(parseCommand('.snv --clean --clean').kind,'invalid');
});

test('.snv --clean on a protected input formats the newly generated trace', {skip:!sampleDir,timeout:30000},async()=>{
 source=fs.readFileSync(path.join(sampleDir,'output2.snowveil.txt'));
 const sent=await run('.snv --clean https://example.org/input.lua','snv-test-clean-protected');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 const text=sent[0].files[0].bytes.toString();
 assert.match(text,/print\("v3\.9 passed lmao"\)/);
 assert.match(text,/simulated Path2D result/);
 assert.doesNotMatch(text,/\[\[ simulated return \]\]/);
 assert.match(JSON.stringify(sent[0].payload),/Cleaner removed selected logger boilerplate/);
});
