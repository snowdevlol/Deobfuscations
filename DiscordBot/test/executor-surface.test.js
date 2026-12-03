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
const { normalizeExecutor } = require('../../Env/executor-profile');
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
  assert.match(source, /simulated profile for observing this file, not a Delta client/);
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

test('without a name the environment answers as before, and the gate closes', async () => {
  // No name selects no surface: the default backend answers as it always has
  // (`Arena Env` on the Lua 5.4 environment), so the wrapper's gate stays shut.
  const { source } = await dumpEnvironment(GATED);
  assert.match(source, /gate: (Arena Env|none)/);
  assert.doesNotMatch(source, /decoded payload reached/);
  assert.doesNotMatch(source, /executor surface answers as/);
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
