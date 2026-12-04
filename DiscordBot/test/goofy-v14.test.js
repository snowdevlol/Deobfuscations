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
const { extractDriver, rewriteDriver, recoveredScript } = require('../src/goofy-v14/lift');
const { logSource, reportMarkdown, scrub } = require('../src/goofy-v14/logger');
const { runGoofyV14, redact } = require('../src/goofy-v14');
const { analyze } = require('../src/detect');
const { TOOLS, parseCommand } = require('../src/commands');

const SAMPLE = path.join(__dirname, '..', '..', 'Goofy', 'v14', 'samples', 'goofy-v14-example.lua');
const source = fs.readFileSync(SAMPLE, 'utf8');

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
  const report = fs.readFileSync(result.goofyV14ReportPath, 'utf8');
  assert.match(report, /GoofyScrator Dumper v14/);
  assert.match(report, /Hello World/);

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
  const download = require('../src/download');
  download.downloadFromUrl = async () => ({ buffer: fs.readFileSync(SAMPLE), name: 'goofy.lua' });
  const { handleMessage } = require('../src/index');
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
  assert.strictEqual(delivered.files.length, 2, 'recovered source and report travel together');
  const first = delivered.files[0];
  const second = delivered.files[1];
  const [firstBytes, secondBytes] = delivered.contents;
  assert.match(first.name, /\.lua$/);
  assert.ok(typeof firstBytes === 'string', `first attachment had no bytes: ${JSON.stringify(first.name)}`);
  assert.match(firstBytes, /__env_write\("GUF_OBFUSCATED", true\)/);
  assert.match(firstBytes, /This File Deobfuscation With Arena Devs/);
  assert.match(second.name, /\.goofy-v14\.report\.md$/);
  assert.match(secondBytes, /GoofyScrator Dumper v14/);
  assert.ok(JSON.stringify(delivered).includes(t('status_goofy_v14_report', 'en').split('{')[0].trim()));
  assert.deepStrictEqual(delivered.allowedMentions, { parse: [] });
});
