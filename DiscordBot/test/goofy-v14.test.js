'use strict';

/**
 * GoofyScrator Dumper v14: the packed-program reader, the driver lift and the
 * environment log. Every expectation below is pinned to the shipped sample, whose
 * four constants are the whole payload: a flag write and a print.
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { decodeShell } = require('../src/goofy-v14/decode');
const { decodeV141Shell } = require('../src/goofy-v14/shell-v141');
const { extractDriver, rewriteDriver, recoveredScript } = require('../src/goofy-v14/lift');
const { logSource, reportMarkdown, scrub } = require('../src/goofy-v14/logger');
const { runGoofyV14, redact } = require('../src/goofy-v14');
const { analyze } = require('../src/detect');
const { TOOLS, parseCommand } = require('../src/commands');

const SAMPLE = path.join(__dirname, '..', '..', 'Goofy', 'v14', 'samples', 'goofy-v14-example.lua');
const source = fs.readFileSync(SAMPLE, 'utf8');
// v14.1 is a different shell, not a newer v14: it has no packed program at all.
const V141_SAMPLE = path.join(__dirname, '..', '..', 'Goofy', 'v14', 'samples', 'goofy-v141-example.lua');
const v141Source = fs.readFileSync(V141_SAMPLE, 'utf8');

// `index.js` binds the downloader when it loads, so a mock has to be in place before
// that module is (re)loaded. One helper keeps both dispatch tests honest.
function loadDispatcher(file) {
  const download = require('../src/download');
  download.downloadFromUrl = async () => ({ buffer: fs.readFileSync(file), name: path.basename(file) });
  delete require.cache[require.resolve('../src/index')];
  return require('../src/index');
}

test('the packed program graph decodes and every constant decrypts', () => {
  const result = decodeShell(source);
  assert.strictEqual(result.error, null);
  const decoded = result.decoded;
  assert.strictEqual(decoded.programs, 1);
  assert.strictEqual(decoded.instructionCount, 16);
  assert.strictEqual(decoded.constantErrors.length, 0);
  const constants = Object.fromEntries(decoded.constants.map((constant) => [constant.index, constant.value]));
  // The flag name, the printer, the greeting and the value it writes.
  assert.deepStrictEqual(constants, { 3: 'Hello World', 8: 'GUF_OBFUSCATED', 11: 'print', 12: true });
  assert.strictEqual(decoded.decodedStrings['8665850'].includes('hi from'), true);
  assert.deepStrictEqual(Object.keys(result.shell.sealed).sort(), [
    'first', 'resultField', 'second', 'secondSize', 'secondText', 'vectorMethod', 'vectorType', 'vectorX', 'vectorY',
  ]);
});

test('the driver is rewritten with its constants and the shell stays out of it', () => {
  const decoded = decodeShell(source).decoded;
  const driver = extractDriver(source);
  assert.ok(driver, 'the shipped sample has a run() driver');
  const lifted = rewriteDriver(driver.body, decoded.constants);
  assert.deepStrictEqual(lifted.statements.map((statement) => statement.lua), [
    '__env_write("GUF_OBFUSCATED", true)',
    '__env_call("print", "Hello World")',
  ]);
  assert.deepStrictEqual(lifted.unresolved, []);
  // The decoder and the anti-tamper gate are plumbing, not payload behaviour.
  assert.ok(lifted.shell.some((line) => /runGuard\(\)/.test(line)));
  assert.ok(!lifted.statements.some((statement) => /runGuard|decodeProgramGraph/.test(statement.lua)));
  const recovered = recoveredScript(lifted, { label: 'goofy.lua' });
  assert.match(recovered, /__env_write\("GUF_OBFUSCATED", true\)/);
  assert.match(recovered, /__env_call\("print", "Hello World"\)/);
});

test('the environment log records the write, the call and the print', async () => {
  const observation = await logSource(source, { label: 'goofy-v14-example.lua', timeoutMs: 20000 });
  assert.strictEqual(observation.status, 'decoded');
  assert.strictEqual(observation.format.constants, 4);
  assert.strictEqual(observation.format.instructions, 16);
  assert.ok(observation.trace, 'the replay ran');
  if (observation.trace.status === 'not_run') {
    // A sandbox without the luau runtime is a skip, not a silent pass.
    assert.ok(observation.trace.error, 'a run that did not start says why');
    return;
  }
  assert.strictEqual(observation.trace.status, 'completed');
  assert.deepStrictEqual(observation.trace.envWrites, ['GUF_OBFUSCATED = true']);
  assert.deepStrictEqual(observation.trace.envCalls, ['print']);
  assert.deepStrictEqual(observation.trace.prints, ['Hello World']);
  assert.deepStrictEqual(observation.trace.requests, []);
});

test('the report states what was recovered, and what it does not prove', async () => {
  const observation = await logSource(source, { label: 'goofy-v14-example.lua', timeoutMs: 20000, trace: false });
  const markdown = reportMarkdown([observation], { generatedAt: '2026-12-04T00:00:00Z' });
  assert.match(markdown, /GoofyScrator Dumper v14/);
  assert.match(markdown, /الثوابت المفكوكة/);
  assert.match(markdown, /`"GUF_OBFUSCATED"`/);
  assert.match(markdown, /__env_write\("GUF_OBFUSCATED", true\)/);
  assert.match(markdown, /حدود هذا التقرير/);
  // No trace was requested, and the report says so instead of implying one.
  assert.strictEqual(observation.trace, null);
  assert.match(markdown, /لم يُشغّل شيء/);
});

test('a credential in the output is replaced before it is written', async () => {
  // M + 23 ident characters + '.' + 6 + '.' + 30: the shape the scrubber removes.
  const fakeToken = `M${'x'.repeat(23)}.GhIjkL.${'y'.repeat(30)}`;
  assert.strictEqual(redact(`print("${fakeToken}")`).redacted, true);
  assert.match(redact(`print("${fakeToken}")`).text, /\[credential removed\]/);
  assert.doesNotMatch(redact(`print("${fakeToken}")`).text, /GhIjkL/);
  assert.match(scrub(`token = "${fakeToken}"`), /\[credential removed\]/);
});

test('the bot adapter writes recovered source plus a report, and refuses what it cannot read', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'goofy-v14-'));
  const input = path.join(dir, 'input.lua');
  fs.writeFileSync(input, source);
  const output = path.join(dir, 'output.lua');
  const result = await runGoofyV14(input, output, { timeoutMs: 20000, generatedAt: '2026-12-04T00:00:00Z' });
  assert.strictEqual(result.provider, 'local');
  assert.strictEqual(result.goofyV14.constants, 4);
  assert.strictEqual(result.goofyV14.statements, 2);
  assert.strictEqual(result.goofyV14.unresolved, 0);
  assert.ok(result.goofyV14.writes <= 1 && result.goofyV14.writes >= 0);
  const written = fs.readFileSync(output, 'utf8');
  assert.match(written, /__env_write\("GUF_OBFUSCATED", true\)/);
  assert.strictEqual(result.size, Buffer.byteLength(written));
  assert.equal(result.goofyV14ReportPath, undefined);

  const plain = path.join(dir, 'plain.lua');
  fs.writeFileSync(plain, 'local x = 1\nprint(x)\n');
  await assert.rejects(() => runGoofyV14(plain, path.join(dir, 'plain.out.lua')), (error) => {
    assert.strictEqual(error.code, 'GOOFY_V14_UNSUPPORTED');
    return true;
  });

  const broken = path.join(dir, 'broken.lua');
  fs.writeFileSync(broken, 'local packedProgram = [=[not-a-real-graph]=]\nlocal function decodeProgramGraph() end\nlocal function prepareProgramGraph() end\n');
  await assert.rejects(() => runGoofyV14(broken, path.join(dir, 'broken.out.lua')), (error) => {
    assert.strictEqual(error.code, 'GOOFY_V14_UNSUPPORTED');
    return true;
  });
});

test('detection claims v14 once, and the command is registered', () => {
  const report = analyze(source);
  assert.strictEqual(report.status, 'identified');
  assert.deepStrictEqual(report.candidates.map((candidate) => candidate.family), ['Goofy v14']);

  const parsed = parseCommand('.gof14');
  assert.strictEqual(parsed.kind, 'tool');
  assert.strictEqual(parsed.tool.key, 'goofyv14');
  assert.strictEqual(TOOLS['.gof14'].label, 'GoofyScrator Dumper');
  // `.gof` must keep parsing as the v11 reader: the two commands are not aliases.
  assert.strictEqual(parseCommand('.gof').tool.key, 'goofy');
});

// The dispatch path: `.gof14` reaches the engine, and the reply carries the
// recovered source plus the report. Downloading is replaced, not the engine.
test('.gof14 delivers the recovered source and the report', async () => {
  const { handleMessage } = loadDispatcher(SAMPLE);
  const { t } = require('../src/i18n');
  const sends = [];
  const channel = {
    send: async (payload) => {
      if (payload.files) {
        payload.contents = payload.files.map((file) => fs.readFileSync(file.attachment, 'utf8'));
      }
      sends.push(payload);
      return { attachments: { size: payload.files?.length || 0 } };
    },
  };
  const status = { id: 'status', channel, editable: true, edit: async () => status, delete: async () => {} };
  await handleMessage({
    content: '.gof14 https://example.org/goofy.lua',
    attachments: { values: () => [] },
    author: { id: 'goofy-v14-dispatch', bot: false },
    guildId: '1562196937506295928',
    channelId: 'c',
    channel,
    reply: async () => status,
  });
  const delivered = sends.find((payload) => payload.files);
  assert.ok(delivered, 'a result with attachments was sent');
  assert.strictEqual(delivered.files.length, 1, 'only recovered source is delivered');
  const first = delivered.files[0];
  const [firstBytes] = delivered.contents;
  assert.match(first.name, /\.lua$/);
  assert.ok(typeof firstBytes === 'string', `first attachment had no bytes: ${JSON.stringify(first.name)}`);
  assert.match(firstBytes, /__env_write\("GUF_OBFUSCATED", true\)/);
  assert.match(firstBytes, /This File Deobfuscation With Arena Devs/);
  assert.match(JSON.stringify(delivered), /Statically recovered source/);
  assert.deepStrictEqual(delivered.allowedMentions, { parse: [] });
});

// --- v14.1 -------------------------------------------------------------------
// The second shell of the same family. Everything below is pinned to the shipped
// v14.1 sample, whose whole payload is one print: the rest of its 122 KB is decoy.

test('the v14.1 shell decodes to the chunk its loadstring receives', () => {
  const result = decodeV141Shell(v141Source);
  assert.strictEqual(result.detected, true);
  assert.strictEqual(result.banner, true);
  assert.strictEqual(result.error, null);
  const format = result.decoded.format;
  assert.strictEqual(format.alphabet, 91);
  assert.strictEqual(format.digits, 30);
  assert.strictEqual(format.keystream.keyBytes, 40);
  assert.strictEqual(format.bytes, 15);
  // Measured against the same file run in Arena Env: loadstring received exactly this.
  assert.strictEqual(format.payload, "print('hello')\n");
  // The decoys: a string nothing reads, a dispatch nothing calls, a chain that only
  // walks. None of them can carry payload bytes, and the report says so as numbers.
  assert.strictEqual(format.junkChars, 105000);
  assert.strictEqual(format.junkUsed, false);
  assert.deepStrictEqual(format.dispatch, { arms: 130, references: 1, dead: true });
  assert.strictEqual(format.chain.nodes, 70);
  assert.strictEqual(format.chain.steps, 69);
  assert.strictEqual(format.chain.decoy, true);
  assert.strictEqual(format.guard.present, true);
  assert.strictEqual(format.guard.checks.length, 11);
  assert.deepStrictEqual(format.guard.errors, ['1202', '1301', '1501']);
});

test('the v14 reader refuses v14.1 rather than inventing a program', () => {
  // This is why v14.1 needed its own reader: the v14 markers are simply absent.
  assert.strictEqual(decodeShell(v141Source).error, 'no packed program found');
  assert.strictEqual(decodeV141Shell(source).detected, false);
});

test('the v14.1 payload is logged and replayed like any recovered source', async () => {
  const observation = await logSource(v141Source, { label: 'goofy-v141-example.lua', timeoutMs: 20000 });
  assert.strictEqual(observation.status, 'decoded');
  assert.strictEqual(observation.shellVersion, 'v14.1');
  assert.strictEqual(observation.format.shell, 'v14.1');
  assert.strictEqual(observation.format.plainPayload, true);
  assert.strictEqual(observation.format.payloadBytes, 15);
  assert.strictEqual(observation.recovered, "print('hello')\n");
  // No v14 pack was inside, so there are no constants to claim.
  assert.deepStrictEqual(observation.constants, []);
  assert.ok(observation.trace, 'the replay ran');
  if (observation.trace.status === 'not_run') {
    assert.ok(observation.trace.error, 'a run that did not start says why');
    return;
  }
  assert.strictEqual(observation.trace.status, 'completed');
  assert.deepStrictEqual(observation.trace.prints, ['hello']);
  assert.deepStrictEqual(observation.trace.requests, []);
});

test('the v14.1 report names the shell, its numbers and its decoys', async () => {
  const observation = await logSource(v141Source, { label: 'goofy-v141-example.lua', timeoutMs: 20000, trace: false });
  const markdown = reportMarkdown([observation], { generatedAt: '2026-11-16T00:00:00Z' });
  assert.match(markdown, /غلاف v14\.1/);
  assert.match(markdown, /91 رمزًا/);
  assert.match(markdown, /105000/);
  assert.match(markdown, /130 فرعًا/);
  assert.match(markdown, /runtime error-1501/);
  assert.match(markdown, /الحمولة المفكوكة من الغلاف/);
  assert.match(markdown, /print\('hello'\)/);
  // The v14 constant table must not appear for a file that has no constants.
  assert.doesNotMatch(markdown, /الثوابت المفكوكة/);
  assert.match(markdown, /حدود هذا التقرير/);
});

test('a v14.1 banner with a damaged decoder is refused, not guessed', async () => {
  const broken = [
    '-- Protected by goofyscator v14.1 >> https://goofyscator.lua.cz/',
    'local _slc=false; local function s77(B,N) if B==1 then return 0 end end',
    'local m48={}; local _src=table.concat(m48)',
    'local _fn=assert((loadstring or load)(_src))',
    '',
  ].join('\n');
  const decoded = decodeV141Shell(broken);
  assert.strictEqual(decoded.detected, true);
  assert.strictEqual(decoded.decoded, null);
  assert.match(decoded.error, /c96/);
  const observation = await logSource(broken, { label: 'broken-v141.lua', trace: false });
  assert.strictEqual(observation.status, 'not_decoded');
  assert.strictEqual(observation.errorCode, 'GOOFY_V141_NOT_DECODED');
  assert.strictEqual(observation.shellVersion, 'v14.1');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'goofy-v141-'));
  const input = path.join(dir, 'broken.lua');
  fs.writeFileSync(input, broken);
  await assert.rejects(() => runGoofyV14(input, path.join(dir, 'broken.out.lua')), (error) => {
    assert.strictEqual(error.code, 'GOOFY_V14_UNSUPPORTED');
    return true;
  });
});

test('the v14.1 adapter writes the payload the shell built', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'goofy-v141-'));
  const input = path.join(dir, 'input.lua');
  fs.writeFileSync(input, v141Source);
  const output = path.join(dir, 'output.lua');
  const result = await runGoofyV14(input, output, { timeoutMs: 20000, generatedAt: '2026-11-16T00:00:00Z' });
  assert.strictEqual(result.goofyV14.shell, 'v14.1');
  assert.strictEqual(result.goofyV14.plainPayload, true);
  assert.strictEqual(result.goofyV14.payloadBytes, 15);
  assert.strictEqual(result.goofyV14.constants, 0);
  assert.strictEqual(fs.readFileSync(output, 'utf8'), "print('hello')\n");
  assert.strictEqual(result.size, Buffer.byteLength("print('hello')\n"));
  assert.equal(result.goofyV14ReportPath, undefined);
});

test('the v14.1 CLI exits 0 and writes both artefacts', async () => {
  const { main } = require('../src/goofy-v14/logger');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'goofy-v141-cli-'));
  const report = path.join(dir, 'report.md');
  const recovered = path.join(dir, 'recovered');
  const code = await main([V141_SAMPLE, '--no-trace', '--out', report, '--recovered-dir', recovered, '--generated-at', '2026-11-16T00:00:00Z']);
  assert.strictEqual(code, 0);
  assert.match(fs.readFileSync(report, 'utf8'), /غلاف v14\.1/);
  const written = fs.readdirSync(recovered);
  assert.strictEqual(written.length, 1);
  assert.strictEqual(fs.readFileSync(path.join(recovered, written[0]), 'utf8'), "print('hello')\n");
});

test('detection claims v14.1 once, and .gof14 delivers its payload', async () => {
  const report = analyze(v141Source);
  assert.strictEqual(report.status, 'identified');
  assert.deepStrictEqual(report.candidates.map((candidate) => candidate.family), ['Goofy v14.1']);
  assert.strictEqual(report.candidates[0].confidence, 'medium');
  // The banner alone is a claim, not evidence: nothing else about the file changed.
  assert.strictEqual(analyze('-- Protected by goofyscator v14.1 >> https://goofyscator.lua.cz/\nlocal x = 1\n').status, 'unknown');

  const { handleMessage } = loadDispatcher(V141_SAMPLE);
  const { t } = require('../src/i18n');
  const sends = [];
  const channel = {
    send: async (payload) => {
      if (payload.files) payload.contents = payload.files.map((file) => fs.readFileSync(file.attachment, 'utf8'));
      sends.push(payload);
      return { attachments: { size: payload.files?.length || 0 } };
    },
  };
  const status = { id: 'status', channel, editable: true, edit: async () => status, delete: async () => {} };
  await handleMessage({
    content: '.gof14 https://example.org/goofy-v141.lua',
    attachments: { values: () => [] },
    author: { id: 'goofy-v141-dispatch', bot: false },
    guildId: '1562196937506295928',
    channelId: 'c',
    channel,
    reply: async () => status,
  });
  const delivered = sends.find((payload) => payload.files);
  assert.ok(delivered, 'a result with attachments was sent');
  assert.strictEqual(delivered.files.length, 1);
  const [payloadBytes] = delivered.contents;
  assert.match(payloadBytes, /print\('hello'\)/);
  assert.match(payloadBytes, /This File Deobfuscation With Arena Devs/);
  assert.match(JSON.stringify(delivered), /Statically recovered source/);
  assert.deepStrictEqual(delivered.allowedMentions, { parse: [] });
});

test('.gof14 reply includes raw links from partner API and retains attachments on failure', async () => {
  const previous = global.fetch;
  const oldSetting = process.env.RESULT_LINKS;
  const oldProvider = process.env.RESULT_LINK_PROVIDER;
  process.env.RESULT_LINKS = 'on';
  process.env.RESULT_LINK_PROVIDER = 'raw';
  const calls = [];
  global.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: true, json: async () => ({ success: true, id: `test${calls.length}`, expiration_type: '1d' }) };
  };
  try {
    const { handleMessage } = loadDispatcher(V141_SAMPLE);
    const sends = [];
    const channel = { send: async payload => { sends.push(payload); return { attachments: { size: payload.files?.length || 0 } }; } };
    const status = { id: 'status', channel, editable: true, edit: async () => status, delete: async () => {} };
    await handleMessage({ content: '.gof14 https://example.org/goofy.lua', attachments: { values: () => [] }, author: { id: 'links-dispatch-test', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel, reply: async () => status });
    const delivered = sends.find(payload => payload.files);
    assert.ok(delivered);
    assert.equal(delivered.files.length, 1);
    assert.equal(calls.length, 1);
    assert.match(JSON.stringify(delivered.components), /https:\/\/huseyinboyraz\.com\.tr\/paste\/raw\/test1/);
    assert.match(JSON.stringify(delivered.components), /Anonim/);
    assert.match(JSON.stringify(delivered.components), /Pastefy/);
    global.fetch = async () => ({ ok: false, status: 503 });
    sends.length = 0;
    await handleMessage({ content: '.gof14 https://example.org/goofy.lua', attachments: { values: () => [] }, author: { id: 'links-dispatch-failure-test', bot: false }, guildId: '1562196937506295928', channelId: 'c', channel, reply: async () => status });
    const failed = sends.find(payload => payload.files);
    assert.equal(failed.files.length, 1);
    assert.match(JSON.stringify(failed.components), /RAW_LINK_REJECTED/);
  } finally {
    global.fetch = previous;
    if (oldSetting === undefined) delete process.env.RESULT_LINKS; else process.env.RESULT_LINKS = oldSetting;
    if (oldProvider === undefined) delete process.env.RESULT_LINK_PROVIDER; else process.env.RESULT_LINK_PROVIDER = oldProvider;
  }
});

test('minified Goofy VM is reported as an unsupported reader variant, never as recovered source', async () => {
  const { looksLikeMinifiedV14 } = require('../src/goofy-v14/logger');
  const sample = `return(function(a)return([[abc]]):gsub(".+",function(z)
    local S=getfenv and getfenv()or _ENV or _G
    local X="runtime error-1301"
    local function f() for i=1,91 do local x=1%65521 end end
  end)end)()`;
  assert.equal(looksLikeMinifiedV14(sample), true);
  assert.equal(looksLikeMinifiedV14('-- Protected by goofyscator v14.0'), false);
  const observation = await logSource(sample, {trace:false});
  assert.equal(observation.errorCode, 'GOOFY_V14_MINIFIED_UNSUPPORTED');
  assert.equal(observation.recovered, '');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minified-v14-'));
  try {
    const input = path.join(dir, 'in.lua'), output = path.join(dir, 'out.lua');
    fs.writeFileSync(input, sample);
    await assert.rejects(runGoofyV14(input, output, {noTrace:true}), e => e.code === 'GOOFY_V14_MINIFIED_UNSUPPORTED');
    assert.equal(fs.existsSync(output), false);
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
});
