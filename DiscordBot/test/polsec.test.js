'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const luaparse = require('luaparse');

const { runPolsec, analyzeSource, luaValue } = require('../src/polsec');
const { TOOLS, parseCommand } = require('../src/commands');

const FIXTURE = path.join(__dirname, 'fixtures', 'polsec', 'gate-sample.lua');
const PLAIN = path.join(__dirname, 'fixtures', 'polsec', 'plain.lua');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'flc-test-'));
}

test('a Fulcrum wrapper is recognised from its shape, not its banner alone', () => {
  const bannerOnly = '-- This file was obfuscated by Fulcrum [ https://polsec.net ]\nreturn 1\n';
  const shaped = fs.readFileSync(FIXTURE, 'utf8');
  assert.equal(analyzeSource(bannerOnly).confidence, 'low');
  assert.equal(analyzeSource(bannerOnly).evidence.includes('banner'), true);
  const analysis = analyzeSource(shaped);
  assert.equal(analysis.confidence, 'high');
  assert.equal(analysis.family, 'Polsec');
  assert.equal(analysis.engine, 'Fulcrum');
  assert.ok(analysis.evidence.includes('registerTriples'));
  assert.ok(analysis.anatomy.loops >= 1);
  assert.equal(analyzeSource('print("hello")\n').confidence, 'none');
});

test('a gate fixture is run to its budget and its own literals are recovered', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'gate.flc.recovered.lua');
  const result = await runPolsec(FIXTURE, output, { timeoutMs: 15000, budgetSteps: 50000 });
  assert.equal(result.partialKind, 'polsec-recovery');
  assert.equal(result.status, 'budget');
  assert.equal(result.literals, 3);
  assert.equal(result.gate, true);
  assert.equal(result.bodySeen, false);
  assert.match(result.note, /refusal notice/i);

  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /^-- Polsec \/ Fulcrum recovery report/);
  // The file must be a Lua chunk that returns a table, not a comment report.
  const chunk = luaparse.parse(source, { luaVersion: '5.1' });
  assert.equal(chunk.type, 'Chunk');
  assert.equal(chunk.body.length, 1);
  assert.equal(chunk.body[0].type, 'ReturnStatement');
  assert.equal(chunk.body[0].arguments[0].type, 'TableConstructorExpression');
  assert.match(source, /kind = "polsec-recovery"/);
  assert.match(source, /subscription = "1877729079e77f27:dced58f1da1e6b93"/);
  assert.match(source, /digest = "1cda2d6ede765025ace6c34802500902b97f4e9c650ad35ed74bd78a178cc25e"/);
  assert.match(source, /trapSuspected = true/);
  assert.match(source, /loopInstrumented = true/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a file with no Polsec evidence is refused instead of guessed at', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'plain.flc.recovered.lua');
  await assert.rejects(() => runPolsec(PLAIN, output, { timeoutMs: 10000 }), error => error.code === 'POLSEC_UNSUPPORTED');
  assert.equal(fs.existsSync(output), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the report writer escapes text so the table stays valid Lua', () => {
  const tricky = 'quote " backslash \\ newline \n tab \t control \u0001 end';
  const parsed = luaparse.parse('return ' + luaValue(tricky), { luaVersion: '5.1' });
  const literal = parsed.body[0].arguments[0];
  assert.equal(literal.type, 'StringLiteral');
  const value = literal.raw.slice(1, -1)
    .replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\').replace(/\\(\d{3})/g, (_, code) => String.fromCharCode(Number(code)));
  assert.equal(value, tricky);
});

test('.flc is a tool command with its own label and output note', () => {
  const tool = TOOLS['.flc'];
  assert.ok(tool, '.flc must be registered');
  assert.equal(tool.key, 'flc');
  assert.match(tool.outputNote, /not recovered source/i);
  const parsed = parseCommand('.flc');
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.tool.key, 'flc');
});

test('the tool router reaches the Polsec pass', async () => {
  const { runTool } = require('../src/tools');
  const dir = tempDir();
  const output = path.join(dir, 'routed.deobfuscated.lua');
  const result = await runTool('flc', FIXTURE, output, { timeoutMs: 15000, budgetSteps: 50000, tmpDir: dir });
  assert.equal(result.partialKind, 'polsec-recovery');
  assert.equal(result.mode, 'recovery');
  const written = path.join(result.outputPath || output);
  const source = fs.readFileSync(written, 'utf8');
  assert.match(source, /kind = "polsec-recovery"/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the static detector names Fulcrum and escalates to Polsec on VM shape', () => {
  const { analyze } = require('../src/detect');
  const shaped = fs.readFileSync(FIXTURE, 'utf8');
  const banner = analyze(shaped);
  assert.equal(banner.candidates.some(candidate => candidate.family === 'Fulcrum'), true);

  // The real wrapper decodes with string.char and stores results in triple
  // cells; that pair is what lifts the reading from a banner to the vendor.
  const vmShaped = shaped.replace('local cells = { }', 'local cells = { }\nlocal decoded = string.char(80, 111, 108)');
  const reading = analyze(vmShaped);
  const polsec = reading.candidates.find(candidate => candidate.family === 'Polsec');
  assert.ok(polsec, 'a VM-shaped Fulcrum file must be read as Polsec');
  assert.equal(polsec.confidence, 'medium');
});
