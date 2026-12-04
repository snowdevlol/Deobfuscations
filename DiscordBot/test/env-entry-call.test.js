'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { dumpLuau } = require('../../Env/luau-dumper');
const { dumpEnvironment } = require('../src/dumper');

const LOADER = 'return function(...) print("entry ran") return 7 end';

test('a loader that returns a function is called once, in a labelled synthetic run', async () => {
  const result = await dumpLuau(LOADER, {});
  assert.equal(result.stats.diagnostics.returnsFunction, true);
  assert.deepEqual(result.stats.diagnostics.entryCall, { status: 'completed', synthetic: true });
  assert.match(result.source, /synthetic entry call of the function this file returned/);
  assert.match(result.source, /not an observed event/);
  assert.match(result.source, /print\("entry ran"\)/);
  assert.match(result.source, /synthetic entry returned 7/);
  assert.match(result.source, /function body not captured/);
});

test('an entry function that fails reports the failure instead of hiding it', async () => {
  const result = await dumpLuau('return function() error("boom") end', {});
  assert.equal(result.stats.diagnostics.entryCall.status, 'error');
  assert.match(result.source, /synthetic entry error: .*boom/);
});

test('the entry call does not depend on the static source being attributable', async () => {
  const wide = Array.from({ length: 120 }, (_, i) => `local f${i} = function() return ${i} end`).join(' ');
  const result = await dumpLuau(`${wide} return function(...) print("wide body ran") end`, {});
  assert.equal(result.stats.diagnostics.returnsFunction, true);
  assert.equal(result.stats.diagnostics.entryCall.status, 'completed');
  assert.doesNotMatch(result.source, /exact static callback source/);
  assert.match(result.source, /wide body ran/);
});

test('a file that returns no function is not called and says nothing extra', async () => {
  const result = await dumpLuau('print("nothing returned")', {});
  assert.equal(result.stats.diagnostics.returnsFunction, false);
  assert.equal(result.stats.diagnostics.entryCall, undefined);
  assert.doesNotMatch(result.source, /synthetic entry call/);
});

test('the entry call can be switched off', async () => {
  const result = await dumpLuau(LOADER, { entryCall: false });
  assert.equal(result.stats.diagnostics.returnsFunction, true);
  assert.equal(result.stats.diagnostics.entryCall, undefined);
  assert.doesNotMatch(result.source, /synthetic entry call of the function/);
});

test('the dumper path carries the entry call to the caller', async () => {
  const result = await dumpEnvironment(LOADER, { runtime: 'luau' });
  assert.equal(result.stats.diagnostics.entryCall.status, 'completed');
  assert.match(result.source, /entry ran/);
});
