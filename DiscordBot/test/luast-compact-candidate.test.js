'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { compactLuastCandidate, MAX_INPUT } = require('../src/luast-compact-candidate');
const { runTool } = require('../src/tools');

// Authored fixture only: user-provided programs are never executed.
function syntheticSource() {
  let source = `-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)
local result = 1
local Arena1 = 0
while true do
  if Arena1 == 0 then
    result += 1
    Arena1 = if guard() then 1 else 2
  elseif Arena1 == 1 then
    result += 10
    Arena1 = 3
  elseif Arena1 == 2 then
    result += 20
    Arena1 = 3
  elseif Arena1 == 3 then
    emit(result)
    break
`;
  for (let i = 4; i < 24; i++) source += `  elseif Arena1 == ${i} then\n    emit(${i})\n    Arena1 = 3\n`;
  return source + `  else\n    break\n  end\nend\nreturn result\n`;
}

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luast-compact-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('factored Luast candidate is smaller, separate, labelled and preserves synthetic branches', async t => {
  const dir = temp(t), input = path.join(dir, 'source.luau'), output = path.join(dir, 'candidate.luau');
  const source = syntheticSource();
  fs.writeFileSync(input, source);
  const result = await compactLuastCandidate(input, output, { tmpDir: dir, timeoutMs: 30000 });
  assert.equal(result?.method, 'factored');
  assert.equal(fs.readFileSync(input, 'utf8'), source);
  const candidate = fs.readFileSync(output, 'utf8');
  assert.ok(result.size < Buffer.byteLength(source));
  assert.match(candidate, /behavior is unverified/);
  assert.match(candidate, /Hash folding may assume standard/);
  assert.doesNotMatch(candidate, /while true do/);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['candidate.luau', 'source.luau']);

  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const code = `local events = {}\nlocal choice = false\nlocal function guard() table.insert(events, "guard"); return choice end\nlocal function emit(x) table.insert(events, tostring(x)) end\nlocal function before()\n${source}\nend\nlocal function after()\n${candidate}\nend\nfor _, c in {false, true} do choice = c; events = {}; local a = before(); local first = table.concat(events, ","); events = {}; local b = after(); assert(a == b and first == table.concat(events, ",")) end`;
    await state.loadstring(code, '=trusted-synthetic', true)();
  } finally { state.destroy(); }
});

test('cyclic dispatcher specialization remains a separate unverified candidate', async t => {
  const dir = temp(t), input = path.join(dir, 'source.luau'), output = path.join(dir, 'candidate.luau');
  let source = `local count = 0
local signal = 0
while true do
 signal += 10
 if signal == 10 then
  signal = if count < 3 then 1 else 2
 elseif signal == 11 then
  count += 1
  signal = 0
 elseif signal == 12 then
  break
`;
  for (let i = 20; i < 45; i++) source += ` elseif signal == ${i} then\n  count += ${i}\n  signal = 0\n`;
  source += ' else\n  break\n end\nend\nreturn count\n';
  fs.writeFileSync(input, source);
  const result = await compactLuastCandidate(input, output, { tmpDir: dir, timeoutMs: 30000 });
  assert.equal(result?.method, 'factored');
  const candidate = fs.readFileSync(output, 'utf8');
  assert.match(candidate, /behavior is unverified/);
  assert.match(candidate, /while true do/); // real runtime loop is not claimed removed
  assert.doesNotMatch(candidate, /signal == 44/);
  assert.equal(fs.readFileSync(input, 'utf8'), source);
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const code = `local function before()\n${source}\nend\nlocal function after()\n${candidate}\nend\nassert(before() == 3 and before() == after())`;
    await state.loadstring(code, '=trusted-pruned-dispatch', true)();
  } finally { state.destroy(); }
});

test('candidate rejects no-lift, unsupported syntax and oversized input without modifying the original', async t => {
  const dir = temp(t), input = path.join(dir, 'source.luau'), output = path.join(dir, 'candidate.luau');
  for (const source of ['print("hello")\n', 'type Unknown = number\nwhile true do break end\n', 'x'.repeat(MAX_INPUT + 1)]) {
    fs.writeFileSync(input, source);
    assert.equal(await compactLuastCandidate(input, output, { tmpDir: dir, timeoutMs: 5000 }), null);
    assert.equal(fs.readFileSync(input, 'utf8'), source);
    assert.equal(fs.existsSync(output), false);
  }
});

test('unavailable compact pass falls back to the existing separately labelled candidate', async t => {
  const dir = temp(t), input = path.join(dir, 'input.lua'), output = path.join(dir, 'out.luau');
  const adapter = path.join(dir, 'adapter.py');
  fs.writeFileSync(input, '-- test input\n');
  fs.writeFileSync(adapter, '# test adapter\n');
  const source = syntheticSource();
  const previous = process.env.LUAST_PYTHON;
  process.env.LUAST_PYTHON = path.join(dir, 'no-such-python');
  t.after(() => { if (previous === undefined) delete process.env.LUAST_PYTHON; else process.env.LUAST_PYTHON = previous; });
  const result = await runTool('luast', input, output, {
    tmpDir: dir, timeoutMs: 30000, paths: { luastAdapter: adapter },
    runProcess: async () => { fs.writeFileSync(output, source); return { stdout: 'LUAST_V1:MODE=source\n', stderr: '', code: 0 }; },
  });
  assert.ok(result.luastReadableCandidate);
  assert.notEqual(result.luastReadableCandidate.method, 'factored');
  assert.match(fs.readFileSync(result.luastReadableCandidate.outputPath, 'utf8'), /behavior is unverified/);
  assert.match(fs.readFileSync(output, 'utf8'), /while true do/);
});

test('factored candidate preserves trusted nested-table mutations and call order on both branches', async t => {
  const dir = temp(t), input = path.join(dir, 'input.luau'), output = path.join(dir, 'candidate.luau');
  const source = syntheticSource();
  fs.writeFileSync(input, source);
  assert.equal((await compactLuastCandidate(input, output, { tmpDir: dir, timeoutMs: 30000 }))?.method, 'factored');
  const candidate = fs.readFileSync(output, 'utf8');
  const { LuauState } = await import('luau-web');
  const state = await LuauState.createAsync();
  try {
    const code = `local context
local function guard()
  table.insert(context.nested.events, "guard")
  context.nested.total += 2
  return context.choice
end
local function emit(value)
  table.insert(context.nested.events, "emit:" .. tostring(value))
  context.nested.total += value
end
local function before()
${source}
end
local function after()
${candidate}
end
for _, choice in {false, true} do
  context = {choice = choice, nested = {events = {}, total = 0}}
  local a = before()
  local beforeEvents = table.concat(context.nested.events, ",")
  local beforeTotal = context.nested.total
  context = {choice = choice, nested = {events = {}, total = 0}}
  local b = after()
  assert(a == b and beforeEvents == table.concat(context.nested.events, ",") and beforeTotal == context.nested.total)
end`;
    await state.loadstring(code, '=trusted-nested-fixture', true)();
  } finally { state.destroy(); }
});
