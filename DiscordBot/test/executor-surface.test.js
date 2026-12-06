'use strict';

// A protected wrapper often asks which client it is running in before it decodes
// anything. When the name is missing the run ends early and the file looks
// "still encoded", so `.dump --executor Name` supplies a simulated name. These
// tests pin what the surface answers, what it refuses, and that the artifact says
// it was simulated.
const test = require('node:test');
const assert = require('node:assert/strict');

const fs = require('node:fs');

const { dumpEnvironment } = require('../src/dumper');
const { normalizeExecutor, resolveExecutorCandidates, executorHints } = require('../../Env/executor-profile');
const { parseCommand } = require('../src/commands');

const GATED = `local name = identifyexecutor and identifyexecutor() or "none"
print("gate: " .. tostring(name))
if name ~= "Delta" then return end
local decoded = base64_decode("cHJpbnQoImRlY29kZWQgcGF5bG9hZCByZWFjaGVkIik=")
writefile("cfg.txt", "hello")
print("surface: " .. tostring(getrawmetatable ~= nil) .. " " .. readfile("cfg.txt"))
print("request: " .. tostring(request({Url = "https://example.org/x"}).Success))
loadstring(decoded)()`;

test('an executor name lets a client-gated wrapper reach its payload', async () => {
  const { source } = await dumpEnvironment(GATED, { executor: 'Delta' });
  assert.match(source, /the executor surface answers as "Delta"/);
  assert.match(source, /simulated profile for observing the file, not the client that name belongs to/);
  assert.match(source, /print\("gate: Delta"\)/);
  assert.doesNotMatch(source, /gate: none/);
  // The virtual filesystem answers within the run and never touches the disk.
  assert.match(source, /print\("surface: true hello"\)/);
  // No network is configured, so a request is recorded and reported as failed.
  assert.match(source, /request\("https:\/\/example\.org\/x"\)/);
  assert.match(source, /print\("request: false"\)/);
  // base64 is real arithmetic: the decoded layer reaches loadstring and is captured.
  assert.match(source, /decoded payload reached/);
});

test('base64 encode and decode agree with the standard alphabet', async () => {
  const { source } = await dumpEnvironment(
    'print(base64_encode("Hello, arena")) print(base64_decode("SGVsbG8sIGFyZW5h")) print(base64_decode("QQ=="))',
    { executor: 'Delta' },
  );
  assert.match(source, /print\("SGVsbG8sIGFyZW5h"\)/);
  assert.match(source, /print\("Hello, arena"\)/);
  assert.match(source, /print\("A"\)/);
});

test('the structured trace records the simulated identity', async () => {
  const { source } = await dumpEnvironment('print(identifyexecutor())', { executor: 'Delta', trace: true });
  const trace = JSON.parse(source);
  assert.deepEqual(trace.trace.executor, { name: 'Delta', simulated: true });
  assert.deepEqual(trace.diagnostics.executor, { name: 'Delta', version: '1.0.0', simulated: true });
});

test('names that are not product names are refused, in the parser and in the environment', async () => {
  assert.deepEqual(normalizeExecutor('Delta'), { name: 'Delta', version: '1.0.0' });
  assert.equal(normalizeExecutor(undefined), null);
  for (const bad of ['Arena Env', 'Delta"; os.exit()', '-Delta', 'a'.repeat(25)]) {
    assert.throws(() => normalizeExecutor(bad), error => error.code === 'DUMPER_OPTION_INVALID', bad);
  }
  await assert.rejects(() => dumpEnvironment('print(1)', { executor: 'Arena Env' }),
    error => error.code === 'DUMPER_OPTION_INVALID');
  const ok = parseCommand('.dump --executor=Delta https://example.org/a.lua');
  assert.equal(ok.kind, 'tool');
  assert.equal(ok.executor, 'Delta');
  assert.equal(ok.runtime, 'luau');
  assert.equal(parseCommand('.dump --executor').kind, 'invalid');
  assert.equal(parseCommand('.dump --executor Delta --executor Synapse').kind, 'invalid');
  assert.equal(parseCommand('.dump --legacy --executor Delta').kind, 'invalid');
});

test('the Discord route carries --executor through to the attached trace', async () => {
  const download = require('../src/download');
  const previous = download.downloadFromUrl;
  download.downloadFromUrl = async () => ({ buffer: Buffer.from(GATED), name: 'input.lua' });
  // `index` binds the download function when it loads, so the mock goes in first.
  const { handleMessage } = require('../src/index');
  try {
    const sent = [];
    const channel = { send: async payload => {
      sent.push({ payload, files: (payload.files || []).map(file => fs.readFileSync(file.attachment, 'utf8')) });
      return { attachments: { size: payload.files?.length || 0 } };
    } };
    await handleMessage({
      content: '.dump --executor Delta https://example.org/input.lua',
      attachments: { values: () => [] },
      author: { id: 'executor-route-test', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel,
      reply: async () => ({ channel, delete: async () => {}, edit: async () => ({}) }),
    });
    const delivered = sent.flatMap(entry => entry.files).join('\n');
    assert.match(delivered, /the executor surface answers as "Delta"/);
    assert.match(delivered, /decoded payload reached/);
  } finally {
    download.downloadFromUrl = previous;
  }
});

test('with no flag at all, a closed client gate is retried until an identity is accepted', async () => {
  // The name is assembled at run time, so nothing in the file can be read as a hint: the
  // fallback list has to find it, which is the case the user should never have to think
  // about.
  const hidden = `local target = string.char(79, 112, 105, 117, 109, 119, 97, 114, 101)
local who = getexecutorname()
if who ~= target then print("closed: " .. tostring(who)) return end
loadstring('print("captured after the fallback")')()`;
  const { source, stats } = await dumpEnvironment(hidden, { timeoutMs: 40000 });
  assert.match(source, /captured after the fallback/);
  const attempts = stats.diagnostics.executorAttempts;
  assert.ok(Array.isArray(attempts) && attempts.length >= 2, JSON.stringify(attempts));
  // Attempts are recorded in order, the last one is the run that captured, and every
  // earlier attempt captured nothing.
  assert.equal(attempts.at(-1).captures, 1);
  assert.ok(attempts.slice(0, -1).every(attempt => attempt.captures === 0));
  assert.match(source, /the executor surface answers as "Opiumware"/);
});

test('the file\'s own comparison decides the first identity', async () => {
  const hinted = `local who = identifyexecutor()
if who ~= "Solara" then print("closed") return end
loadstring('print("first identity was enough")')()`;
  assert.deepEqual(executorHints(hinted), ['Solara']);
  const plan = resolveExecutorCandidates({ executor: 'auto', source: hinted });
  assert.equal(plan.mode, 'auto');
  assert.equal(plan.list[0].name, 'Solara');
  const { stats, source } = await dumpEnvironment(hinted, {});
  assert.match(source, /first identity was enough/);
  assert.equal(stats.diagnostics.executorAttempts.length, 1);
  assert.equal(stats.diagnostics.executorAttempts[0].name, 'Solara');
});

test('a file with no client check is not retried and is not impersonated', async () => {
  const plain = 'print("nothing to ask")';
  const plan = resolveExecutorCandidates({ source: plain });
  assert.equal(plan.mode, 'off');
  const { source, stats } = await dumpEnvironment(plain, {});
  assert.doesNotMatch(source, /executor surface answers as/);
  assert.equal(stats.diagnostics?.executorAttempts, undefined);
});

test('typing a name still pins it, and off turns impersonation off', async () => {
  const gated = 'local who = identifyexecutor() if who ~= "Delta" then return end print("pinned")';
  const pinned = await dumpEnvironment(gated, { executor: 'Delta' });
  assert.equal(pinned.stats.diagnostics.executorMode, 'pinned');
  assert.match(pinned.source, /pinned/);
  const off = await dumpEnvironment(gated, { executor: 'off', runtime: 'luau' });
  assert.doesNotMatch(off.source, /executor surface answers as/);
  assert.doesNotMatch(off.source, /print\("pinned"\)/);
});

test('executor calls are structured and virtual files stay bounded and isolated', async () => {
  const script = `writefile('dir/a', 'hello')
appendfile('dir/a', '!')
writefile('dir2/b', 'other')
local f = listfiles('dir')
print(readfile('dir/a'), #f, f[1])
local ok = pcall(writefile, 'large', string.rep('x', 2 * 1024 * 1024 + 1))
print('limited', ok, isfile('large'))
delfile('dir/a')
print('deleted', isfile('dir/a'))
hookfunction(function() end, function() end)
request({Url='https://example.org/test'})`;
  const result = JSON.parse((await dumpEnvironment(script, {executor:'Delta', trace:true, timeoutMs:15000})).source);
  assert.equal(result.diagnostics.status, 'completed');
  assert.ok(result.trace.events.some(e => e.type === 'invoke' && e.args === '"hello!", 1, "dir/a"'));
  assert.ok(result.trace.events.some(e => e.type === 'invoke' && e.args === '"limited", false, false'));
  assert.ok(result.trace.events.some(e => e.type === 'invoke' && e.args === '"deleted", false'));
  for (const name of ['writefile', 'appendfile', 'hookfunction', 'request'])
    assert.ok(result.trace.events.some(e => e.type === 'executor_call' && e.name === name && e.note.includes('simulated')), name);
});
