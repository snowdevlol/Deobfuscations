'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {instrumentLoops} = require('../../Env/loop-guard');
const {dumpLuau} = require('../../Env/luau-dumper');
const {logSource, renderMarkdown, versionOf} = require('../../Luraph/v146/logger');

const LOADER = [
  '-- This file was protected using Luraph Obfuscator v14.6 [https://lura.ph/]',
  'local stage2 = [==[print("stage2 ran")]==]',
  'local chunk = loadstring(stage2)',
  'local ok, err = pcall(chunk)',
  'game:HttpGet("/loader/stage2/?k=")',
  'for i = 1, 3 do end',
  'print("done", ok, err)',
].join('\n');

test('the banner is the only source of the version', () => {
  assert.equal(versionOf(LOADER), '14.6');
  assert.equal(versionOf('print("no banner here")'), null);
});

test('the injected guard is a local read once, never a global call', () => {
  const result = instrumentLoops('while true do break end');
  assert.equal(result.instrumented, true);
  const prologue = /^local (_g[0-9a-f]+) = __step_budget or function\(\) end; __step_budget = nil;/.exec(result.source);
  assert.ok(prologue, 'the prologue must come first');
  assert.equal(result.guard, prologue[1]);
  assert.ok(!/__step_budget\s*\(/.test(result.source));
  assert.ok(result.source.includes(result.guard + '(1); '));
});

test('the guard name never collides with an identifier the target already uses', () => {
  const first = instrumentLoops('while true do break end');
  const taken = first.guard;
  const second = instrumentLoops('local ' + taken + ' = 1\nwhile true do break end');
  assert.notEqual(second.guard, taken);
  assert.ok(second.source.includes('local ' + taken + ' = 1'));
});

test('instrumenting an already instrumented file changes nothing', () => {
  const once = instrumentLoops('local n = 0 while n < 2 do n += 1 end');
  const twice = instrumentLoops(once.source);
  assert.equal(twice.source, once.source);
  assert.equal(twice.reason, 'already-instrumented');
  assert.equal(twice.guard, once.guard);
  assert.equal(twice.loops, 1);
});

test('an instrumented file runs where no guard exists at all', async () => {
  const {LuauState} = await import('luau-web');
  const state = await LuauState.createAsync();
  const result = instrumentLoops('local n = 0 while n < 3 do n += 1 end return n');
  const entry = state.loadstring(result.source, '=x', true);
  assert.deepEqual(await entry(), [3]);
  if (typeof state.destroy === 'function') state.destroy();
});

test('a loop body that starts with a parenthesis still runs', async () => {
  const source = ['local t = {f = function(a, b) return a + b end}',
    'for _, _ in pairs({x = 1}) do (t.f)(2, 3) end', 'print("paren-ok")'].join('\n');
  const result = await dumpLuau(instrumentLoops(source).source, {loopGuard: false, timeoutMs: 30000});
  assert.equal(result.stats.diagnostics.status, 'completed');
  assert.match(result.source, /print\("paren-ok"\)/);
});

test('a target that replaces its own environment still runs', async () => {
  const source = ['local f = function()', '  local n = 0', '  while n < 3 do n += 1 end', '  return n', 'end',
    'setfenv(f, {})', 'print("setfenv-ok", f())'].join('\n');
  const result = await dumpLuau(instrumentLoops(source).source, {loopGuard: false, timeoutMs: 30000});
  assert.equal(result.stats.diagnostics.status, 'completed');
  assert.equal(result.stats.diagnostics.error, '');
  assert.match(result.source, /print\("setfenv-ok", 3\)/);
});

test('a runaway loop in a replaced environment is stopped by the budget', async () => {
  const source = ['local f = function() local n = 0 while true do n += 1 end end', 'setfenv(f, {})', 'f()'].join('\n');
  const result = await dumpLuau(instrumentLoops(source).source, {loopGuard: false, timeoutMs: 30000});
  assert.equal(result.stats.diagnostics.status, 'loop_budget');
  assert.equal(result.stats.diagnostics.loopCut, true);
});

test('the simulated environment exposes no guard name to the target', async () => {
  const source = ['local hits = 0', 'for key in pairs(getfenv()) do if tostring(key):find("step") then hits += 1 end end',
    'print("leaks", hits)', 'local n = 0 while n < 2 do n += 1 end'].join('\n');
  const result = await dumpLuau(instrumentLoops(source).source, {loopGuard: false, timeoutMs: 30000});
  assert.match(result.source, /print\("leaks", 0\)/);
});

test('the logger records a captured chunk, a request and the version', async () => {
  const result = await logSource(LOADER, {label: 'loader.lua', timeoutMs: 30000});
  assert.equal(result.version, '14.6');
  assert.equal(result.status, 'completed');
  assert.equal(result.captures, 1);
  assert.equal(result.requests.length, 1);
  assert.match(result.requests[0].call, /HttpGet$/);
  assert.match(result.requests[0].arguments, /\/loader\/stage2\/\?k=/);
  assert.equal(result.guard.instrumented, true);
  assert.match(result.trace, /stage2 ran/);
});

test('a source that cannot be compiled is reported, not silently dropped', async () => {
  const result = await logSource('return(1', {label: 'broken.lua', timeoutMs: 30000});
  assert.equal(result.status, 'syntax_invalid');
  assert.equal(result.errorCode, 'SYNTAX_INVALID');
  assert.ok(result.errorMessage.length > 0);
  assert.equal(result.captures, 0);
});

test('each guarded loop carries an id, and the id maps back to an offset', () => {
  const result = instrumentLoops('local n = 0\nwhile n < 2 do n += 1 end\nfor i = 1, 2 do print(i) end');
  assert.equal(result.sites.length, 2);
  assert.deepEqual(result.sites.map((site) => site.id), [1, 2]);
  assert.ok(result.source.includes(result.guard + '(1); '));
  assert.ok(result.source.includes(result.guard + '(2); '));
  for (const site of result.sites) assert.ok(site.at > 0);
});

test('a cut run names the loop that spent the budget, with its place and code', async () => {
  const source = ['local total = 0', 'while true do', '  total += 1', 'end'].join('\n');
  const result = await logSource(source, {label: 'spin.lua', timeoutMs: 30000, loopBudget: 200000});
  assert.equal(result.status, 'bounded');
  assert.ok(result.hotSites.length >= 1);
  const [hot] = result.hotSites;
  assert.ok(hot.line >= 2 && hot.line <= 3, 'line ' + hot.line);
  assert.ok(hot.calls > 100000);
  assert.match(hot.around, /while true do/);
  assert.ok(!hot.around.includes(result.guard), 'the excerpt must not show the injected call');
  assert.match(result.trace, /guarded loop iterations by site/);
  assert.match(result.trace, /at line [23]:/);
});

test('the loop budget scales with the file instead of a fixed ceiling', async () => {
  const padding = '-- ' + 'x'.repeat(200000) + '\n';
  const result = await logSource(padding + 'local n = 0 while n < 2 do n += 1 end', {label: 'big.lua', timeoutMs: 30000});
  assert.equal(result.status, 'completed');
  assert.ok(result.guard.budget > 6000000, 'budget ' + result.guard.budget);
});

test('a run cut with nothing observed says so instead of returning silence', async () => {
  const result = await logSource('while true do end', {label: 'spin.lua', timeoutMs: 30000, loopBudget: 200000});
  assert.equal(result.status, 'bounded');
  assert.match(result.trace, /made no observable call/);
});

test('time is a second ceiling and keeps the trace', async () => {
  const result = await logSource('while true do end', {label: 'spin.lua', timeoutMs: 4000, loopBudget: 50000000});
  assert.equal(result.status, 'bounded');
  assert.equal(result.cutoffReason, 'time-budget');
});

test('the report states what the run was and keeps the sample links', () => {
  const markdown = renderMarkdown([{label: 'a.lua', link: 'https://example.invalid/a.lua', bytes: 10, version: '14.6',
    status: 'completed', elapsedMs: 5, errorMessage: '', captures: 1, capturedCharacters: 12, requests: [],
    urls: [], steps: {used: 12, budget: 2000000}, guard: {instrumented: true, loops: 3, skipped: 0, reason: null, budget: 2000000},
    hotSites: [{id: 1, calls: 500, line: 3, column: 7, around: 'while true do end'}],
    observationComplete: true, cutoffReason: ''}], {timeoutMs: 45000, loopBudget: 2000000});
  assert.match(markdown, /https:\/\/example\.invalid\/a\.lua/);
  assert.match(markdown, /ليس فك تشفير، وليس السورس الأصلي/);
  assert.match(markdown, /`bounded`/);
  assert.match(markdown, /أكثر حلقات استهلاكًا/);
});
