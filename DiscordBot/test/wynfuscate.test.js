'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  runWynFuscate,
  findSemanticDamage,
  foldNumber,
  decodeLuaString,
  byteProfile,
  describeIndexMap,
} = require('../src/wynfuscate');
const luaparse = require('luaparse');

function scratch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wyn-test-'));
  return dir;
}

function parse(source) {
  return luaparse.parse(source, { luaVersion: '5.1', locations: true });
}

// A minimal guard in the shape wYnFuscate v4 emits. Written by hand so the tests
// do not depend on a sample file being present in the checkout.
const GUARD = `-- wynfuscate v4 anti tamper
local CFG = {
  a = 1664525,
  b = 1013904223,
  m = 4294967296,
  n = 2147483647,
  k = (317 - 3) * 100 + 16,
  f = 55716,
  g = 30663,
  h = 963964684,
  i = 994037733 + 50085,
  j = 43 - 17,
  n2 = (64 - 7) * 1000 + 151,
  o2 = 106548678,
  s = "\\000688855495",
  ix = { u = 0, v = 1, w = 2 },
}

local bytes = {
"\\001\\002\\003\\004\\005\\006\\007\\008\\009\\010\\011\\012\\013\\014\\015\\016",
"\\017\\018\\019\\020\\021\\022\\023\\024\\025\\026\\027\\028\\029\\030\\031\\032",
}

local function tick(state)
  state = state + 1
  return state
end

return function() end
`;

test('decodeLuaString reverses decimal, simple and long-bracket escapes', () => {
  assert.deepStrictEqual(decodeLuaString({ raw: '"a\\65\\066"' }).bytes, [97, 65, 66]);
  assert.strictEqual(decodeLuaString({ raw: '"a\\65\\066"' }).text, 'aAB');
  assert.deepStrictEqual(decodeLuaString({ raw: '"\\000x"' }).bytes, [0, 120]);
  assert.strictEqual(decodeLuaString({ raw: '"\\n\\t"' }).text, '\n\t');
  assert.strictEqual(decodeLuaString({ raw: '[[plain]]' }).text, 'plain');
  assert.strictEqual(decodeLuaString({ raw: 'not a string' }), null);
});

test('decodeLuaString handles luaparse returning a null value for escape-heavy strings', () => {
  const ast = parse('local x = "\\001\\002"');
  const literal = ast.body[0].init[0];
  // If luaparse ever starts filling `value` itself, the raw path must still win.
  assert.strictEqual(literal.value, null);
  assert.deepStrictEqual(decodeLuaString(literal).bytes, [1, 2]);
});

test('foldNumber folds literals, parentheses and nested arithmetic', () => {
  const ast = parse('local x = (317 - 3) * 100 + 16');
  assert.strictEqual(foldNumber(ast.body[0].init[0]), 31416);
  assert.strictEqual(foldNumber(parse('local x = 43 - 17').body[0].init[0]), 26);
  assert.strictEqual(
    foldNumber(parse('local x = ((2086603307 - 2309737967) % 4294967296 + 270544960) % 4294967296 - 270544960').body[0].init[0]),
    -223134660,
  );
});

test('foldNumber refuses to invent a value it cannot prove', () => {
  assert.strictEqual(foldNumber(parse('local x = y + 1').body[0].init[0]), undefined);
  assert.strictEqual(foldNumber(parse('local x = 1 / 0').body[0].init[0]), undefined);
  assert.strictEqual(foldNumber(parse('local x = "abc"').body[0].init[0]), undefined);
});

test('findSemanticDamage reports duplicate locals, self-shadow, degenerate maths and collapsed calls', () => {
  const ast = parse([
    'local a, a = pcall(f)',
    'local b = b',
    'local c = (c - c) / 2',
    'g(h, h)',
  ].join('\n'));
  const { byKind } = findSemanticDamage(ast);
  const kinds = byKind.map(k => k.kind).sort();
  assert.deepStrictEqual(kinds, ['collapsed-arguments', 'degenerate-arithmetic', 'duplicate-local', 'self-shadow']);
  const dup = byKind.find(k => k.kind === 'duplicate-local');
  assert.strictEqual(dup.count, 1);
  assert.match(dup.samples[0].detail, /1 result\(s\) are discarded/);
});

test('findSemanticDamage stays quiet on clean code', () => {
  const { findings } = findSemanticDamage(parse('local a, b = f()\nlocal x = a - b\ng(x, y)'));
  assert.deepStrictEqual(findings, []);
});

test('describeIndexMap exposes reused offsets instead of hiding them', () => {
  const ast = parse('local t = { a = 0, b = 1, c = 0 }');
  const map = describeIndexMap({ key: 't', node: ast.body[0].init[0] });
  assert.strictEqual(map.entries.length, 3);
  assert.deepStrictEqual(map.collisions, [{ value: 0, count: 2 }]);
  assert.strictEqual(map.ascending, false);
});

test('byteProfile calls high-entropy noise what it is', () => {
  const random = [];
  for (let i = 0; i < 512; i += 1) random.push((i * 137 + 41) % 256);
  const profile = byteProfile(random);
  assert.strictEqual(profile.length, 512);
  assert.ok(profile.entropy > 7);
  assert.match(profile.verdict, /high-entropy/);
});

test('byteProfile recognises plain text', () => {
  const text = Buffer.from('the quick brown fox jumps over the lazy dog '.repeat(8), 'latin1');
  const profile = byteProfile([...text]);
  assert.ok(profile.printableShare > 0.95);
  assert.match(profile.verdict, /plain text/);
});

test('runWynFuscate emits a report and keeps the body verbatim', async () => {
  const dir = scratch();
  const input = path.join(dir, 'in.lua');
  const output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, GUARD);

  const result = await runWynFuscate(input, output);

  assert.strictEqual(result.status, 'ok');
  assert.strictEqual(result.guardOnly, true);
  assert.ok(fs.existsSync(output));

  const text = fs.readFileSync(output, 'utf8');
  // the folded constant table is in the report
  assert.match(text, /31416/);
  // the 2^32 modulus is called out by meaning, not just printed
  assert.match(text, /2\^32 wrap modulus/);
  // the body is present unchanged
  assert.ok(text.includes(GUARD));
  // and the report says plainly that there is no payload
  assert.match(text, /no protected payload/i);
});

test('runWynFuscate refuses to overwrite and refuses in-place output', async () => {
  const dir = scratch();
  const input = path.join(dir, 'in.lua');
  const output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, GUARD);
  fs.writeFileSync(output, 'existing');

  await assert.rejects(() => runWynFuscate(input, output), /WYN_OUTPUT_EXISTS/);
  await assert.rejects(() => runWynFuscate(input, input), /WYN_OUTPUT_(?:SAME_AS_INPUT|EXISTS)/);
});

test('runWynFuscate rejects an empty or unparsable input', async () => {
  const dir = scratch();
  const empty = path.join(dir, 'empty.lua');
  const broken = path.join(dir, 'broken.lua');
  fs.writeFileSync(empty, '');
  fs.writeFileSync(broken, 'local x = ');

  await assert.rejects(() => runWynFuscate(empty, path.join(dir, 'o1.lua')), /WYN_INPUT_EMPTY/);
  await assert.rejects(() => runWynFuscate(broken, path.join(dir, 'o2.lua')), /WYN_PARSE_FAILED/);
});

test('runWynFuscate never executes the sample', async () => {
  const dir = scratch();
  const input = path.join(dir, 'boom.lua');
  const marker = path.join(dir, 'executed');
  fs.writeFileSync(input, `
    local f = io and io.open and io.open("${marker.replace(/\\/g, '/')}", "w")
    if f then f:write("x") f:close() end
    return function() end
  `);
  await runWynFuscate(input, path.join(dir, 'out.lua'));
  assert.strictEqual(fs.existsSync(marker), false, 'the engine must not run the input');
});

test('the .wyn command is registered, dispatched and reachable from the menu', () => {
  const root = path.join(__dirname, '..');
  const commands = fs.readFileSync(path.join(root, 'src/commands.js'), 'utf8');
  const tools = fs.readFileSync(path.join(root, 'src/tools.js'), 'utf8');
  const components = fs.readFileSync(path.join(root, 'src/components.js'), 'utf8');
  const i18n = fs.readFileSync(path.join(root, 'src/i18n.js'), 'utf8');

  assert.match(commands, /'\.wyn':\s*\{\s*key:\s*'wynfuscate'/);
  assert.match(commands, /\\\.wyn/); // the dispatch regex must accept it
  assert.match(tools, /toolKey === 'wynfuscate'/);
  assert.match(components, /\['wynfuscate',\s*'wYnFuscate v4'/);
  assert.match(components, /help_cmd_wyn/);
  assert.match(i18n, /help_cmd_wyn:/);
});

test('every dispatchable engine appears in the .deobf menu', () => {
  const root = path.join(__dirname, '..', 'src');
  const index = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
  const components = fs.readFileSync(path.join(root, 'components.js'), 'utf8');
  const mapped = [...index.matchAll(/\['([a-z0-9]+)', '(\.[a-z0-9]+)'\]/g)].map(match => match[1]);
  const buttons = new Set([...components.matchAll(/\['([a-z0-9]+)', '/g)].map(match => match[1]));
  const missing = mapped.filter(key => !buttons.has(key));
  assert.deepStrictEqual(missing, [], `engines missing from .deobf: ${missing.join(', ')}`);
  assert.ok(buttons.has('wynfuscate'), 'wYnFuscate must be selectable');
});
