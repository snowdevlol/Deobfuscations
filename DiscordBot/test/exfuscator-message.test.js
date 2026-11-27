'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
const tools = require('../src/tools');
const realRunTool = tools.runTool;
const source = '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\nerror("UNRESOLVED: runtime guards and environment have not been recovered")\n';
let downloadOverride;
download.downloadFromUrl = async () => downloadOverride || ({buffer:Buffer.from('input'), name:'sample.luau'});
let run;
tools.runTool = (...args) => run(...args);
const {handleMessage} = require('../src/index');
async function send(command, id) {
  const sent = [], edits = [];
  const channel = {send:async payload => {sent.push({...payload, contents:fs.readFileSync(payload.files[0].attachment,'utf8')}); return {};}};
  await handleMessage({content:command+' https://example.org/sample.luau', attachments:{values:()=>[]},
    author:{id,bot:false},guildId:'1562196937506295928',channelId:'c',channel,
    reply:async()=>({channel,edit:async p=>{edits.push(p);return {};},delete:async()=>{}})});
  return {sent, edits};
}
test('.exf never sends a diagnostic lift when source is missing', async () => {
  run = async (key, _input, out) => {
    assert.equal(key, 'exfuscator');
    fs.writeFileSync(out, source);
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52'};
  };
  const {sent, edits} = await send('.exf', 'exf-msg-no-source');
  assert.equal(sent.length, 0);
  assert.match(JSON.stringify(edits), /source reconstruction is unavailable/i);
});
test('.exf does not send a reading aid instead of source', async () => {
  run = async (key, _input, out) => {
    assert.equal(key, 'exfuscator');
    fs.writeFileSync(out, source);
    const readable = `${out}.readable.lua`;
    fs.writeFileSync(readable, '-- READING AID ONLY; EQUIVALENCE NOT PROVEN.\n');
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52',
      exfReadableCandidate:{outputPath:readable}};
  };
  const {sent, edits} = await send('.exf', 'exf-msg-no-reading-aid');
  assert.equal(sent.length, 0);
  assert.match(JSON.stringify(edits), /source reconstruction is unavailable/i);
});

test('.exf can return an explicitly identified partial input for inspection', async () => {
  run = async (_key, _input, out) => {
    fs.writeFileSync(out, source);
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out,
      exfInputKind:'partial', syntax:'lua52'};
  };
  const {sent} = await send('.exf', 'exf-partial-input');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].files.length, 1);
  assert.match(sent[0].files[0].name, /\.exfuscator\.partial\.lua$/);
  assert.equal(sent[0].contents, source);
  assert.match(JSON.stringify(sent[0].components), /PARTIAL_INPUT: Handler binding and source reconstruction are unavailable/);
});

test('.exf attaches lift2src readable output after the raw partial lift', async () => {
  const readable = '-- reading aid, equivalence not proven\n\nlocal function f1(a)\n  return "Hello, " .. a .. "!"\nend\n';
  run = async (_key, _input, out) => {
    fs.writeFileSync(out, source);
    const readablePath = `${out}.lift2src.lua`;
    fs.writeFileSync(readablePath, readable);
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out,
      exfInputKind:'partial', syntax:'lua52', exfLift2srcCandidate:{outputPath:readablePath, size:Buffer.byteLength(readable)}};
  };
  const {sent} = await send('.exf', 'exf-partial-with-lift2src');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].files.length, 2);
  assert.match(sent[0].files[0].name, /\.exfuscator\.partial\.lua$/);
  assert.match(sent[0].files[1].name, /\.exfuscator\.readable\.lua$/);
  assert.equal(sent[0].contents, source);
});

test('.exf keeps the raw partial lift when lift2src fails', async () => {
  run = async (_key, _input, out) => {
    fs.writeFileSync(out, source);
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out,
      exfInputKind:'partial', syntax:'lua52', exfLift2srcFailure:true};
  };
  const {sent} = await send('.exf', 'exf-partial-lift2src-failure');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].files.length, 1);
  assert.equal(sent[0].contents, source);
});

test('.exf sends only the reconstructed source on responsible success', async () => {
  const reconstructed = 'return function(environment)\n    environment.print("hi")\nend\n';
  run = async (key, _input, out) => {
    assert.equal(key, 'exfuscator');
    fs.writeFileSync(out, source);
    const candidate = `${out}.source.lua`, report = `${out}.analysis.json`;
    fs.writeFileSync(candidate, reconstructed);
    fs.writeFileSync(report, '{"status":"partial_model_reconstructed"}');
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52',
      exfSourceCandidate:{outputPath:candidate, reportPath:report, status:'partial_model_reconstructed'}};
  };
  const {sent} = await send('.exf', 'exf-msg-source');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].files.length, 1);
  assert.match(sent[0].files[0].name, /\.exfuscator\.source\.lua$/);
  assert.equal(sent[0].contents, reconstructed);
  assert.match(JSON.stringify(sent[0].components), /never execute/i);
});

test('.exf explains when outer wrapper discards VM entry results', async () => {
  run = async (_key, _input, out) => {
    fs.writeFileSync(out, source);
    const candidate = `${out}.source.lua`, report = `${out}.analysis.json`;
    fs.writeFileSync(candidate, 'return function(environment) return 42 end\n');
    fs.writeFileSync(report, '{}');
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52',
      exfSourceCandidate:{outputPath:candidate, reportPath:report, status:'partial_model_reconstructed', wrapperDiscardsResults:true}};
  };
  const {sent} = await send('.exf', 'exf-msg-wrapper-results');
  assert.equal(sent.length, 1);
  assert.match(JSON.stringify(sent[0].components), /wrapper syntax discards call results/i);
});

test('.exf --env sends one Lua file with a clear sandbox evidence status', async () => {
  run = async (key, _input, out, options) => {
    assert.equal(key, 'exfuscator');
    assert.equal(options.exfEnv, true);
    fs.writeFileSync(out, source);
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52',
      exfSourceCandidate:{status:'unavailable',fallback:{stage:'RECONSTRUCTION',prototype:0,instruction:450}},
      envEvidence:{status:'completed',matches:4,names:1}, outputCleaner:{status:'completed',changes:3}};
  };
  const {sent} = await send('.exf --env', 'exf-msg-env');
  assert.equal(sent.length,1);
  assert.equal(sent[0].files.length,1);
  assert.match(sent[0].files[0].name,/\.lua$/);
  assert.match(JSON.stringify(sent[0].components),/4 static call shapes/);
  assert.match(JSON.stringify(sent[0].components),/1 unique object-name patterns/);
  assert.match(JSON.stringify(sent[0].components),/Output cleaner simplified 3/);
  assert.match(JSON.stringify(sent[0].components),/instruction 450/);
});

test('.exf labels hypothetical handler continuation and its next stop', async () => {
  run = async (_key, _input, out) => {
    fs.writeFileSync(out, source);
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52',
      exfSourceCandidate:{status:'unavailable', hasPrefix:true, hypothesisStop:422,
                          fallback:{stage:'RECONSTRUCTION', prototype:0, instruction:450}}};
  };
  const {sent} = await send('.exf', 'exf-msg-hypothesis');
  assert.equal(sent.length, 1);
  const message = JSON.stringify(sent[0].components);
  assert.match(message, /instruction 450/);
  assert.match(message, /speculative preview/i);
  assert.match(message, /stops at instruction 422/i);
  assert.match(message, /not recovered source/i);
});

test('.exf reports unavailable reconstruction without substituting the lift as source', async () => {
  const unavailable = '-- Source reconstruction unavailable; see the separate analysis report.\n';
  run = async (_key, _input, out) => {
    fs.writeFileSync(out, source);
    const candidate = `${out}.source.lua`, report = `${out}.analysis.json`;
    fs.writeFileSync(candidate, unavailable);
    fs.writeFileSync(report, '{"status":"unavailable"}');
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52',
      exfSourceCandidate:{outputPath:candidate, reportPath:report, status:'unavailable', reason:'unknown reachable opcode'}};
  };
  const {sent, edits} = await send('.exf', 'exf-msg-unavailable-source');
  assert.equal(sent.length, 0);
  assert.match(JSON.stringify(edits), /source reconstruction is unavailable/i);
  assert.doesNotMatch(JSON.stringify(edits), /unknown reachable opcode/);
});

test('.exf sends only the partial lift and a controlled numeric fallback diagnostic', async () => {
  run = async (_key, _input, out) => {
    fs.writeFileSync(out, source);
    return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out, syntax:'lua52',
      exfSourceCandidate:{status:'unavailable', reason:'input-derived secret @everyone',
        fallback:{stage:'RECONSTRUCTION', prototype:0, instruction:15}}};
  };
  const {sent, edits} = await send('.exf', 'exf-controlled-fallback');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].files.length, 1);
  assert.match(sent[0].files[0].name, /\.exfuscator\.partial\.lua$/);
  assert.equal(sent[0].contents, source);
  const message = JSON.stringify({sent:sent.map(({contents, ...rest}) => rest), edits});
  assert.match(message, /RECONSTRUCTION: Reconstruction unavailable at prototype 0, instruction 15; partial lift attached for inspection only/);
  assert.doesNotMatch(message, /input-derived secret|@everyone/);
});

test('.exf rejects invalid fallback metadata without leaking source text', async () => {
  for (const fallback of [{stage:'SECRET', prototype:0, instruction:15},
                          {stage:'RECONSTRUCTION', prototype:'0 @everyone', instruction:15},
                          {stage:'RECONSTRUCTION', prototype:0, instruction:-1}]) {
    run = async (_key, _input, out) => {
      fs.writeFileSync(out, source);
      return {partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath:out,
        exfSourceCandidate:{status:'unavailable', reason:'input-derived secret @everyone', fallback}};
    };
    const {sent, edits} = await send('.exf', `exf-bad-fallback-${String(fallback.instruction)}-${String(fallback.prototype).length}`);
    assert.equal(sent.length, 0);
    assert.doesNotMatch(JSON.stringify(edits), /input-derived secret|@everyone|SECRET/);
  }
});

test('.exf sends the real multi-closure sample as an inspection-only lift',
  {skip: !process.env.EXFUSCATOR_DEPS || process.platform !== 'linux', timeout:120000}, async () => {
    const path = require('node:path');
    const fixture = path.join(__dirname, '../../ExFuscator/tests/fixtures/exfuscator_multi_closure.vm.lua');
    downloadOverride = {buffer:fs.readFileSync(fixture), name:'sample.lua'};
    run = realRunTool;
    try {
      const {sent} = await send('.exf', 'exf-real-multi-closure');
      assert.equal(sent.length, 1);
      assert.equal(sent[0].files.length, 1);
      assert.match(sent[0].files[0].name, /\.exfuscator\.partial\.lua$/);
      assert.match(sent[0].contents, /error\("UNRESOLVED: runtime guards and environment have not been recovered"\)/);
      assert.match(sent[0].contents, /local function __exf_reconstructed_prefix\(environment\)/);
      assert.match(sent[0].contents, /local concat_3 = \(\"Hello, \" \.\. arg1\); return \(concat_3 \.\. \"!\"\)/);
      assert.match(sent[0].contents, /UNRESOLVED_INSTRUCTION\(151, 15\)/);
      assert.match(JSON.stringify(sent[0].components), /An incomplete conditional prefix is included/);
      assert.match(JSON.stringify(sent[0].components), /RECONSTRUCTION: Reconstruction unavailable at prototype 0, instruction 15/);
    } finally {
      downloadOverride = undefined;
    }
  });

test('.exf rejects failures without attaching output', async () => {
  run = async () => { throw Object.assign(new Error('unsupported'), {code:'EXF_FAILED'}); };
  const {sent,edits} = await send('.exf','exf-msg-fail');
  assert.equal(sent.length,0); assert.match(JSON.stringify(edits),/could not decode this variant/i);
});

test('.exf shows unsupported format without attaching output', async () => {
  run = async () => { throw Object.assign(new Error('unsupported format'), {code:'EXF_UNSUPPORTED'}); };
  const {sent, edits} = await send('.exf', 'exf-msg-unsupported');
  assert.equal(sent.length, 0);
  assert.match(JSON.stringify(edits), /unsupported format/i);
});

test('.exf sandbox or timeout failures never attach output', async () => {
  for (const [code, id] of [['EXF_UNAVAILABLE','exf-no-sandbox'], ['ETIMEDOUT','exf-timeout'], ['OUTPUT_LIMIT','exf-output-limit']]) {
    run = async () => { throw Object.assign(new Error('failure'), {code}); };
    const {sent, edits} = await send('.exf', id);
    assert.equal(sent.length, 0);
    assert.ok(edits.length);
  }
});
