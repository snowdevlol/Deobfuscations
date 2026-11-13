'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { runProcess } = require('../src/process-runner');

test('captures successful output from a child process', async () => {
  const result = await runProcess(process.execPath, ['-e', 'process.stdout.write("ok")'], { timeoutMs: 2000, maxOutputBytes: 1024 });
  assert.equal(result.stdout, 'ok');
  assert.equal(result.code, 0);
});

test('reports a non-zero exit code', async () => {
  await assert.rejects(
    runProcess(process.execPath, ['-e', 'process.stderr.write("bad"); process.exit(7)'], { timeoutMs: 2000, maxOutputBytes: 1024 }),
    (error) => error.code === 'ENGINE_EXIT' && error.exitCode === 7 && error.stderr.includes('bad'),
  );
});

test('kills a process that exceeds the time limit', async () => {
  await assert.rejects(
    runProcess(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], { timeoutMs: 100, maxOutputBytes: 1024 }),
    (error) => error.code === 'ETIMEDOUT',
  );
});

test('kills a process that exceeds the captured output limit', async () => {
  await assert.rejects(
    runProcess(process.execPath, ['-e', 'process.stdout.write("x".repeat(100000))'], { timeoutMs: 2000, maxOutputBytes: 100 }),
    (error) => error.code === 'OUTPUT_LIMIT',
  );
});
