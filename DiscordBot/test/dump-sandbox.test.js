'use strict';

// What a submitted script can reach inside the environment dumper is a security
// property, not a detail: the script is hostile by assumption. The blocklist
// that guarded `_G.debug` was one door of four — `getfenv()`, `getgenv()` and
// `getrenv()` each answered from the real global table, and `_G` itself was
// forwarded, so `_G.debug.setmetatable("", {…})` could break the recorder's own
// `("…"):match(…)` calls while it was still running.
//
// These tests run real scripts through the dumper and read what it reported,
// because that is the same path a submission takes. They are skipped when the
// optional wasmoon runtime or the dumper itself is unavailable.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..', '..');
const runner = path.join(root, 'Env', 'run.js');
const hasRunner = fs.existsSync(runner);

/** Run one script through the legacy (wasmoon) dumper and return what it printed. */
function dumpScript(t, source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-sandbox-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua');
  const output = path.join(dir, 'output.luau');
  fs.writeFileSync(input, source);
  const run = spawnSync(process.execPath, [runner, input, output, '--legacy'], {
    encoding: 'utf8', timeout: 120000, cwd: root,
  });
  const text = fs.existsSync(output) ? fs.readFileSync(output, 'utf8') : '';
  return { stdout: run.stdout || '', stderr: run.stderr || '', text, status: run.status };
}

function available(t) {
  if (!hasRunner) { t.skip('the dumper is not present'); return false; }
  const probe = spawnSync(process.execPath, [runner, '--help'], { encoding: 'utf8', timeout: 30000, cwd: root });
  const said = `${probe.stdout || ''}${probe.stderr || ''}`;
  if (/wasmoon|not installed|DUMPER_UNAVAILABLE/i.test(said) && probe.status !== 0) {
    t.skip('the dumper runtime is not installed');
    return false;
  }
  return true;
}

test('a script cannot reach the real globals through any of the four doors', (t) => {
  if (!available(t)) return;
  const result = dumpScript(t, [
    'local function show(label, fn)',
    '  local ok, value = pcall(fn)',
    '  print(label .. "=" .. tostring(ok and value))',
    'end',
    'show("G.debug.package", function() return _G.package end)',
    'show("G.debug.require", function() return _G.require end)',
    'show("G.debug.library", function() return _G.debug.setmetatable end)',
    'show("G.os.getenv", function() return _G.os.getenv end)',
    'show("G.os.execute", function() return _G.os.execute end)',
    'show("G.dofile", function() return _G.dofile end)',
    'show("getfenv.package", function() return getfenv(0).package end)',
    'show("getfenv.require", function() return getfenv(0).require end)',
    'show("getgenv.require", function() return getgenv().require end)',
    'show("getrenv.package", function() return getrenv().package end)',
    'show("getfenv.setHook", function() return getfenv(0)._realSetHook end)',
  ].join('\n'));
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.text, /^-- Runtime:/m, 'the analysis must complete');
  // Every answer is nil: the sandbox answers before the real table does.
  for (const line of result.text.split('\n')) {
    const printed = /^print\("([^"]*)"/.exec(line);
    if (!printed) continue;
    const [label, value] = printed[1].split('=');
    if (label.startsWith('G.') || label.startsWith('get')) {
      assert.equal(value, 'nil', `${label} was reachable: ${line}`);
    }
  }
});

test('a script cannot hook the VM, so it cannot clear the timeout', (t) => {
  if (!available(t)) return;
  const result = dumpScript(t, [
    'local fired = 0',
    'local ok = pcall(getrenv().debug.sethook, function() fired = fired + 1 end, "", 1)',
    'for i = 1, 2000 do local x = i end',
    'pcall(getrenv().debug.sethook)',
    'print("hook fired=" .. fired .. " installed=" .. tostring(ok))',
  ].join('\n'));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.text, /hook fired=0 /, 'the hook stub must not install anything');
});

test('a binary chunk is refused instead of compiled', (t) => {
  if (!available(t)) return;
  const result = dumpScript(t, [
    'local dumped = string.dump(load("return 42"))',
    'local fn, err = load(dumped, "chunk")',
    'print("bytecode=" .. tostring(fn) .. " err=" .. tostring(err))',
    'local text = load("return 7")',
    'print("source still works=" .. tostring(text and text()))',
  ].join('\n'));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.text, /bytecode=nil err=binary chunks are not executed here/);
  assert.match(result.text, /source still works=7/, 'source chunks must still compile');
});

test('the recording of an ordinary script is unchanged by the sandbox', (t) => {
  if (!available(t)) return;
  const result = dumpScript(t, [
    'local part = Instance.new("Part")',
    'part.Name = "sandbox-check"',
    'print("hello", #"abc")',
    'local t = {}',
    'for i = 1, 3 do t[i] = i * 2 end',
    'print(table.concat(t, ","))',
  ].join('\n'));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.text, /Instance\.new\("Part"\)/);
  assert.match(result.text, /print\("hello", 3\)/);
  // The recorder resolves the value it observed, so the loop's result is the
  // argument it prints: that is the recording working, not the sandbox leaking.
  assert.match(result.text, /print\("2,4,6"\)/);
  assert.doesNotMatch(result.text, /^-- Runtime:/m);
});
