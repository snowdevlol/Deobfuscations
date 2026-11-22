'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/download');
const tools = require('../src/tools');
const {runProcess} = require('../src/process-runner');
const {t} = require('../src/i18n');

const privateSource = 'SOURCE_SECRET_9c4';
download.downloadFromUrl = async () => ({buffer:Buffer.from(privateSource), name:'sample.lua'});
let failure;
tools.runTool = async () => { throw failure; };
const {handleMessage, exfuscatorFailureLog} = require('../src/index');

async function simulateChild(action, stderr) {
  const script = `require('node:fs').writeSync(2, ${JSON.stringify(stderr)}); ${action}`;
  try {
    await runProcess(process.execPath, ['-e', script], {timeoutMs:5000});
    assert.fail('child unexpectedly succeeded');
  } catch (cause) {
    assert.equal(cause.code, 'ENGINE_EXIT');
    return Object.assign(new Error('ExFuscator cleanup failed.'), {code:'EXF_FAILED', cause});
  }
}

async function handleFailure(id, error) {
  const logs = [], edits = [], sends = [];
  const oldWarn = console.warn;
  failure = error;
  console.warn = (...args) => logs.push(args.join(' '));
  const channel = {send:async payload => { sends.push(payload); return {}; }};
  try {
    await handleMessage({content:'.exf https://example.org/sample.lua', attachments:{values:()=>[]},
      author:{id, bot:false}, guildId:'1562196937506295928', channelId:'c', channel,
      reply:async () => ({channel, edit:async payload => { edits.push(payload); return {}; }, delete:async()=>{}})});
  } finally {
    console.warn = oldWarn;
    failure = undefined;
  }
  assert.equal(logs.length, 1);
  assert.ok(logs[0].startsWith('[ExFuscator] '));
  assert.equal(sends.length, 0);
  assert.match(JSON.stringify(edits), /could not decode this variant or produce a valid partial Lua candidate/i);
  assert.equal(JSON.stringify(edits).includes(t('err_exf_failed','en')), true);
  return {line:logs[0], info:JSON.parse(logs[0].slice('[ExFuscator] '.length)), edits};
}

test('SIGKILL and exit 1 log bounded safe markers without source or user-facing changes', async () => {
  const stderr = [
    `arbitrary ${privateSource}`,
    'EXF_INPUT=vm',
    `CLEANUP_STATUS=failed;REASON=${privateSource}`,
    `Cleanup failed: ${privateSource}`,
    `EXF_INPUT=partial ${privateSource}`,
    '',
  ].join('\n');
  const cases = [
    ['exf-log-signal', "process.kill(process.pid, 'SIGKILL')", null, 'SIGKILL'],
    ['exf-log-exit', 'process.exit(1)', 1, null],
  ];
  for (const [id, action, exitCode, signal] of cases) {
    const error = await simulateChild(action, stderr);
    const {line, info, edits} = await handleFailure(id, error);
    assert.equal(info.code, 'EXF_FAILED');
    assert.equal(info.causeCode, 'ENGINE_EXIT');
    assert.equal(info.exitCode, exitCode);
    assert.equal(info.signal, signal);
    assert.equal(info.inputSize, Buffer.byteLength(privateSource));
    assert.ok(Number.isSafeInteger(info.elapsedMs) && info.elapsedMs >= 0);
    assert.equal(info.stderrTail, 'EXF_INPUT=vm\nCLEANUP_STATUS=failed');
    assert.doesNotMatch(line + JSON.stringify(edits), /SOURCE_SECRET_9c4|Cleanup failed:|REASON=/);
  }
});

test('analysis reason allowlist never copies variable stderr, preserves fixed labels, and caps the tail', () => {
  const reasons = ['source limit', 'AST node limit', 'no unique supported transport candidate',
    'invalid or unsupported transport', 'output size limit', 'generated Lua syntax invalid',
    'invalid input or output', 'only .lua output is supported'];
  for (const reason of reasons) {
    const line = exfuscatorFailureLog({code:'EXF_FAILED', cause:{code:'ENGINE_EXIT', stderr:`Analysis failed: ${reason}\n`}}, 7, 123);
    assert.equal(JSON.parse(line.slice('[ExFuscator] '.length)).stderrTail, `Analysis failed: ${reason}`);
  }
  const stderr = [
    `Analysis failed: source limit ${privateSource}`,
    'Analysis failed: only .lua output is supported; Luau does not support goto',
    `CLEANUP_STATUS=applied;REASON=${privateSource}`,
    `Analysis failed: ${privateSource}`,
    ...Array(12).fill('Analysis failed: AST node limit'),
  ].join('\n');
  const line = exfuscatorFailureLog({code:'EXF_FAILED', cause:{code:'ENGINE_EXIT', stderr}}, 7, 123);
  const info = JSON.parse(line.slice('[ExFuscator] '.length));
  assert.ok(info.stderrTail.length <= 200);
  assert.ok(info.stderrTail.split('\n').every(item => item === 'Analysis failed: AST node limit'));
  assert.doesNotMatch(line, /SOURCE_SECRET_9c4|REASON=/);
  const other = exfuscatorFailureLog({code:'EXF_FAILED', cause:{stderr:`Analysis failed: ${privateSource}\nCLEANUP_STATUS=failed;REASON=${privateSource}\n`}}, 1, 2);
  assert.equal(JSON.parse(other.slice('[ExFuscator] '.length)).stderrTail, 'Analysis failed: other\nCLEANUP_STATUS=failed');
  const luaReason = exfuscatorFailureLog({code:'EXF_FAILED', cause:{stderr:'Analysis failed: only .lua output is supported; Luau does not support goto\n'}}, 1, 2);
  assert.equal(JSON.parse(luaReason.slice('[ExFuscator] '.length)).stderrTail, 'Analysis failed: only .lua output is supported');
  const poisoned = exfuscatorFailureLog({code:'EXF_FAILED', cause:{code:privateSource, signal:privateSource, stderr:privateSource}}, privateSource, privateSource);
  assert.doesNotMatch(poisoned, /SOURCE_SECRET_9c4/);
  assert.equal(JSON.parse(poisoned.slice('[ExFuscator] '.length)).causeCode, 'other');
  assert.equal(exfuscatorFailureLog({code:'EXF_UNSUPPORTED'}, 1, 2), null);
});
