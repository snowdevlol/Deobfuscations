'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const luaparse = require('luaparse');

const { runPolsec, analyzeSource } = require('../src/polsec');
const { liftDispatchPath, evaluate } = require('../src/polsec-lift');
const { TOOLS, parseCommand } = require('../src/commands');

const DISPATCH = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-sample.lua');
const PLAIN = path.join(__dirname, 'fixtures', 'polsec', 'plain.lua');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'flc-test-'));
}

test('a Fulcrum wrapper is recognised from its shape, not its banner alone', () => {
  const bannerOnly = '-- This file was obfuscated by Fulcrum [ https://polsec.net ]\nreturn 1\n';
  const shaped = fs.readFileSync(DISPATCH, 'utf8');
  assert.equal(analyzeSource(bannerOnly).confidence, 'low');
  assert.equal(analyzeSource(bannerOnly).evidence.includes('banner'), true);
  const analysis = analyzeSource(shaped);
  assert.equal(analysis.family, 'Polsec');
  assert.equal(analysis.engine, 'Fulcrum');
  assert.ok(analysis.evidence.includes('registerTriples'));
  assert.equal(analyzeSource('print("hello")\n').confidence, 'none');
});

test('the wrapper is run to its budget and the branch it took is lifted back out', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'gate.flc.path.lua');
  const result = await runPolsec(DISPATCH, output, { timeoutMs: 15000, budgetSteps: 20000 });
  assert.equal(result.partialKind, 'polsec-recovery');
  assert.equal(result.status, 'budget');
  assert.equal(result.steps, 1);
  assert.equal(result.statements, 5);
  assert.equal(result.gate, true);
  assert.equal(result.bodySeen, false);

  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /^-- Polsec \/ Fulcrum executed path/);
  // The recovered statements are real Lua: the file must parse, and the path
  // section must hold the statements the wrapper actually ran.
  assert.doesNotThrow(() => luaparse.parse(source, { luaVersion: '5.1' }));
  const pathSection = source.slice(source.indexOf('-- ==== executed path ===='), source.indexOf('-- ==== end of path ===='));
  assert.match(pathSection, /W\[107\] = getfenv\(\);/);
  assert.match(pathSection, /W\[89\] = string\.char;/);
  assert.match(pathSection, /notice = table\.concat\(\{ 'Polsec is a Lua whitelisting service, '/);
  // Pure arithmetic is folded, not copied: (125+256-23)-((125+256-23)//256)*256.
  assert.match(pathSection, /W\[1\] = 102;/);
  assert.match(pathSection, /U, g = g, m\(U, 3\);/);
  assert.match(source, /-- gate\.notice: Polsec is a Lua whitelisting service/);
  assert.match(source, /-- stop: loop budget after \d+ instrumented steps/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a file with no Polsec evidence is refused instead of guessed at', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'plain.flc.path.lua');
  await assert.rejects(() => runPolsec(PLAIN, output, { timeoutMs: 10000 }), error => error.code === 'POLSEC_UNSUPPORTED');
  assert.equal(fs.existsSync(output), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('lifting resolves only the branch a step selects, and folds what is constant', () => {
  const source = fs.readFileSync(DISPATCH, 'utf8');
  // s = (0x1234 // 6 + 416392) % 17 = 5, x = 0x1234, h = 2.
  const lifted = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, signature: '256:256:6:416392:17' }]);
  assert.ok(lifted.resolved >= 4, 'the executed branch must resolve');
  assert.match(lifted.path, /W\[1\] = 102;/);
  assert.doesNotMatch(lifted.path, /if s == 5/, 'a resolved branch is not copied whole');
  // A step whose state selects no branch is counted as a no-op, not as a
  // statement and not as an unresolved condition.
  const miss = liftDispatchPath(source, [{ s: 12, x: 1, h: 1, signature: '256:256:6:416392:17' }]);
  assert.equal(miss.resolved, 0);
  assert.equal(miss.noOp, 1);
  assert.equal(miss.unresolved, 0);
});

test('the folder evaluates only real arithmetic', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const parse = text => parser.parse(`local x = ${text}`).rootNode.namedChildren[0]
    .namedChildren[0].namedChildren[1].namedChildren[0];
  assert.equal(evaluate(parse('(125+256-23)-((125+256-23)//256)*256'), new Map()), 102);
  assert.equal(evaluate(parse('not(a~=7)'), new Map([['a', 7]])), true);
  assert.equal(evaluate(parse('(if 1<2 then 9 else 3)'), new Map()), 9);
  assert.equal(evaluate(parse('a+b'), new Map([['a', 1]])), null, 'an unknown operand is never guessed');
});

test('.flc is a tool command with its own label and output note', () => {
  const tool = TOOLS['.flc'];
  assert.ok(tool, '.flc must be registered');
  assert.equal(tool.key, 'flc');
  assert.match(tool.outputNote, /dispatch step/i);
  const parsed = parseCommand('.flc');
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.tool.key, 'flc');
});

test('the tool router reaches the Polsec lift', async () => {
  const { runTool } = require('../src/tools');
  const dir = tempDir();
  const output = path.join(dir, 'routed.lua');
  const result = await runTool('flc', DISPATCH, output, { timeoutMs: 15000, budgetSteps: 20000, tmpDir: dir });
  assert.equal(result.partialKind, 'polsec-recovery');
  assert.equal(result.statements, 5);
  const written = fs.readFileSync(result.outputPath || output, 'utf8');
  assert.match(written, /-- ==== executed path ====/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the static detector names Fulcrum and escalates to Polsec on VM shape', () => {
  const { analyze } = require('../src/detect');
  const shaped = fs.readFileSync(DISPATCH, 'utf8');
  const banner = analyze(shaped);
  assert.equal(banner.candidates.some(candidate => candidate.family === 'Fulcrum'), true);

  const vmShaped = shaped.replace('local cells = { }', 'local cells = { }\ndecoded = string.char(80, 111, 108)');
  const reading = analyze(vmShaped);
  const polsec = reading.candidates.find(candidate => candidate.family === 'Polsec');
  assert.ok(polsec, 'a VM-shaped Fulcrum file must be read as Polsec');
  assert.equal(polsec.confidence, 'medium');
});

test('a dispatch fetch written behind an extra gate is traced and lifted too', async () => {
  const dir = tempDir();
  const fixture = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-gated.lua');
  const output = path.join(dir, 'gated.flc.path.lua');
  const result = await runPolsec(fixture, output, { timeoutMs: 15000, budgetSteps: 20000 });
  assert.equal(result.status, 'budget');
  assert.ok(result.statements >= 2, `expected lifted statements, got ${result.statements}`);
  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /W\[42\] = getfenv\(\);/);
  // ((9 + 26) - 26) * 8 folds to 72.
  assert.match(source, /W\[7\] = 72;/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('.flc --deep is the only option, and it is accepted once', () => {
  assert.equal(parseCommand('.flc --deep').flcDeep, true);
  assert.equal(parseCommand('.flc').flcDeep, undefined);
  assert.equal(parseCommand('.flc --deep --deep').kind, 'invalid');
  assert.equal(parseCommand('.flc --slow').kind, 'invalid');
});
