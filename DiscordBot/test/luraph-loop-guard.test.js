'use strict';

// The loop guard rewrites untrusted text before the Luau VM sees it. On a
// wrapper whose loops sit inside an LPH string or a construct Luau parses
// differently, that rewrite changes the syntax and the run fails with
// SYNTAX_INVALID — an error about the file, when the file was fine. These tests
// pin the fallback: retry the original text once, say why, and never blame the
// user's file for the edit.

const test = require('node:test');
const assert = require('node:assert/strict');

const { runWithLoopGuardFallback } = require('../../Env/luau-dumper');
const { instrumentLoops } = require('../../Env/loop-guard');

const ORIGINAL = 'while true do end';
const INSTRUMENTED = 'while true do __step_budget() end';

function instrumentation(overrides = {}) {
  return { instrumented: true, loops: 3, skipped: 1, reason: null, ...overrides };
}

test('a run that succeeds is not retried', async () => {
  const seen = [];
  const result = await runWithLoopGuardFallback(INSTRUMENTED, {
    original: ORIGINAL,
    instrumentation: instrumentation(),
    run: async (text) => { seen.push(text); return { output: 'trace' }; },
  });
  assert.deepEqual(seen, [INSTRUMENTED]);
  assert.equal(result.output, 'trace');
});

test('a syntax failure caused by the rewrite retries the original text once', async () => {
  const seen = [];
  const state = instrumentation();
  const result = await runWithLoopGuardFallback(INSTRUMENTED, {
    original: ORIGINAL,
    instrumentation: state,
    run: async (text, _unused, _alsoUnused) => {
      seen.push({ text, instrumented: state.instrumented });
      if (text === INSTRUMENTED) throw Object.assign(new Error('compile error'), { code: 'SYNTAX_INVALID' });
      return { output: 'trace from original' };
    },
  });
  assert.deepEqual(seen, [
    { text: INSTRUMENTED, instrumented: true },
    // The record is corrected before the retry, because the report must describe
    // the text that is actually running.
    { text: ORIGINAL, instrumented: false },
  ]);
  assert.equal(result.output, 'trace from original');
  assert.deepEqual(state, { instrumented: false, loops: 0, skipped: 1, reason: 'instrumentation-changed-syntax' });
});

test('a file that is invalid on its own keeps its own error and its guard record', async () => {
  const state = instrumentation();
  const seen = [];
  await assert.rejects(
    runWithLoopGuardFallback(INSTRUMENTED, {
      original: ORIGINAL,
      instrumentation: state,
      run: async (text) => { seen.push(text); throw Object.assign(new Error('compile error'), { code: 'SYNTAX_INVALID' }); },
    }),
    { code: 'SYNTAX_INVALID' },
  );
  assert.equal(seen.length, 2);
  assert.deepEqual(state, { instrumented: true, loops: 3, skipped: 1, reason: null });
});

test('other failures are not retried, and an uninstrumented run never retries', async () => {
  const timeout = { code: 'ETIMEDOUT' };
  let calls = 0;
  await assert.rejects(
    runWithLoopGuardFallback(INSTRUMENTED, {
      original: ORIGINAL,
      instrumentation: instrumentation(),
      run: async () => { calls++; throw Object.assign(new Error('timed out'), timeout); },
    }),
    { code: 'ETIMEDOUT' },
  );
  assert.equal(calls, 1);

  calls = 0;
  await assert.rejects(
    runWithLoopGuardFallback(ORIGINAL, {
      original: ORIGINAL,
      instrumentation: instrumentation({ instrumented: false, reason: 'no-loops', loops: 0, skipped: 0 }),
      run: async () => { calls++; throw Object.assign(new Error('compile error'), { code: 'SYNTAX_INVALID' }); },
    }),
    { code: 'SYNTAX_INVALID' },
  );
  assert.equal(calls, 1);
});

test('a minified loop body keeps a separator after the do keyword', () => {
  // This is the shape that broke every Luraph wrapper: `t[G]do (S)[O]=nil` has
  // no space between `do` and the body, so an inserted call ran into the keyword
  // and Luau read `do__step_budget`.
  const source = 'for O=p[G],t[G]do (S)[O]=nil;end';
  const result = instrumentLoops(source);
  assert.equal(result.instrumented, true);
  assert.doesNotMatch(result.source, /do__step_budget/);
  assert.match(result.source, /do +__step_budget\(\) +/);
  // The inserted text itself must carry the separator, not the target's spacing.
  const rebuilt = instrumentLoops('while x do y() end');
  // One space comes from the target, one from the inserted call itself.
  assert.match(rebuilt.source, /do +__step_budget\(\) +/);
});
