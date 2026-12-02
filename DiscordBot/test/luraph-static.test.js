'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {analyseLuraph, renderStaticReport, scanPayloads} = require('../src/luraph-static');
const {runLuraph} = require('../src/luraph');
const {parseCommand} = require('../src/commands');

const root = path.join(__dirname, '..', '..');
const envelope = fs.readFileSync(path.join(root, 'Luraph', 'Samples', 'greeting', 'synthetic-envelope.luau'), 'utf8');
const externalEnvelope = fs.readFileSync(path.join(root, 'Luraph', 'Samples', 'external-call', 'synthetic-envelope.luau'), 'utf8');
const vm = `local opcodes={}
while true do
 local op=opcodes[pc];
 if op < 128 then
   if not (op >= 64) then x = 1 else x = 2 end
 else
   if unknown then x = 3 else x = 4 end
 end;
 pc += 1
end`;
const protoVm = 'return function(proto) local a,b,code=proto[7],proto[5],proto[10]; return function() repeat local op=code[pc]; if op<128 then R[a[pc]]=b[pc] else R[a[pc]]=true end; pc+=1 until false end end';

test('.lph accepts only one --static flag', () => {
  const parsed = parseCommand('.lph --static');
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.luraphStatic, true);
  assert.equal(parsed.remainder, '');
  assert.equal(parseCommand('.lph').luraphStatic, undefined);
  assert.equal(parseCommand('.lph --static https://example.org/a.lua').luraphStatic, true);
  assert.equal(parseCommand('.lph --static https://example.org/a.lua').remainder, 'https://example.org/a.lua');
  assert.equal(parseCommand('.lph --static --static').kind, 'invalid');
  assert.equal(parseCommand('.lph --report').kind, 'invalid');
  assert.equal(parseCommand('.lph --static=1').kind, 'invalid');
  assert.equal(parseCommand('.wy'), null);
  assert.equal(parseCommand('.snv --static').kind, 'invalid');
  assert.equal(parseCommand('.lph --static --report').kind, 'invalid');
});

test('payload scan counts LPH blocks and flags a truncated opener', () => {
  const scan = scanPayloads(envelope);
  assert.equal(scan.truncated, false);
  assert.equal(scan.blocks.length, 2);
  assert.ok(scan.blocks.every(block => block.marker === 'LPH' && block.bytes > 0));
  const broken = scanPayloads('local x=[==[LPH!abc\n');
  assert.equal(broken.truncated, true);
  assert.equal(broken.blocks.length, 0);
  assert.equal(scanPayloads('local x=[=[plain]=]').blocks.length, 0);
});

test('static anatomy of an envelope reports structure without leaking the payload', () => {
  const analysis = analyseLuraph(envelope, {sampleName: 'synthetic-envelope.luau'});
  assert.equal(analysis.schema, 'luraph-static/1');
  assert.equal(analysis.version, '14.7');
  assert.equal(analysis.bytes, Buffer.byteLength(envelope));
  assert.equal(analysis.sha256, crypto.createHash('sha256').update(Buffer.from(envelope, 'utf8')).digest('hex'));
  assert.equal(analysis.payloads.blocks, 2);
  assert.equal(analysis.payloads.unique, 2);
  assert.ok(analysis.payloads.alphabet > 8);
  assert.equal(analysis.wrapperParsed, true);
  assert.equal(analysis.wrapper.stringLiterals, 2);
  assert.equal(analysis.dispatcher.found, false);
  assert.match(analysis.dispatcher.reason, /dispatcher/);
  assert.equal(analysis.layout, null);
  assert.equal(analysis.specialization, null);

  const report = renderStaticReport(analysis);
  assert.doesNotMatch(report, /7Sp\]2\.\.oBiUZp1p/);
  assert.doesNotMatch(report, /api\.github\.com|@johnnymorganz|luau-web/);
  assert.match(report, /No input bytes were executed/);
  assert.match(report, /payloads {3}: 2 LPH block\(s\)/);
  assert.match(report, /version {4}: 14\.7/);
  assert.match(report, /Do not execute the input or this report/);
  assert.equal(renderStaticReport(analyseLuraph(envelope)), renderStaticReport(analyseLuraph(envelope)));
});

test('static anatomy locates the opcode dispatcher and its prototype layout', () => {
  const analysis = analyseLuraph(vm);
  assert.equal(analysis.version, null);
  assert.equal(analysis.payloads.blocks, 0);
  assert.equal(analysis.wrapperParsed, true);
  assert.equal(analysis.wrapper.loops, 1);
  assert.deepEqual(analysis.dispatcher, {found: true, opcode: 'op', opcodeArray: 'opcodes', pc: 'pc'});
  assert.equal(analysis.specialization.simplified, 256);
  assert.equal(analysis.layout, null);
  const report = renderStaticReport(analysis);
  assert.match(report, /dispatcher : located/);
  assert.match(report, /256\/256 opcode branches resolved statically/);
  assert.match(report, /not located|not inferred/);

  const withProto = analyseLuraph(protoVm);
  assert.deepEqual(withProto.dispatcher, {found: true, opcode: 'op', opcodeArray: 'code', pc: 'pc'});
  assert.deepEqual(withProto.layout, {
    prototype: 'proto', opcodeField: 10,
    mappings: [{array: 'a', field: 7}, {array: 'b', field: 5}, {array: 'code', field: 10}],
  });
  assert.match(renderStaticReport(withProto), /cells {4}: a=proto\[7\], b=proto\[5\], code=proto\[10\]/);
});

test('static anatomy reports invalid or oversized input instead of guessing', () => {
  assert.throws(() => analyseLuraph(''), /empty/);
  assert.throws(() => analyseLuraph('   \n'), /empty/);
  assert.throws(() => analyseLuraph(Buffer.from('x')), /empty/);
  assert.throws(() => analyseLuraph('x'.repeat(4 * 1024 * 1024 + 1)), /too large/);
  assert.throws(() => renderStaticReport({schema: 'other'}), /invalid/);
  const unparsable = analyseLuraph('this is not valid lua!');
  assert.equal(unparsable.wrapperParsed, false);
  assert.equal(unparsable.dispatcher.found, false);
});

test('--static returns a text report and never calls a capture backend', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'lph-static-'));
  try {
    const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.txt');
    await fsp.writeFile(input, envelope);
    let called = 0;
    const boom = async () => { called++; throw new Error('backend must not run'); };
    const result = await runLuraph(input, output, {
      luraphStatic: true,
      sourceFilename: 'in.lua',
      tryArchive147: boom, tryArchive143: boom, tryArchive143Trace: boom,
    });
    assert.equal(called, 0);
    assert.equal(result.luraphMode, 'static_inspection');
    assert.equal(result.luraphVersion, '14.7');
    assert.equal(result.luraphStaticReport.payloads.blocks, 2);
    const text = await fsp.readFile(output, 'utf8');
    assert.equal(result.size, Buffer.byteLength(text));
    assert.match(text, /-- Luraph static anatomy/);
    assert.match(text, /file {7}: in\.lua/);
    assert.doesNotMatch(text, /LPH!V/);
  } finally { await fsp.rm(dir, {recursive: true, force: true}); }
});

test('--static reads a non-Luraph file honestly and refuses to overwrite', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'lph-static-'));
  try {
    const input = path.join(dir, 'plain.lua');
    await fsp.writeFile(input, 'return 1\n');
    const output = path.join(dir, 'plain.txt');
    const result = await runLuraph(input, output, {luraphStatic: true});
    assert.equal(result.luraphMode, 'static_inspection');
    assert.equal(result.luraphVersion, null);
    const text = await fsp.readFile(output, 'utf8');
    assert.match(text, /version {4}: unrecognised banner/);
    assert.match(text, /no source was recovered/);
    await assert.rejects(() => runLuraph(input, output, {luraphStatic: true}), /LURAPH_FAILED/);
    await assert.rejects(() => runLuraph(input, input, {luraphStatic: true}), /LURAPH_FAILED/);
    const empty = path.join(dir, 'empty.lua');
    await fsp.writeFile(empty, '');
    await assert.rejects(() => runLuraph(empty, path.join(dir, 'e.txt'), {luraphStatic: true}), /INPUT_LIMIT/);
  } finally { await fsp.rm(dir, {recursive: true, force: true}); }
});

test('external-call envelope keeps its URL out of the report and counts both blocks', () => {
  const analysis = analyseLuraph(externalEnvelope);
  assert.equal(analysis.payloads.blocks, 2);
  const report = renderStaticReport(analysis);
  assert.doesNotMatch(report, /https?:\/\//);
});

test('.lph --static delivers a report attachment with an honest note', async () => {
  const download = require('../src/download');
  const original = download.downloadFromUrl;
  download.downloadFromUrl = async () => ({buffer: Buffer.from(envelope), name: 'valid.lua'});
  try {
    const {handleMessage} = require('../src/index');
    const sent = [], edits = [];
    const channel = {send: async payload => {
      const files = (payload.files || []).map(file => ({name: file.name, bytes: fs.readFileSync(file.attachment)}));
      sent.push({payload, files});
      return {attachments: {size: files.length}};
    }};
    const status = {id: 'lph-static-status', channel, editable: true,
      edit: async payload => { edits.push(payload); return status; }, delete: async () => {}};
    const message = {content: '.lph --static https://example.org/valid.lua',
      author: {id: 'lph-static-user', bot: false}, guildId: '1562196937506295928', channelId: 'c',
      channel, attachments: {values: () => []}, reply: async () => status};
    await handleMessage(message);
    assert.equal(sent.length, 1, JSON.stringify(edits));
    assert.equal(sent[0].files[0].name, 'valid.luraph.static.txt');
    const text = sent[0].files[0].bytes.toString();
    assert.match(text, /-- Luraph static anatomy/);
    assert.match(text, /payloads {3}: 2 LPH block\(s\)/);
    assert.doesNotMatch(text, /LPH!V/);
    assert.match(JSON.stringify(sent[0].payload.components), /Static anatomy only/);
  } finally { download.downloadFromUrl = original; }
});
