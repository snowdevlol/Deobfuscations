'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {parseCommand,resolveInputChoice,HELP}=require('../src/commands');
const download=require('../src/download');
let source=Buffer.from('print("synthetic test")');
download.downloadFromUrl=async()=>({buffer:source,name:'input.lua'});
const {handleMessage,isToolCommand}=require('../src/index');

// Progress edits of the processing message are not results: only the message that
// answers the command is counted here, whether it arrives by edit or by send.
const isProgressCard=p=>Array.isArray(p?.components)&&JSON.stringify(p.components).includes('**Steps**');

async function run(content,id){
 const sent=[];
 const channel={send:async p=>{sent.push({payload:p,files:(p.files||[]).map(f=>({name:f.name,bytes:fs.readFileSync(f.attachment)}))});return {attachments:{size:p.files?.length||0}};}};
 const msg={content,attachments:{values:()=>[]},author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,reply:async()=>({channel,delete:async()=>{},edit:async p=>{if(!isProgressCard(p))sent.push({payload:p,files:[]});return {};}})};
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

test('.snv defaults to the SnowVeil dump and names it',async()=>{
 const sent=await run('.snv https://example.org/input.lua','snv-test-basic');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 assert.match(sent[0].files[0].name,/\.snowveil\.dump\.luau$/);
 const text=sent[0].files[0].bytes.toString();
 assert.match(text,/SnowVeil dump: static anatomy/);
 assert.match(text,/partial = true/);
 assert.match(JSON.stringify(sent[0].payload),/SnowVeil dump \(unlabelled\)/);
 assert.deepEqual(sent[0].payload.allowedMentions,{parse:[]});
});

test('.snv attaches the text the sandbox decoded as a second file',async()=>{
 const previous=source;
 source=Buffer.from([
  '-- This file was generated using SnowVeil v3.9 [ https://discord.gg/example ]',
  'local parts = {}',
  'for index = 1, 120 do parts[index] = "local f" .. index .. " = function() return " .. index .. " end " end',
  'local payload = table.concat(parts)',
  'return #payload',
 ].join('\n'));
 try {
  const sent=await run('.snv https://example.org/input.lua','snv-test-decoded');
  assert.equal(sent.length,1);
  assert.equal(sent[0].files.length,2);
  assert.match(sent[0].files[0].name,/\.snowveil\.dump\.luau$/);
  assert.match(sent[0].files[1].name,/\.snowveil\.decoded\.txt$/);
  const decoded=sent[0].files[1].bytes.toString();
  assert.match(decoded,/not recovered source/);
  assert.match(decoded,/local f1 = function/);
  assert.match(JSON.stringify(sent[0].payload),/attached separately/);
 } finally { source=previous; }
});

test('.snv --behavior keeps the Luau trace route',async()=>{
 const sent=await run('.snv --behavior https://example.org/input.lua','snv-test-behavior');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 assert.match(sent[0].files[0].name,/\.snowveil\.trace\.luau$/);
 assert.match(sent[0].files[0].bytes.toString(),/print\("synthetic test"\)/);
 assert.match(JSON.stringify(sent[0].payload),/--behavior mode/);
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
 test(`.snv --behavior real Discord route: ${name}`,{skip:!sampleDir,timeout:30000},async()=>{
  source=fs.readFileSync(path.join(sampleDir,name));assert.equal(crypto.createHash('sha256').update(source).digest('hex'),hash);
  const sent=await run('.snv --behavior https://example.org/input.lua','snv-'+name);
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].bytes.toString(),/print\("v3\.9 passed lmao"\)/);
  assert.doesNotMatch(sent[0].files[0].bytes.toString(),/--/);
  assert.match(JSON.stringify(sent[0].payload),/partial/);
 });
 test(`.snv real Discord route dumps ${name}`,{skip:!sampleDir,timeout:30000},async()=>{
  source=fs.readFileSync(path.join(sampleDir,name));assert.equal(crypto.createHash('sha256').update(source).digest('hex'),hash);
  const sent=await run('.snv https://example.org/input.lua','snv-dump-'+name);
  assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
  const text=sent[0].files[0].bytes.toString();
  assert.match(text,/SnowVeil dump/);
  assert.match(text,/version = "3\.9"/);
  assert.match(text,/not recovered source/);
 });
}

test('.snv --behavior exposes runtime errors instead of calling the trace complete recovery',async()=>{
 source=Buffer.from('error("synthetic failure")');
 const sent=await run('.snv --behavior https://example.org/input.lua','snv-test-error');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,0);
 assert.match(JSON.stringify(sent[0].payload),/no output was attached/i);
});

test('.snv default still reports a failing script, labelled partial',async()=>{
 source=Buffer.from('error("synthetic failure")');
 const sent=await run('.snv https://example.org/input.lua','snv-test-error-dump');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 const text=sent[0].files[0].bytes.toString();
 assert.match(text,/SnowVeil dump/);
 assert.match(text,/partial = true/);
 assert.match(JSON.stringify(sent[0].payload),/not recovered source/i);
});

test('.snv automatically cleans existing traces without executing them',async()=>{
 const {HEADER}=require('../src/snowveil-trace-cleaner');
 source=Buffer.from(HEADER+'\nerror("never run") --[[ simulated return ]]\n');
 const sent=await run('.snv --behavior --clean https://example.org/input.lua','snv-test-clean');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 assert.match(sent[0].files[0].bytes.toString(),/error\("never run"\)/);
 assert.doesNotMatch(sent[0].files[0].bytes.toString(),/\[\[ simulated return \]\]/);
 assert.match(JSON.stringify(sent[0].payload),/without executing it/);
 assert.equal(parseCommand('.snv --behavior --clean --trace').kind,'invalid');
 assert.equal(parseCommand('.snv --clean --explore').kind,'invalid');
 assert.equal(parseCommand('.snv --behavior --clean --clean').kind,'invalid');
 // --clean belongs to the behavioural route; the default dump keeps its comments.
 assert.equal(parseCommand('.snv --clean').kind,'invalid');
});

test('.snv --clean on a protected input formats the newly generated trace', {skip:!sampleDir,timeout:30000},async()=>{
 source=fs.readFileSync(path.join(sampleDir,'output2.snowveil.txt'));
 const sent=await run('.snv --behavior --clean https://example.org/input.lua','snv-test-clean-protected');
 assert.equal(sent.length,1);assert.equal(sent[0].files.length,1);
 const text=sent[0].files[0].bytes.toString();
 assert.match(text,/print\("v3\.9 passed lmao"\)/);
 assert.doesNotMatch(text,/simulated Path2D result/);
 assert.doesNotMatch(text,/\[\[ simulated return \]\]/);
 assert.match(JSON.stringify(sent[0].payload),/All comments were removed/);
});
