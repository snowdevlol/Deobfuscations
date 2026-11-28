'use strict';

// Anti-tamper extraction is part of the `.dump` path, not a separate manual
// step: runDump must report the guard on its own, and the guard must be run in
// the simulated environment so its behaviour is observed rather than described.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { extractAntiTamper, renderAntiTamper, findAntiTamperBlock } = require('../src/dumper-antitamper');
const { parseLuau, isLuauOnly, detectLuauConstructs } = require('../src/luau-syntax');

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'antitamper-'));
}

// A minimal guard with the same shape as the wYnFuscate v11 key guard: a
// whitelist proxy over the global environment whose metatable hides itself and
// whose fallback chain ends in _G.
const GUARD = `
local U1=function(U)
  local y,g=getfenv,setfenv
  local e={string=string,math=math,table=table,pcall=pcall,tostring=tostring,tonumber=tonumber}
  local h=y(1)
  local m=setmetatable({},{__index=function(t,k)
    if e[k]~=nil then return e[k] end
    if h[k]~=nil then return h[k] end
    return _G[k]
  end,__metatable=false})
  local ok=pcall(function() return m.string==string end)
  if not ok then return false end
  return m, string.char(bit32.bxor(102,1),bit32.bxor(100,1),bit32.bxor(117,1),bit32.bxor(103,1),bit32.bxor(100,1),bit32.bxor(111,1),bit32.bxor(119,1)),
    string.char(bit32.bxor(114,1),bit32.bxor(100,1),bit32.bxor(117,1),bit32.bxor(103,1),bit32.bxor(100,1),bit32.bxor(111,1),bit32.bxor(119,1))
end
`;

test('the guard statement is found by name and kept whole', () => {
  const block = findAntiTamperBlock(GUARD);
  assert.ok(block, 'guard should be located');
  assert.strictEqual(block.name, 'U1');
  // The whole statement, not just the function body: calling an anonymous
  // function by name is what previously failed with "attempt to call a nil value".
  assert.match(block.statement, /^local U1=function/);
  assert.ok(Buffer.byteLength(block.statement) > 100);
});

test('whitelisted globals and XOR-hidden names are recovered', () => {
  const info = extractAntiTamper(GUARD);
  assert.ok(info, 'extraction should succeed');
  assert.deepStrictEqual(info.whitelist.slice(0, 3), ['string', 'math', 'table']);
  assert.deepStrictEqual(info.xorNames, ['getfenv', 'setfenv']);
  assert.ok(info.steps.length >= 3);
});

test('the probe registers the guard before calling it', () => {
  const info = extractAntiTamper(GUARD);
  assert.ok(info.probe, 'probe source should be produced');
  // Order matters: the guard must be defined before the probe calls it,
  // otherwise the call resolves to nil and nothing is observed.
  assert.ok(info.probe.indexOf('U1=function') < info.probe.indexOf('pcall(U1'));
});

test('rendered report states the guard was observed, not assumed', () => {
  const info = extractAntiTamper(GUARD);
  info.observed = ['ANTITAMPER_STEP 1', 'ANTITAMPER_RESULT observed'];
  info.completed = true;
  const rendered = renderAntiTamper([info]);
  assert.match(rendered, /local antitamper = \{\}/);
  assert.match(rendered, /antitamper\.name = "U1"/);
  assert.match(rendered, /antitamper\.hiddenNames = \{ "getfenv", "setfenv" \}/);
  assert.match(rendered, /return antitamper/);
  // Every `antitamper.*` line must be an assignment, not prose masquerading as
  // Lua: the previous version of this feature emitted comments only.
  const statements = rendered.split('\n').filter(l => l.trim().startsWith('antitamper'));
  assert.ok(statements.length > 0);
  for (const line of statements) assert.match(line, /=/, `not an assignment: ${line}`);
});

test('a clean file yields no anti-tamper report', () => {
  assert.strictEqual(extractAntiTamper('local x = 1\nreturn x\n'), null);
});

test('dump reports anti-tamper on its own and writes it into the output', async () => {
  const { runDump } = require('../src/tools');
  const dir = scratch();
  const input = path.join(dir, 'guarded.lua');
  const output = path.join(dir, 'guarded.out.lua');
  fs.writeFileSync(input, GUARD);

  const result = await runDump(input, output, { runtime: 'luau' });

  assert.ok(result.antiTamper, 'anti-tamper must be reported without being asked for');
  assert.strictEqual(result.antiTamper.found, true);
  assert.strictEqual(result.antiTamper.name, 'U1');
  assert.ok(result.antiTamper.steps >= 3);

  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /-- Anti-tamper layer, extracted statically/);
  assert.match(text, /local antitamper = \{\}/);
});

test('anti-tamper can be switched off explicitly', async () => {
  const { runDump } = require('../src/tools');
  const dir = scratch();
  const input = path.join(dir, 'guarded.lua');
  const output = path.join(dir, 'guarded.out.lua');
  // The guard alone leaves no runtime trace, so a statement is added to keep the
  // dump valid while anti-tamper is switched off.
  fs.writeFileSync(input, `${GUARD}\nprint("ok")\n`);

  const result = await runDump(input, output, { runtime: 'luau', antiTamper: false });
  assert.strictEqual(result.antiTamper, undefined);
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /local antitamper/);
});

test('a file that is not Lua at all is not reported as anti-tamper', () => {
  assert.strictEqual(extractAntiTamper('<<<not lua at all>>>'), null);
});

test('Luau constructs are recognised as Luau, not reported unparsable', () => {
  const samples = [
    'for i = 1, 3 do continue end',
    'local n = 0; n += 1',
    'type T = { a: number }',
    'local s = `v={1}`',
    'local x = if a then 1 else 2',
  ];
  for (const sample of samples) {
    const parsed = parseLuau(sample);
    assert.ok(parsed.ok, `should parse: ${sample}`);
    assert.strictEqual(detectLuauConstructs(parsed.tree).length, 1, `should name the construct: ${sample}`);
    assert.ok(isLuauOnly(sample, '5.1 rejects this'), `should be flagged Luau-only: ${sample}`);
  }
});

test('plain Lua is not misreported as Luau', () => {
  const parsed = parseLuau('local x = 1 + 2\nreturn x\n');
  assert.strictEqual(isLuauOnly('local x = 1 + 2\nreturn x\n', null), false);
});
