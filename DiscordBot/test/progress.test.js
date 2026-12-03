'use strict';

// The processing message is the only progress a user sees. These tests pin what it says:
// a tool's own steps, in its own order, with the step being worked on marked as such and
// nothing claimed that has not happened.
const assert = require('node:assert');
const { test } = require('node:test');

const {
  ENV_LOGGER_STAGES, stagesFor, stageLines, renderProgress, createStageReporter,
} = require('../src/progress');

const t = (key) => ({
  status_received: 'Received your request',
  card_row_engine: 'Engine',
  card_row_file: 'File',
}[key] || key);

function textsOf(payload) {
  const out = [];
  const walk = node => {
    if (!node) return;
    if (node.type === 10) out.push(String(node.content ?? ''));
    (node.components || []).forEach(walk);
  };
  walk(payload.components[0]);
  return out;
}

test('the environment logger has the pipeline stages the request asked for', () => {
  assert.deepEqual(ENV_LOGGER_STAGES, [
    'Starting sandbox',
    'Hooking environment',
    'Executing script',
    'Capturing dumped output',
    'Cleaning dumped output',
    'Verifying reconstructed source',
    'Preparing download',
  ]);
  for (const tool of ['dump', 'snv', 'exfenv']) assert.deepEqual(stagesFor(tool), ENV_LOGGER_STAGES);
  assert.ok(stagesFor('hook').includes('Sealing the hook block'));
  assert.ok(stagesFor('unknown-tool').length > 0, 'a tool without a list still gets one');
});

test('a stage card marks done, running and pending in order', () => {
  const lines = stageLines('dump', 'Executing script');
  assert.equal(lines.length, ENV_LOGGER_STAGES.length);
  assert.match(lines[0], /Starting sandbox/);
  assert.match(lines[1], /Hooking environment/);
  assert.match(lines[2], /Executing script/);
  assert.match(lines[2], /\*\*/, 'the running step is the emphasised one');
  assert.match(lines[3], /Capturing dumped output/);
  // A step that has not started is neither struck through nor emphasised.
  assert.doesNotMatch(lines[4], /~~|\*\*/);
  // No Unicode emoji: an uncovered slot stays plain text.
  assert.doesNotMatch(lines.join('\n'), /\p{Extended_Pictographic}/u);
});

test('the card is a Components V2 payload whose title is the step being worked on', () => {
  const payload = renderProgress({ engine: 'dump', filename: 'a.lua', toolKey: 'dump', stage: 'Capturing dumped output', t });
  assert.equal(payload.flags, 1 << 15);
  assert.equal(payload.content, undefined);
  assert.equal(payload.embeds, undefined);
  assert.deepEqual(payload.allowedMentions, { parse: [] });
  assert.equal(payload.components[0].type, 17);
  assert.equal(payload.components[0].accent_color, undefined, 'no colour');
  const texts = textsOf(payload);
  assert.equal(texts[0].split('\n')[0], '## Capturing dumped output');
  const body = texts.join('\n');
  assert.match(body, /• \*\*Engine\*\* dump/);
  assert.match(body, /• \*\*File\*\* `a\.lua`/);
  assert.match(body, /\*\*Steps\*\*/);
  // Three steps before it are done, the fourth is running, three have not started.
  assert.equal((body.match(/— done/g) || []).length, 3);
  assert.equal((body.match(/— running/g) || []).length, 1);
});

test('edits are throttled, the latest step still arrives, and unknown names are ignored', async () => {
  const edits = [];
  const status = { editable: true, edit: async payload => { edits.push(payload); } };
  const reporter = createStageReporter({ status, engine: 'dump', filename: 'a.lua', toolKey: 'dump', t, minIntervalMs: 30 });
  reporter.stage('Starting sandbox');
  reporter.stage('Hooking environment');
  reporter.stage('Executing script');
  reporter.stage('Not a real stage');
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.ok(edits.length >= 1 && edits.length <= 3, `edits: ${edits.length}`);
  // However many edits were folded together, the last one shows the step that was reached.
  const last = textsOf(edits.at(-1)).join('\n');
  assert.match(last, /## (Executing script|Hooking environment)/);
  assert.equal(reporter.current, 'Executing script');
  reporter.stop();
  const before = edits.length;
  reporter.stage('Preparing download');
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(edits.length, before, 'a stopped reporter draws nothing');
});

test('a failing or missing status never breaks the job', async () => {
  const reporter = createStageReporter({
    status: { editable: true, edit: async () => { throw Object.assign(new Error('missing access'), { code: 50001 }); } },
    engine: 'dump', filename: 'a.lua', toolKey: 'dump', t, minIntervalMs: 0,
  });
  const errors = [];
  await createStageReporter({
    status: { editable: true, edit: async () => { throw new Error('nope'); } },
    engine: 'dump', filename: 'a.lua', toolKey: 'dump', t, minIntervalMs: 0,
    onError: (error) => errors.push(error.message),
  }).stage('Starting sandbox');
  assert.deepEqual(errors, ['nope']);
  await assert.doesNotReject(() => reporter.stage('Starting sandbox'));
  // No edit function at all (a plain reply payload) is a no-op, not an error.
  const nothing = createStageReporter({ status: null, engine: 'dump', filename: 'a.lua', toolKey: 'dump', t });
  await assert.doesNotReject(() => nothing.stage('Starting sandbox'));
});
