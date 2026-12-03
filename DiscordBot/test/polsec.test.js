'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const luaparse = require('luaparse');

const { runPolsec, analyzeSource } = require('../src/polsec');
const { liftDispatchPath, evaluate, formatLua, layOut, respace, foldNumericConstants, dispatchProbes, fetchSignature,
  dispatchLoops, stateTable, renderStateTable, rangeTrees, renderRangeTrees,
  rangeLoops, renderStaticTables } = require('../src/polsec-lift');
const { TOOLS, parseCommand } = require('../src/commands');
const { classifyBlock, vmOps, renderVmOps, MEANING } = require('../src/polsec-vm');
const { compileLuau, runLuau } = require('../src/polsec-compile');
const { extractFunctions, renderDecoders } = require('../src/polsec-decoders');
const { checkPayload, checkAnswers, missingKeys, skeleton } = require('../src/polsec-intake');

const DISPATCH = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-sample.lua');
const WORD = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-word.lua');
const PROBE = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-probe.lua');
const RENAMED = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-renamed.lua');
const SWAPPED = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-swapped.lua');
const RANGE = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-range.lua');
const RANGE_RETURN = path.join(__dirname, 'fixtures', 'polsec', 'dispatch-range-return.lua');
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
  assert.match(pathSection, /notice = table\.concat\(\{ ?'Polsec is a Lua whitelisting service, '/);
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
  const lifted = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, signature: 'div:256:6:416392:17' }]);
  assert.ok(lifted.resolved >= 4, 'the executed branch must resolve');
  assert.match(lifted.path, /W\[1\] = 102;/);
  assert.doesNotMatch(lifted.path, /if s == 5/, 'a resolved branch is not copied whole');
  // A step whose state selects no branch is counted as a no-op, not as a
  // statement and not as an unresolved condition.
  const miss = liftDispatchPath(source, [{ s: 12, x: 1, h: 1, signature: 'div:256:6:416392:17' }]);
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
  assert.equal(parseCommand('.flc').flcAll, undefined);
  assert.equal(parseCommand('.flc --all').flcAll, true);
  const both = parseCommand('.flc --deep --all');
  assert.equal(both.flcDeep, true);
  assert.equal(both.flcAll, true);
  assert.equal(parseCommand('.flc --all --all').kind, 'invalid');
  assert.equal(parseCommand('.flc --deep --deep').kind, 'invalid');
  assert.equal(parseCommand('.flc --slow').kind, 'invalid');
});

test('the dispatch word is restored exactly, so numbers built from it fold', () => {
  const source = fs.readFileSync(WORD, 'utf8');
  // x = 0x1234, h = 2, divisor 256  =>  J = 0x1234 * 256 + 2 = 1192962.
  const lifted = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, site: 0 }]);
  assert.match(lifted.path, /-- step 1: s=5 x=4660 h=2 J=1192962/);
  // J is never left as a name, and the arithmetic that used it is folded.
  assert.doesNotMatch(lifted.path, /\bJ\b(?!\s*=)/, 'the word must not survive as an unknown name');
  assert.match(lifted.path, /Y = \{432474486, -432474290\};/);
  assert.match(lifted.path, /t = 1192962;/);
  // A byte table that fits is one line; the entries are not reordered.
  assert.match(lifted.path, /W\[9\] = \{10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24\};/);
});

test('a conditional the trace cannot answer keeps both sides under one comment', () => {
  const source = fs.readFileSync(WORD, 'utf8');
  const lifted = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, site: 0 }]);
  const lines = lifted.path.split('\n');
  const mark = lines.indexOf('-- unresolved: `W[7] == 3` is not decidable from this step; both sides are kept as written');
  assert.ok(mark >= 0, 'the undecidable conditional must be labelled');
  const block = lines.slice(mark, mark + 6).join('\n');
  assert.match(block, /if W\[7\] == 3 then\n {2}k = 1;\nelse\n {2}k = 2;\nend/);
  assert.equal(lifted.unresolved, 1, 'both sides are one unresolved statement, not two');
});

test('the printer moves whitespace and nothing else', () => {
  // An empty statement after `end` carries nothing, so the sample stops at `end`.
  const source = 'local bt=bl(1023,bc);if bt==bl(1236,bc)then return table.concat(bC)end';
  const printed = formatLua(source).map(line => respace(line)).join('\n');
  // A `;` only separates statements, so it is dropped on both sides before the
  // comparison; every other token must be identical.
  const squeeze = text => text.replace(/\s+/g, '').replace(/;/g, '');
  assert.equal(squeeze(printed), squeeze(source));
  assert.match(printed, /local bt = bl\(1023, bc\);/);
  assert.match(printed, /if bt == bl\(1236, bc\) then/);
  // A string keeps its own spaces: they are content, not layout.
  assert.equal(respace("k='a b';"), "k = 'a b';");
});

test('the branch tests that need state are read at the fetch, per site', () => {
  const source = fs.readFileSync(PROBE, 'utf8');
  // `fl == nil` is a memo test; `W[7] == 3` is a register read. Both belong to the
  // site whose loop holds them, in document order.
  assert.deepEqual(dispatchProbes(source), [{ flags: ['fl'], cells: [7] }]);
  assert.deepEqual(dispatchProbes(fs.readFileSync(WORD, 'utf8')), [{ flags: [], cells: [7] }]);
});

test('a probed step is decided by the record, and a stale probe is not trusted', () => {
  const source = fs.readFileSync(PROBE, 'utf8');
  // At the fetch the flag is still nil and the register still nil: the memo block
  // ran, and `W[7] == 3` was false because W[7] is written later in the branch.
  const fresh = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, site: 0, flags: '1', cells: 'n' }]);
  assert.equal(fresh.unresolved, 0);
  assert.match(fresh.path, /fl = 'set';/);
  assert.match(fresh.path, /W\[10\] = 'other';/);
  assert.doesNotMatch(fresh.path, /-- unresolved:/);

  // A step where the flag is already set and the register already holds 3 takes the
  // other side of both tests.
  const later = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, site: 0, flags: '0', cells: '3' }]);
  assert.equal(later.unresolved, 0);
  assert.doesNotMatch(later.path, /W\[9\] = 'first';/);
  assert.match(later.path, /W\[10\] = 'three';/);

  // A trace that carries no probes keeps the honest form: both sides, one comment.
  const blind = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, site: 0 }]);
  assert.equal(blind.unresolved, 2);
  assert.match(blind.path, /-- unresolved: `fl == nil` is not decidable from this step/);
});

test('an unknown value is never taken for non-nil', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const condition = text => parser.parse(`if ${text} then end`).rootNode
    .namedChildren[0].childForFieldName('condition');
  // Nothing is known about `fl`, so `fl == nil` cannot be answered either way.
  assert.equal(evaluate(condition('fl == nil'), new Map()), null);
  assert.equal(evaluate(condition('fl ~= nil'), new Map()), null);
});

test('a run records the probes, so the lifted path needs no guess', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'probe.flc.path.lua');
  const result = await runPolsec(PROBE, output, { timeoutMs: 15000, budgetSteps: 20000 });
  assert.equal(result.status, 'budget');
  assert.equal(result.unresolved, 0, 'a probed fixture must lift without an open branch');
  const source = fs.readFileSync(output, 'utf8');
  assert.doesNotMatch(source, /-- unresolved:/);
  assert.match(source, /-- dispatch: .*every step was decided from the trace/);
  assert.match(source, /W\[9\] = 'first';/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the names in a fetch are read, not assumed', () => {
  const source = fs.readFileSync(RENAMED, 'utf8');
  // Nothing here is called J/x/h/s, but the shape is the same dispatch.
  assert.equal(fetchSignature('local word = gen(U, g); local low = word // 256; local high = word % 256;'
    + ' local state = (low // 6 + 416392) % 17;'), 'div:256:6:416392:17');
  // Three statements that do not agree are not a fetch.
  assert.equal(fetchSignature('local low = word // 256; local high = other % 256;'
    + ' local state = (low // 6 + 416392) % 17;'), null);
  assert.equal(fetchSignature('local low = word // 256; local high = word % 256;'
    + ' local state = (high // 6 + 416392) % 17;'), null);

  // The word still folds under its own name, and the label uses that name.
  const lifted = liftDispatchPath(source, [{ s: 5, x: 0x1234, h: 2, site: 0 }]);
  assert.match(lifted.path, /-- step 1: state=5 low=4660 high=2 word=1192962/);
  assert.match(lifted.path, /Y = \{432474486, -432474290\};/);
  assert.equal(lifted.unresolved, 0);
});

test('a renamed wrapper is traced through the run, not just the lift', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'renamed.flc.path.lua');
  const result = await runPolsec(RENAMED, output, { timeoutMs: 15000, budgetSteps: 20000 });
  assert.equal(result.status, 'budget');
  assert.ok(result.steps >= 1, `the renamed fetch must still be traced, got ${result.steps}`);
  const source = fs.readFileSync(output, 'utf8');
  assert.match(source, /-- step 1: state=5 low=4660 high=2 word=1192962/);
  assert.match(source, /t = 1192962;/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a split written the other way round still gives the word back', () => {
  const source = fs.readFileSync(SWAPPED, 'utf8');
  // low = word % 8192, high = word // 8192  =>  word = high * 8192 + low.
  const lifted = liftDispatchPath(source, [{ s: 2, x: 4660, h: 7, site: 0 }]);
  assert.match(lifted.path, /-- step 1: state=2 low=4660 high=7 word=62004/);
  assert.match(lifted.path, /t = 62004;/);
  assert.match(lifted.path, /W\[5\] = 'swapped';/);
  assert.equal(lifted.unresolved, 0);
  // The state formula has no division in it here, and that is the same shape.
  assert.equal(fetchSignature('local a = W // 4; local b = W % 4; local s = (a + 9) % 3;'), 'div:4:1:9:3');
  assert.equal(fetchSignature('local a = W % 4; local b = W // 4; local s = (a + 9) % 3;'), 'mod:4:1:9:3');
  // Two statements that disagree about the split are not a fetch.
  assert.equal(fetchSignature('local a = W // 4; local b = W // 4; local s = (a + 1) % 3;'), null);
  assert.equal(fetchSignature('local a = W // 4; local b = W % 8; local s = (a + 1) % 3;'), null);
});

test('a loop that never tests its state is not treated as a dispatch site', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const withTest = 'while true do local w = m(U, g); local x = w // 512; local h = w % 512;'
    + ' local s = (x + 7) % 5; if s == 2 then U = 1 end end';
  const withoutTest = 'while true do local w = m(U, g); local x = w // 512; local h = w % 512;'
    + ' local s = (x + 7) % 5; if x == 2 then U = 1 end end';
  assert.equal(dispatchLoops(withTest, parser.parse(withTest).rootNode).length, 1);
  assert.equal(dispatchLoops(withoutTest, parser.parse(withoutTest).rootNode).length, 0);
});

test('a fetch written inside repeat is still its own site', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const source = 'repeat local w = m(U, g); local x = w // 512; local h = w % 512;'
    + ' local s = (x + 7) % 5; if s == 2 then U = 1 end until done';
  const loops = dispatchLoops(source, parser.parse(source).rootNode);
  assert.equal(loops.length, 1);
  assert.equal(loops[0].node.type, 'repeat_statement');
  // Walking past the repeat would either lose the site or credit it to an outer
  // loop; nesting one inside the other shows the inner one is the fetch's own.
  const nested = 'while true do local a = m(U, g); local x = a // 512; local h = a % 512;'
    + ' local s = (x + 7) % 5; if s == 2 then U = 1 end'
    + ' repeat local w = m(U, g); local y = w // 512; local z = w % 512;'
    + ' local t = (y + 7) % 5; if t == 3 then U = 2 end until done end';
  const both = dispatchLoops(nested, parser.parse(nested).rootNode);
  assert.deepEqual(both.map(loop => loop.node.type), ['while_statement', 'repeat_statement']);
});

test('the static table lists every state of a site, and decides nothing', () => {
  const table = stateTable(fs.readFileSync(DISPATCH, 'utf8'));
  assert.equal(table.sites.length, 1);
  assert.deepEqual(table.sites[0].blocks.map(block => block.state), [5]);
  const body = table.sites[0].blocks[0].lines.join('\n');
  // The conditions are the file's own, and no branch is decided: this table says
  // what the file has, not what a run did with it. Constant arithmetic is the one
  // exception, because it cannot depend on the run at all: `((125 + 256 - 23) -
  // ...) % 256` is the byte the wrapper meant.
  // A chain of tests with no `else` anywhere is one condition: the dispatch the
  // obfuscator nests 70 deep reads as what it tests.
  assert.match(body, /if \(0x1234 == x\) and \(not \(h <= 1 or h >= 3\)\) then/);
  assert.match(body, /W\[1\] = 102;/);
  const rendered = renderStateTable(table);
  assert.match(rendered, /-- site 0: J = x \* 256 \+ h, s = \(x \/\/ 6 \+ 416392\) % 17, 1 state/);
  assert.match(rendered, /-- \[s=5\]/);
  assert.match(rendered, /static, not a path/);
});

test('--all appends the dispatch table below the executed path', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'all.flc.path.lua');
  const result = await runPolsec(RENAMED, output, { timeoutMs: 15000, budgetSteps: 20000, allStates: true });
  assert.equal(result.stateBlocks, 1);
  const text = fs.readFileSync(output, 'utf8');
  assert.ok(text.indexOf('==== end of path ====') < text.indexOf('==== every state block'),
    'the table is appended, the path stays on top');
  assert.match(text, /-- site 0: word = low \* 256 \+ high, state = \(low \/\/ 6 \+ 416392\) % 17/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a loop with no state is a range dispatch, and its leaf is decided by the numbers', () => {
  const source = fs.readFileSync(RANGE, 'utf8');
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const root = parser.parse(source).rootNode;
  // The two shapes never overlap: a state fetch is not a range site, and a range
  // fetch is not a state site.
  assert.equal(dispatchLoops(source, root).length, 0);
  assert.equal(rangeLoops(source, root).length, 1);

  const table = rangeTrees(source);
  assert.equal(table.sites.length, 1);
  assert.equal(table.sites[0].index, 1000);
  assert.deepEqual(table.sites[0].leaves.map(leaf => leaf.when),
    ['low < 5000 and low < 4700 and high == 3']);
  // The two outer tests are one bound on `low`: less than 5000 and less than
  // 4700 is less than 4700, and the halves are integers, so it ends at 4699.
  assert.equal(table.sites[0].leaves[0].bounds, 'low <= 4699, high == 3');
  assert.match(renderRangeTrees(table), /-- site 1000: word = high \* 8192 \+ low, no state/);

  // 4660 is inside both bounds and high is 3, so the leaf is reached; the word is
  // high * D + low because the split keeps the low half in `low`.
  const lifted = liftDispatchPath(source, [{ site: 1000, s: -1, x: 4660, h: 3 }]);
  assert.match(lifted.path, /-- step 1: range low=4660 high=3 word=29236/);
  assert.match(lifted.path, /t = 29236;/);
  assert.match(lifted.path, /W\[7\] = 'small';/);
  assert.equal(lifted.unresolved, 0);
  // A step outside the range reaches no leaf, and says so instead of guessing.
  const outside = liftDispatchPath(source, [{ site: 1000, s: -1, x: 9000, h: 3 }]);
  assert.equal(outside.resolved, 0);
  assert.equal(outside.noOp, 1);
});

test('a range loop is traced through a run and lifted from the trace', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'range.flc.path.lua');
  const result = await runPolsec(RANGE, output, { timeoutMs: 15000, budgetSteps: 20000 });
  assert.equal(result.status, 'budget');
  assert.ok(result.statements >= 2, 'the leaf must be lifted from the trace');
  assert.equal(result.steps >= 1, true);
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /-- step 1: range low=4660 high=3 word=29236/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('--all writes the range leaves as well as the state blocks', async () => {
  const dir = tempDir();
  const output = path.join(dir, 'both.flc.path.lua');
  const result = await runPolsec(RANGE, output, { timeoutMs: 15000, budgetSteps: 20000, allStates: true });
  assert.equal(result.stateBlocks, 0);
  assert.equal(result.rangeLeaves, 1);
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /==== range-dispatched loops \(no state variable\) ====/);
  assert.match(text, /-- when low < 5000 and low < 4700 and high == 3/);
  // The contents list numbers the lines of the file the reader gets, so a site's
  // entry must land on that site even with the path above it.
  const lines = text.split('\n');
  const entries = lines.filter(line => /^-- site \d+\s+(state|range)\s+.*line \d+  /.test(line));
  assert.equal(entries.length, 1);
  const found = /line (\d+)  /.exec(entries[0]);
  assert.match(lines[Number(found[1]) - 1], /^-- site 1000:/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a chain of range tests reads as an interval, or as nothing at all', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const known = new Set(['low', 'high', 'word']);
  const boundsOf = text => {
    const source = `while true do local word = m(U, g); local low = word % 512;`
      + ` local high = word // 512; if ${text} then t = 1 end end`;
    const table = rangeTrees(source);
    return table.sites[0] ? table.sites[0].leaves.map(leaf => leaf.bounds) : [];
  };
  // A bound is closed and inclusive: `< 4700` is `<= 4699`, `~=` is two sides.
  assert.deepEqual(boundsOf('low < 4700'), ['low <= 4699']);
  assert.deepEqual(boundsOf('low ~= 4700'), ['low <= 4699 or >= 4701']);
  // `or` is a union, `not` is a complement, and the two compose.
  assert.deepEqual(boundsOf('low < 10 or low > 20'), ['low <= 9 or >= 21']);
  assert.deepEqual(boundsOf('not(low >= 10)'), ['low <= 9']);
  assert.deepEqual(boundsOf('not(high < 10 or high > 20)'), ['high in 10..20']);
  // The complement of a condition that is always true is no value at all, and
  // that is said rather than printed as an empty bound.
  assert.deepEqual(boundsOf('not(high >= 10 or high <= 20)'), ['unreachable']);
  // Two variables at once stay two bounds.
  assert.deepEqual(boundsOf('low < 10 and high > 3'), ['low <= 9, high >= 4']);
  // A condition about a register is not a range: the leaf keeps its text and
  // carries no interval, rather than a bound it cannot justify.
  assert.deepEqual(boundsOf('low < 10 and W[7] == 3'), ['']);
});

test('the contents list points at the line each site starts on', () => {
  for (const fixture of [RANGE, DISPATCH]) {
    const source = fs.readFileSync(fixture, 'utf8');
    const table = renderStaticTables(stateTable(source), rangeTrees(source));
    const lines = table.split('\n');
    const entries = lines.filter(line => /^-- site \d+\s+(state|range)\s+/.test(line));
    assert.ok(entries.length >= 1, 'a site must be listed in the contents');
    for (const entry of entries) {
      const found = /^-- site (\d+)\s+(state|range)\s+.*line (\d+)  /.exec(entry);
      assert.ok(found, `unreadable contents line: ${entry}`);
      const target = lines[Number(found[3]) - 1];
      assert.match(target, new RegExp(`^-- site ${found[1]}:`),
        `contents says site ${found[1]} starts at line ${found[3]}`);
    }
  }
});

// The obfuscator writes `then(199+1)else` with no spaces; folding the constant must
// not glue the value to the keywords, because `then200else` is not Luau.
test('a folded constant keeps the space it needs', () => {
  assert.equal(foldNumericConstants('O = (if c == 1 then(199+1)else X);'), 'O = (if c == 1 then 200 else X);');
  assert.equal(foldNumericConstants('O = (if c == 1 then (199+1) else X);'), 'O = (if c == 1 then 200 else X);');
  assert.equal(foldNumericConstants('x = a*(2+3)'), 'x = a*5');
});

// Two statements the wrapper writes that carry no value: a test whose two sides
// are the same expression, and a register write the next statement overwrites.
test('an if with the same expression on both sides is that expression', () => {
  const printed = (source) => formatLua(source).map(line => respace(line));
  assert.deepEqual(printed('x = (if a then W else W)'), ['x = W;']);
  assert.deepEqual(printed('x = (if not a then W[1] else W[1])'), ['x = W[1];']);
  // Different sides stay: the test decides which one is taken.
  assert.deepEqual(printed('x = (if a then W else W[371])'), ['x = (if a then W else W[371]);']);
  // A test that calls something is kept, because the call is part of what ran.
  assert.deepEqual(printed('x = (if f() then W else W)'), ['x = (if f() then W else W);']);
});

test('a register write the next statement overwrites is dropped, and only then', () => {
  const printed = (source) => formatLua(source).map(line => respace(line));
  assert.deepEqual(printed('x = 1; x = 2; x = 3'), ['x = 3;']);
  assert.deepEqual(printed('if a then x = 1; x = 2 end'), ['if a then', '  x = 2;', 'end']);
  // The dropped value is read when the second statement is built, so it stays.
  assert.deepEqual(printed('x = 1; x = x + 1'), ['x = 1;', 'x = x + 1;']);
  // A call may do anything, so it is never dropped.
  assert.deepEqual(printed('x = f(); x = 2'), ['x = f();', 'x = 2;']);
  // A table cell is observable: writing one is never dead.
  assert.deepEqual(printed('W[1] = 3; W[1] = 4'), ['W[1] = 3;', 'W[1] = 4;']);
  // Two writes to the same register are only adjacent when nothing sits between them.
  assert.deepEqual(printed('x = 1; y = 2; x = 3'), ['x = 1;', 'y = 2;', 'x = 3;']);
});

// A `do` block that declares a temporary nothing reads scopes nothing either: the
// statements move out and the wrapper disappears. A block that declares a real
// local keeps its `do`, because that local would otherwise escape.
test('a dead temporary takes its do block with it, and a real local does not', () => {
  const printed = (source) => formatLua(source).map(line => respace(line));
  assert.deepEqual(printed('do local P; a = b; b = c end'), ['a = b;', 'b = c;']);
  assert.deepEqual(printed('do local P; local q = 1; a = q end'),
    ['do', '  local P;', '  local q = 1;', '  a = q;', 'end']);
  assert.deepEqual(printed('do local P; a = P end'),
    ['do', '  local P;', '  a = P;', 'end']);
});

// The wrapper shuffles its register file through one temporary:
// `do local P; P = a; a = b; b = P end`. The copies read the block's own older
// values, so they are one parallel assignment, and the temporary disappears.
test('a shuffle through a temporary is printed as one parallel assignment', () => {
  const printed = (source) => formatLua(source).map(line => respace(line));
  assert.deepEqual(printed('do local P; P = t; t = p; p = P end'), ['t, p = p, t;']);
  assert.deepEqual(printed('do local P; P = a; a = b; b = c; c = P end'), ['a, b, c = b, c, a;']);
  assert.deepEqual(printed('do local P; P = x; a = b; b = P end'), ['a, b = b, x;']);
  // A rotation written without a capture of the whole cycle keeps its shape: a
  // value written before it is read cannot be reordered into a parallel form.
  assert.deepEqual(printed('do local P; a = 1; b = a; P = b end'),
    ['do', '  local P;', '  a = 1;', '  b = a;', '  P = b;', 'end']);
  assert.deepEqual(printed('do local P; P = a; a = b; b = a end'),
    ['do', '  local P;', '  P = a;', '  a = b;', '  b = a;', 'end']);
  // A temporary that is read but never captured is not a shuffle: `b` gets nil.
  assert.deepEqual(printed('do local P; a = b; b = P end'),
    ['do', '  local P;', '  a = b;', '  b = P;', 'end']);
});

// `if a then if b then … end end` and `if a and b then … end` are the same test,
// and the obfuscator nests the first shape up to 70 levels deep. Merging is only
// done when neither branch has an `else`: an inner `else` belongs to the inner
// test, not to the conjunction.
test('an else-free chain of tests is one condition', () => {
  const merged = formatLua('if a then if b then if c then x = 1 end end end').map(line => respace(line));
  assert.deepEqual(merged, ['if a and b and c then', '  x = 1;', 'end']);
  // A condition that is not a name or a comparison is parenthesised, so `and`
  // cannot rebind it.
  assert.deepEqual(formatLua('if a or b then if not c then x = 1 end end').map(line => respace(line)),
    ['if (a or b) and not c then', '  x = 1;', 'end']);
  // With an `else` inside, the two shapes are not the same program.
  assert.deepEqual(formatLua('if a then if b then x = 1 else y = 2 end end').map(line => respace(line)),
    ['if a then', '  if b then', '    x = 1;', '  else', '    y = 2;', '  end', 'end']);
  // Nor when the outer test has a branch of its own.
  assert.deepEqual(formatLua('if a then if b then x = 1 end elseif c then y = 2 end').map(line => respace(line)),
    ['if a then', '  if b then', '    x = 1;', '  end', 'elseif c then', '  y = 2;', 'end']);
});

// The wrapper writes its data as arithmetic: a byte table is `(138 + 256 - 36) -
// (((138 + 256 - 36)) // 256) * 256`. Constant arithmetic cannot depend on a run,
// so the static sections fold it and a reader sees the bytes.
test('constant arithmetic in a static block is folded, and nothing else is', () => {
  const source = `-- This file was obfuscated by Fulcrum [ https://polsec.net ]
local W = { }
local gen = function(a, b) return 1 end
local U, g = 1, 2
while true do local J = gen(U, g); local low = J % 8192; local high = J // 8192;
  if low < 4000 then
    W[1] = (88 + 30) - 30
    W[2] = { (138 + 256 - 36) - (((138 + 256 - 36)) // 256) * 256, 5 * 5, 'a' .. 'b' }
    W[3] = low
    W[4] = 10 ^ 21
  end
end
`;
  const leaf = rangeTrees(source).sites[0].leaves[0].lines.join('\n');
  assert.match(leaf, /W\[1\] = 88;/, 'a constant sum is one number');
  assert.match(leaf, /W\[2\] = \{102, 25, 'a' \.\. 'b'\};/, 'a masked byte is the byte, and a string is left alone');
  assert.match(leaf, /W\[3\] = low;/, 'a value that depends on the run is not folded');
  // 10 ^ 21 prints as `1e+21`, which Lua does not read back, so it stays as written.
  assert.match(leaf, /W\[4\] = 10 \^ 21;/);
  // The header says so, because a folded table must not look like a lifted one.
  assert.match(renderRangeTrees(rangeTrees(source)), /only constant arithmetic is folded/);
});

// Every `elseif` is a sibling of the `if`, not a nested alternative. Following
// the alternative field reached only the first branch and then printed `end`,
// so a table that looked complete was missing 407 KB of the Polsec sample.
test('an if with several elseif branches prints every branch', () => {
  const source = 'if a then x = 1 elseif b then y = 2 elseif c then z = 3 else w = 4 end';
  const lines = formatLua(source).map(line => respace(line));
  assert.deepEqual(lines, [
    'if a then', '  x = 1;', 'elseif b then', '  y = 2;', 'elseif c then', '  z = 3;', 'else', '  w = 4;', 'end',
  ]);
});

// The formatter may change whitespace and add a `;`. It may not change a token:
// a dropped branch is a table that lies about the code, and nothing downstream
// would notice.
// A statement longer than a screen is broken at its own commas and `=`. The split
// points come from a scanner that steps over strings and brackets, so a comma in
// `'a, b'` is not one and `t[1]` is not a long bracket.
test('a long statement is laid out at its own commas, and nothing else moves', () => {
  const long = 'o, Y, u = (if a then x else y), (if a then y else z), (if a then z else o);';
  assert.deepEqual(layOut([long]), [long], 'a statement that fits is left alone');

  const wide = `o, ${Array.from({ length: 20 }, (_, i) => `W[${i}][${i}][1]`).join(', ')} = `
    + `${Array.from({ length: 20 }, (_, i) => `(if a then W[${i}][1] else o)`).join(', ')};`;
  const lines = layOut([wide]);
  assert.ok(lines.length > 2, 'the statement is split');
  assert.ok(lines.every(line => line.length <= 140), 'and no line is long');
  // Every character is still there, in the same order: a layout is whitespace.
  assert.equal(lines.join(' ').replace(/\s+/g, ''), wide.replace(/\s+/g, ''));

  // A string keeps its commas: the literal is never broken, even when the line
  // around it is too long (the value moves to its own line instead).
  const literal = `'${'a, '.repeat(60)}z'`;
  const quoted = `s = ${literal};`;
  const quotedLines = layOut([quoted]);
  assert.ok(quotedLines.some(line => line.includes(literal)), 'the string is still one piece');
  assert.equal(quotedLines.join(' ').replace(/\s+/g, ''), quoted.replace(/\s+/g, ''));
  assert.deepEqual(layOut(['W[1] = {{1, 2}, {3, 4}, {5, 6}};']), ['W[1] = {{1, 2}, {3, 4}, {5, 6}};']);

  // A table that fits stays inline, however many fields it has: a reader wants
  // the bytes, not a column of one byte per line.
  assert.deepEqual(layOut(['t = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13};']),
    ['t = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13};']);

  // One that does not fit is packed, several fields per line, and the `}` closes
  // on the last line.
  const bytes = `t = {${Array.from({ length: 200 }, (_, i) => i % 256).join(', ')}};`;
  const packed = layOut([bytes]);
  assert.ok(packed.length > 3, 'the table is laid out');
  assert.ok(packed.every(line => line.length <= 140), 'and no line is long');
  assert.match(packed[0], /^t = \{$/);
  assert.match(packed[packed.length - 1], /\};$/);
  assert.equal(packed.join(' ').replace(/\s+/g, ''), bytes.replace(/\s+/g, ''));

  // A condition too long for one line breaks at `and`, before the `then`.
  const condition = `if ${Array.from({ length: 12 }, (_, i) => `W[${i}] == ${i}`).join(' and ')} then`;
  const split = layOut([condition]);
  assert.ok(split.length > 2, 'the condition is split');
  assert.match(split[0], /^if W\[0\] == 0$/);
  assert.match(split[split.length - 1], /^  and W\[11\] == 11 then$/);
  assert.equal(split.join(' ').replace(/\s+/g, ''), condition.replace(/\s+/g, ''));
});

// Before the protected program can be written back as source, the state branches
// have to be named: each one is an instruction implementation of the VM. The
// classification reads the code only — no run, no guess — and the counts are what
// says how much of the interpreter is bookkeeping.
// A gate reaches its body only after a host answer. This pass never invents one:
// it replays the answers a real run received, and says in the report which
// requests were answered and which are still open.
test('a recorded host answer is replayed to reach the body, and nothing is invented', async () => {
  const dir = tempDir();
  const fixture = path.join(__dirname, 'fixtures', 'polsec', 'host-sample.lua');
  const plain = path.join(dir, 'plain.flc.path.lua');
  const stopped = await runPolsec(fixture, plain, { timeoutMs: 15000, budgetSteps: 20000 });
  const stoppedText = fs.readFileSync(plain, 'utf8');
  assert.equal(stopped.status, 'complete', 'the run ends at the refusal');
  assert.doesNotMatch(stoppedText, /-- step 2:/, 'the body step is never reached');
  assert.match(stoppedText, /-- host answers: 0 answered from a recording, 1 unanswered/);
  assert.match(stoppedText, /-- http: https:\/\/example\.test\/body/);

  const reached = path.join(dir, 'reached.flc.path.lua');
  const continued = await runPolsec(fixture, reached, {
    timeoutMs: 15000,
    budgetSteps: 20000,
    hostAnswers: { 'http https://example.test/body': 'BODY' },
  });
  const reachedText = fs.readFileSync(reached, 'utf8');
  assert.notEqual(continued.status, 'complete', 'the run goes on past the gate');
  assert.match(reachedText, /-- host answers: 1 answered from a recording, 0 unanswered/);
  assert.match(reachedText, /-- step 2:/, 'the body step is reached');
  assert.match(reachedText, /W\[1\] = string\.char\(66, 79, 68, 89\);/);
  assert.match(reachedText, /no response was invented/);

  // The same answers can come from a file, and a file that is not JSON is refused.
  const answersFile = path.join(dir, 'host.json');
  fs.writeFileSync(answersFile, JSON.stringify({ 'http https://example.test/body': 'BODY' }));
  const fromFile = path.join(dir, 'file.flc.path.lua');
  await runPolsec(fixture, fromFile, { timeoutMs: 15000, budgetSteps: 20000, hostFile: answersFile });
  assert.match(fs.readFileSync(fromFile, 'utf8'), /-- step 2:/);

  const brokenFile = path.join(dir, 'broken.json');
  fs.writeFileSync(brokenFile, 'not json');
  await assert.rejects(
    runPolsec(fixture, path.join(dir, 'broken.flc.path.lua'), { hostFile: brokenFile }),
    error => error.code === 'POLSEC_HOST_FILE');
  fs.rmSync(dir, { recursive: true, force: true });
});

// The two files a run needs are checked before the run: a report is not a payload,
// and a request without an answer is not an empty answer.
test('the intake check refuses what only looks like a payload or an answer', () => {
  const dir = tempDir();
  const report = checkPayload(path.join(__dirname, '..', '..', 'Polsec', 'samples',
    'polsec-gate-cb77e75b9ed3962e.flc.all.fixed.lua'));
  assert.equal(report.ok, false);
  assert.match(report.problems.join(' | '), /this is a report this tool wrote/);
  assert.equal(checkPayload(path.join(__dirname, 'fixtures', 'polsec', 'host-sample.lua')).ok, true);
  assert.equal(checkPayload(path.join(dir, 'missing.lua')).ok, false);

  const good = path.join(dir, 'good.json');
  fs.writeFileSync(good, JSON.stringify({ 'http https://example.test/body': 'BODY' }));
  const answers = checkAnswers(good);
  assert.equal(answers.ok, true);
  assert.deepEqual(answers.answers, { 'http https://example.test/body': 'BODY' });

  // A key without a kind, a kind nothing asks about, a placeholder, and a body
  // that is not a string: each is named, not skipped.
  const mixed = path.join(dir, 'mixed.json');
  fs.writeFileSync(mixed, JSON.stringify({
    'https://example.test/body': 'BODY',
    'nonsense https://example.test/body': 'BODY',
    'http https://example.test/other': { base64: 'Qk9EWQ==' },
  }));
  const checked = checkAnswers(mixed);
  assert.equal(checked.ok, false);
  assert.match(checked.problems.join(' | '), /must be `kind key`/);
  assert.match(checked.problems.join(' | '), /not a kind this run asks about/);
  assert.match(checked.problems.join(' | '), /a body must be a string/);

  const placeholder = path.join(dir, 'placeholder.json');
  fs.writeFileSync(placeholder, JSON.stringify({ 'http https://example.test/body': null }));
  const pending = checkAnswers(placeholder);
  assert.equal(pending.ok, true);
  assert.deepEqual(pending.answers, {});
  assert.match(pending.notes.join(' | '), /still null/);

  assert.deepEqual(missingKeys(['http a', 'http b', 'http a'], { 'http a': 'x' }), ['http b']);
  assert.equal(skeleton(['http a', 'http b'], { 'http a': 'x' }),
    '{\n  "http a": "x",\n  "http b": null\n}\n');
  fs.rmSync(dir, { recursive: true, force: true });
});

// The gate's own arithmetic is the one part of the wrapper that lifts out whole:
// four pure functions, no registers, no dispatch. Extracted as source, they have to
// compile and to decode what the same arithmetic encoded.
test('the decoders lift out of the path as source that runs', async () => {
  const listing = fs.readFileSync(path.join(__dirname, '..', '..', 'Polsec', 'samples',
    'polsec-gate-cb77e75b9ed3962e.flc.all.fixed.lua'), 'utf8');
  const functions = extractFunctions(listing);
  assert.deepEqual(functions.map(fn => fn.name), ['ad', 'ae', 'ah', 'af']);
  assert.deepEqual(functions[0].params, ['ag', 'bs', 'A']);

  const { source, functions: rendered } = renderDecoders(listing, { sourceName: 'listing' });
  assert.equal(rendered.length, 4);
  // `W[89]` is `string.char` in that path, and the header says so; no code line
  // still reads the register.
  const code = source.split('\n').filter(line => !line.startsWith('--')).join('\n');
  assert.doesNotMatch(code, /W\[89\]/);
  assert.match(source, /^-- One name was substituted, and the file says why: W\[89\] is$/m);
  assert.match(source, /string\.char\(/);
  assert.match(source, /^local unpack = unpack or table\.unpack$/m);

  // The extracted file decodes a message encoded with the same arithmetic.
  const key = [3, 5, 7, 11, 13, 17, 19];
  const seed = 12345;
  const inverse = (value) => { for (let x = 1; x < 256; x += 1) if ((value * x) % 256 === 1) return x; return null; };
  const [a1, a2, a3, a4, a5, a6, a7] = key;
  const inverseKey = inverse(a7);
  let state = seed;
  const cipher = [];
  for (const character of 'Hello, Polsec body!') {
    state = (state * a5 + a3) % 16777216;
    const cg = Math.floor(state / 256);
    const cj = Math.floor(state / 65536);
    const bh = (cj + a2) * (cg + a1) * a6 + state;
    const byte = (((bh + character.charCodeAt(0) * inverseKey) % 256) + 256) % 256;
    cipher.push(byte);
    state += byte * a4;
  }
  const decoded = await runLuau(source, `ad({${key.join(',')}}, {${cipher.join(',')}}, ${seed})`);
  assert.equal(decoded, 'Hello, Polsec body!');
});

// One command for one payload: it has to say what it produced and, when there is
// no body, the one thing that would get one — the answer for each request.
test('the one-command pass names the requests that stand between it and a body', () => {
  const { execFileSync } = require('node:child_process');
  const dir = tempDir();
  const script = path.join(__dirname, '..', 'scripts', 'polsec-full.js');
  const fixture = path.join(__dirname, 'fixtures', 'polsec', 'host-sample.lua');
  const run = (extra) => execFileSync(process.execPath, [script, fixture, '--out', dir, ...extra], { encoding: 'utf8' });

  const without = run([]);
  assert.match(without, /status {7}complete, no body reached/);
  assert.match(without, /"http https:\/\/example\.test\/body": "<the response body a real client received>"/);
  assert.match(without, /luau {9}compiler accepts the listing/);

  const answers = path.join(dir, 'answers.json');
  fs.writeFileSync(answers, JSON.stringify({ 'http https://example.test/body': 'BODY' }));
  const withAnswers = run(['--answers', answers]);
  assert.match(withAnswers, /every request this run made was answered/);
  assert.match(withAnswers, /"budget"/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// A dry run answers "does it execute", not "is it Luau": every name the listing
// does not define is a stub, every loop is bounded, and the cells the image
// recorded start with the values the wrapper held.
test('the sandbox runs the listing under stubs, and the image seeds its cells', async () => {
  const { dryRunListing, seedFromImage } = require('../src/polsec-dryrun');
  assert.equal(seedFromImage(JSON.stringify({ tables: [{ cells: { 7: 42, 9: 'AB', 514: { 23: { 1: 7 } } } }] })),
    'W[7] = 42\nW[9] = "AB"\nW[514][23][1] = 7');

  assert.equal((await dryRunListing('local a = 1\nlocal b = a + 2')).ran, true);
  // A loop the wrapper never leaves is still bounded, and says which budget stopped it.
  const looped = await dryRunListing('local a = 1\nwhile true do a = a + 1 end', { budgetSteps: 2000 });
  assert.equal(looped.ran, false);
  assert.match(looped.error, /DRYRUN_LOOP_BUDGET/);
  // A comparison against a stub table is a real type error — unless the image
  // says what the cell held, which is the whole point of taking one.
  const listing = 'if W[7] <= 42 then local ok = true end';
  assert.match((await dryRunListing(listing)).error, /attempt to compare table <= number/);
  const seeded = await dryRunListing(listing, { image: JSON.stringify({ tables: [{ cells: { 7: 42 } }] }) });
  assert.equal(seeded.ran, true);

  // In a report, the sandbox line and the cell legend are printed together.
  const dir = tempDir();
  const fixture = path.join(__dirname, 'fixtures', 'polsec', 'image-sample.lua');
  const out = path.join(dir, 'sandbox.flc.path.lua');
  const result = await runPolsec(fixture, out, {
    timeoutMs: 15000, budgetSteps: 20000, dumpFile: path.join(dir, 'image.json'), sandbox: true,
  });
  assert.equal(result.sandbox.ran, true);
  const text = fs.readFileSync(out, 'utf8');
  assert.match(text, /^-- cell: W\[7\] = 42$/m);
  assert.match(text, /^-- cell: W\[9\] = "AB"$/m);
  assert.match(text, /^-- sandbox: the listing ran \d+ step\(s\) with every name it does not define stubbed, then ended$/m);
  fs.rmSync(dir, { recursive: true, force: true });
});

// Two shuffles in a row are one shuffle: the same registers, moved twice, read as
// a single parallel assignment — or as nothing at all when the pair cancels.
test('two shuffles in a row are composed, and a pair that cancels is dropped', () => {
  const printed = (source) => formatLua(source).map(line => respace(line));
  assert.deepEqual(printed('a, b = b, a; b, c = c, b'), ['a, b, c = b, c, a;']);
  assert.deepEqual(printed('a, b = b, a; a, b = b, a'), []);
  assert.deepEqual(printed('a, b, c = b, c, a; a, b, c = c, a, b'), []);
  assert.deepEqual(printed('x = 1; a, b = b, a; a, b = b, a; y = 2'), ['x = 1;', 'y = 2;']);
  // A second shuffle that overwrites both registers simply wins.
  assert.deepEqual(printed('a, b = b, a; a, b = c, d'), ['a, b = c, d;']);
  // Shuffles that share no register are left as they are, and so is a cell.
  assert.deepEqual(printed('a, b = b, a; c, d = d, c'), ['a, b = b, a;', 'c, d = d, c;']);
  assert.deepEqual(printed('a, b = b, a; W[1], b = b, W[1]'),
    ['a, b = b, a;', 'W[1], b = b, W[1];']);
});

// A listing is Luau only if the Luau compiler says so; the grammar and the
// formatter are approximations of that answer, so the compiler is asked directly.
test('the compiler decides whether a listing is Luau, and the header says so', async () => {
  assert.equal((await compileLuau('local a = 1\nreturn a')).ok, true);
  const rejected = await compileLuau('if a then');
  assert.equal(rejected.ok, false);
  assert.equal(rejected.count, 1);
  assert.match(rejected.errors[0], /Expected 'end'/);

  const dir = tempDir();
  const fixture = path.join(__dirname, 'fixtures', 'polsec', 'host-sample.lua');
  const out = path.join(dir, 'validated.flc.path.lua');
  const result = await runPolsec(fixture, out, {
    timeoutMs: 15000, budgetSteps: 20000,
    hostAnswers: { 'http https://example.test/body': 'BODY' }, validate: true,
  });
  assert.equal(result.luau.ok, true);
  const text = fs.readFileSync(out, 'utf8');
  assert.match(text, /^-- luau: the compiler accepts this listing as Luau$/m);
  // The line is a comment, so adding it cannot change the verdict — but the file
  // that lands on disk is compiled again to prove exactly that.
  assert.equal((await compileLuau(text)).ok, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

// The sample in `Polsec/samples/` is the biggest listing this pass produces; if
// the compiler accepts it, the shape of the output is Luau and not merely
// tree-sitter-shaped.
test('the committed sample compiles as Luau', async () => {
  const sample = path.join(__dirname, '..', '..', 'Polsec', 'samples', 'polsec-gate-cb77e75b9ed3962e.flc.all.fixed.lua');
  if (!fs.existsSync(sample)) return;
  const result = await compileLuau(fs.readFileSync(sample, 'utf8'));
  assert.equal(result.ok, true, (result.errors || []).join(' | '));
});

// What the wrapper held when it first called out is a fact of the run, not a
// reading of the code: the image is the state table itself, written out with the
// registers in it. Without `dumpFile` nothing is captured.
test('the register image is taken at the first host call, and only when it is asked for', async () => {
  const dir = tempDir();
  const fixture = path.join(__dirname, 'fixtures', 'polsec', 'image-sample.lua');
  const out = path.join(dir, 'image.flc.path.lua');
  const imagePath = path.join(dir, 'registers.json');
  const result = await runPolsec(fixture, out, { timeoutMs: 15000, budgetSteps: 20000, dumpFile: imagePath });
  assert.equal(result.registers.tables, 1);
  assert.equal(result.registers.cells, 2);
  assert.equal(result.registers.valid, true);
  const image = JSON.parse(fs.readFileSync(imagePath, 'utf8'));
  assert.equal(image.tables.length, 1);
  // `42` was written straight into the register, `AB` came out of string.char.
  assert.equal(image.tables[0].cells['7'], 42);
  assert.equal(image.tables[0].cells['9'], 'AB');
  assert.match(fs.readFileSync(out, 'utf8'), /-- registers: 1 table\(s\), 2 cells at the first host call/);

  // A run that was not asked for an image carries none, and says nothing about one.
  const quiet = path.join(dir, 'quiet.flc.path.lua');
  const plain = await runPolsec(fixture, quiet, { timeoutMs: 15000, budgetSteps: 20000 });
  assert.equal(plain.registers, null);
  assert.doesNotMatch(fs.readFileSync(quiet, 'utf8'), /-- registers:/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the state branches are classified as the VM instructions they implement', () => {
  const branch = (text) => classifyBlock(text).signature;
  assert.deepEqual(branch('W[1][1][1] = W[2][1][1];'), ['move']);
  assert.deepEqual(branch('W[1][1][1] = (J - 342736467);'), ['arith']);
  assert.deepEqual(branch('W[1][1][1] = {7, 8, 9};'), ['newtable']);
  assert.deepEqual(branch("W[1][1][1] = 'ready';"), ['loadk']);
  assert.deepEqual(branch('W[1][2][1] = W[3][9][1](p, g);'), ['call']);
  assert.deepEqual(branch('W[4][9][1] = W[5][7][1];'), ['move']);
  // The generator call is the program counter, not a program call.
  assert.deepEqual(branch('v = m(v, 0x1e);'), ['advance']);
  // A `do` block that permutes cells through a temporary is the VM shuffling.
  assert.deepEqual(branch('do local P; V = p; p = u; P = z; z = O; O = P end;'), ['swap']);
  // A boolean written to a plain local is the condition cell; a branch on a cell
  // is the program's own test.
  assert.deepEqual(branch('E = true; W[1][1][1] = E;'), ['flag', 'move']);
  assert.deepEqual(branch('if W[9][9][1] then W[1][1][1] = 1 end;'), ['loadk', 'test']);
  // Host and standard-library globals are visible as such.
  assert.deepEqual(branch('W[107] = getfenv();'), ['host']);
  assert.deepEqual(branch('W[89] = string.char;'), ['gettable']);
  assert.deepEqual(branch('notice = table.concat({\"a\"}, \"\");'), ['host']);

  const table = vmOps(fs.readFileSync(DISPATCH, 'utf8'));
  assert.ok(table.states >= 1, 'at least one state branch');
  assert.ok(table.sites.length >= 1, 'at least one site');
  assert.ok(table.ops > 0, 'the file performs operations');
  for (const op of Object.keys(table.vocabulary)) {
    assert.ok(op in MEANING, `every counted operation is a known one: ${op}`);
  }
  for (const site of table.sites) {
    for (const state of site.states) {
      assert.ok(Array.isArray(state.signature), 'every branch has a signature');
      assert.deepEqual([...state.signature].sort(), state.signature, 'a signature is sorted');
    }
  }
  const rendered = renderVmOps(table);
  assert.match(rendered, /instruction shapes/);
  assert.match(rendered, /operations, of which \d+ \(\d+%\) are VM bookkeeping/);
});

test('formatting never loses a token', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  // The formatter may change whitespace, add a `;`, and merge an else-free chain
  // of tests into one `and` condition. Every name a reader depends on must still
  // be there, in the same order; the control words around them may change.
  const CONTROL = new Set(['if', 'then', 'else', 'elseif', 'and', 'or', 'not', 'do', 'end', 'while', 'repeat', 'until', 'true', 'false', 'break']);
  const tokens = (text) => {
    const found = [];
    (function walk(node) {
      if (node.type === 'comment') return;
      if (node.childCount === 0) {
        const value = node.text;
        if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(value) && !CONTROL.has(value)) found.push(value);
        return;
      }
      for (const child of node.children) walk(child);
    })(parser.parse(text).rootNode);
    return found;
  };
  const samples = [
    'if a then do local P = 1 end E = true v, w = m(w, 3), v elseif b then x = 1 elseif c then y = 2 else z = 3 end',
    'local f = function(a) for i = 1, 3 do if i then break end end return a end',
    'H[1] = (function(a) return function(...) return (function(...) return 1 end)(a, ...) end end)(u, S)',
    'while true do local J = m(U, g) if J then t = J end end',
    'repeat local x = 1 until x',
  ];
  for (const source of samples) {
    assert.deepEqual(tokens(formatLua(source).map(line => respace(line)).join('\n')), tokens(source), source.slice(0, 40));
  }
  // And on the real shapes the fixtures carry, block by block.
  for (const fixture of [DISPATCH, RANGE, RANGE_RETURN]) {
    const text = fs.readFileSync(fixture, 'utf8');
    assert.deepEqual(tokens(formatLua(text).map(line => respace(line)).join('\n')), tokens(text), fixture);
  }
});

// A decoder is not always a bare value. `H[1] = (function(...) ... end)(u, S, X, b)`
// is a function that is called where it stands, and it was the longest line in
// the table at 415,965 characters: the rule only recognised a function that was
// the statement's whole value. Any function a statement contains is laid out.
test('a function that is called where it stands is laid out', () => {
  const source = 'H[1] = (function(a) return function(...) return (function(...) local L = 1 return L end)(a, ...) end end)(u, S);';
  const lines = formatLua(source).map(line => respace(line));
  assert.equal(lines[0], 'H[1] = (function(a)', 'the statement keeps its name and its call site');
  assert.ok(lines.some(line => /^ {2}return function\(\.\.\.\)$/.test(line)), 'the inner function opens on its own line');
  assert.ok(lines.some(line => /^ {4}return \(function\(\.\.\.\)$/.test(line)), 'and so does the nested one');
  assert.equal(lines.at(-1), 'end)(u, S);', 'the tail closes the function and finishes the call');
  assert.ok(lines.length >= 8, `${lines.length} lines`);
  // Laying out an already laid-out statement changes nothing.
  assert.deepEqual(formatLua(lines.join('\n')).map(line => respace(line)), lines);
});

// `local iG = function(...) ... end` arrives from the parser as a declaration
// wrapping the assignment. The layout rule only looked at the declaration's own
// children, found no function value, and printed the whole decoder as one line:
// 21,766 characters in the Polsec sample, the longest line in the table.
test('a local decoder is laid out instead of printed as one line', () => {
  const source = 'local iG = function(a, b) local L = a if b then L = b end return L end';
  const lines = formatLua(source).map(line => respace(line));
  assert.ok(lines.length > 1, `${lines.length} lines`);
  assert.equal(lines[0], 'local iG = function(a, b)', 'the header stays whole');
  assert.deepEqual(lines.slice(1, 3), ['  local L = a;', '  if b then']);
  assert.equal(lines.at(-1), 'end;', 'the decoder closes, like every other statement');
  // The same statement without `local` was already laid out; both paths agree.
  assert.deepEqual(formatLua(source.slice('local '.length)).map(line => respace(line)),
    formatLua(source.replace('local ', '')).map(line => respace(line)));
});

// A leaf is a block lifted out of a loop body, so it may end in `return`, which
// Lua allows only as the last statement of a block. Two leaves in a row meant
// the second leaf's statements followed a `return`, and the 15,000-line table
// shipped as source that does not parse.
test('a range leaf that returns still leaves a file that parses', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const errors = (text) => {
    const found = [];
    (function walk(node) {
      if (node.type === 'ERROR' || node.isMissing) {
        found.push(`line ${node.startPosition.row + 1}: ${JSON.stringify(node.text.slice(0, 40))}`);
      }
      for (const child of node.children) walk(child);
    })(parser.parse(text).rootNode);
    return found;
  };

  const table = rangeTrees(fs.readFileSync(RANGE_RETURN, 'utf8'));
  assert.equal(table.leaves, 2, 'both halves of the fork are leaves');
  assert.match(table.sites[0].leaves[0].lines.join('\n'), /^return W;$/m);
  const text = renderRangeTrees(table);
  assert.deepEqual(errors(text), [], 'the table is Lua');
  // Each leaf is its own block: the return is not followed by loose statements.
  assert.match(text, /-- when low < 4700 \(low <= 4699\)\ndo\n {2}W\[7\] = 'small';\n {2}return W;\nend\n/);
  assert.match(text, /2 leaves in 1 loop/, 'the count reads as English');
});

// The same invariant for every fixture, so a new shape that produces a block
// Lua cannot read fails here instead of in the file a user downloads.
test('every static table renders as Lua that parses', () => {
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  const parser = new Parser();
  parser.setLanguage(Luau);
  const dir = path.join(__dirname, 'fixtures', 'polsec');
  for (const name of fs.readdirSync(dir).filter(file => file.endsWith('.lua'))) {
    const source = fs.readFileSync(path.join(dir, name), 'utf8');
    const text = renderStaticTables(stateTable(source), rangeTrees(source));
    const found = [];
    (function walk(node) {
      if (node.type === 'ERROR' || node.isMissing) found.push(node.startPosition.row + 1);
      for (const child of node.children) walk(child);
    })(parser.parse(text).rootNode);
    assert.deepEqual(found, [], `${name}: the table does not parse at line ${found[0]}`);
  }
});
