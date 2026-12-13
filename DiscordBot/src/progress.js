'use strict';

// The steps a job goes through, shown in the processing message as they happen.
//
// A command that takes twenty seconds used to show one line — "Processing with X" — and
// then a result, so a job that was working and a job that was stuck looked the same. This
// keeps the same message and edits it: each step is marked as it is reached, so the reader
// can see where the job is. Nothing here claims a step the tool did not take: a tool's list
// is its own, and a step is only marked done once the code that does that work called it.
const { card, cardMessage, measureV2, fitV2 } = require('./card');
const { icon } = require('./icons');

// The environment logger (`.dump`, `.snv`, `.exfenv`) is a pipeline with named phases, and
// these are its names rather than a nicer-sounding invention.
const ENV_LOGGER_STAGES = [
  'Starting sandbox',
  'Hooking environment',
  'Executing script',
  'Capturing dumped output',
  'Cleaning dumped output',
  'Verifying reconstructed source',
  'Preparing download',
];

const TOOL_STAGES = {
  dump: ENV_LOGGER_STAGES,
  snv: ENV_LOGGER_STAGES,
  exfenv: ENV_LOGGER_STAGES,
  goofyenv: ['Running the engine', 'Clean Result', 'Verifying the result', 'Preparing download'],
  hook: ['Reading input', 'Sealing the hook block', 'Preparing download'],
  flc: ['Reading wrapper', 'Tracing fetch sites', 'Lifting the branches', 'Verifying lifted source', 'Preparing download'],
};

// Every other command runs the file through one engine and hands the result back, and
// these are the three phases that actually happen for it. `Reading input` is deliberately
// not here: the file is read inside the tool, so a card would be claiming a step nothing
// reported.
const DEFAULT_STAGES = ['Running the engine', 'Verifying the result', 'Preparing download'];

function stagesFor(toolKey) {
  return TOOL_STAGES[String(toolKey || '')] || DEFAULT_STAGES;
}

/**
 * One line per step, in the order the job reaches them.
 *
 * The marks are the server's own emojis (`done`, `busy`, `empty`); when the pack does not
 * cover a slot the line is still readable, because the step's state is in the text as well.
 */
function stageLines(toolKey, current) {
  const stages = stagesFor(toolKey);
  const at = typeof current === 'string' ? stages.indexOf(current) : Number(current);
  const reached = Number.isFinite(at) && at >= 0 ? at : -1;
  return stages.map((name, index) => {
    const state = index < reached ? 'done' : index === reached ? 'now' : 'later';
    if (state === 'done') {
      const mark = icon('done');
      return mark ? `${mark} ~~${name}~~` : `${name} — done`;
    }
    if (state === 'now') {
      const mark = icon('busy');
      return mark ? `${mark} **${name}**` : `**${name}** — running`;
    }
    const mark = icon('empty');
    return mark ? `${mark} ${name}` : name;
  });
}

/**
 * The processing card, with the pipeline in it.
 *
 * @param {object} options
 * @param {string} options.engine the engine label shown to the user
 * @param {string} options.filename the submitted file
 * @param {string} options.toolKey which pipeline this is
 * @param {string|number} [options.stage] the step being worked on
 * @param {(key: string, vars?: object) => string} options.t
 */
function renderProgress({ engine, filename, toolKey, stage, t }) {
  const stages = stagesFor(toolKey);
  const current = typeof stage === 'number' ? stage : stages.indexOf(String(stage || ''));
  const title = current >= 0 && stages[current] ? stages[current] : t('status_received', 'en');
  const lines = stageLines(toolKey, current);
  const container = card({
    title,
    tone: 'busy',
    facts: [
      `• **${t('card_row_engine', 'en')}** ${engine}`,
      `• **${t('card_row_file', 'en')}** \`${filename}\``,
    ],
    blocks: [`**Steps**\n${lines.join('\n')}`],
  });
  // The same V2 payload the rest of the bot sends: an edit without the flag is rejected
  // by Discord, and a rejected edit here would look like a stuck job.
  const payload = cardMessage([container]);
  const measured = measureV2(payload.components);
  if (measured.text > 4000 || measured.nodes > 40) {
    if (fitV2(payload.components) === null) return null;
  }
  return payload;
}

/**
 * Edit one status message through the pipeline.
 *
 * Discord rate-limits edits per message, and a job's phases can be closer together than a
 * second, so a step is only drawn when it is new and at least `minIntervalMs` has passed —
 * except the first and the last, which are always drawn. A failure to edit is not a failure
 * of the job: the result message is what the user keeps.
 */
function createStageReporter({
  status, engine, filename, toolKey, t, minIntervalMs = 900, now = () => Date.now(), onError = () => {},
} = {}) {
  const stages = stagesFor(toolKey);
  let lastAt = 0;
  let lastStage = null;
  let queued = null;
  let timer = null;
  let stopped = false;

  async function draw(stage) {
    if (stopped || !status || typeof status.edit !== 'function' || status.editable === false) return;
    const payload = renderProgress({ engine, filename, toolKey, stage, t });
    if (!payload) return;
    lastAt = now();
    lastStage = stage;
    try {
      await status.edit(payload);
    } catch (error) {
      onError(error);
    }
  }

  // Discord rate-limits edits per message, and a job's phases can be closer together
  // than a second. A step that arrives too soon is not dropped: the latest one is drawn
  // when the interval is over, so the message always ends up on the step being worked on
  // instead of on whichever step happened to win a race.
  function schedule() {
    if (timer || !queued) return;
    const wait = Math.max(0, minIntervalMs - (now() - lastAt));
    timer = setTimeout(() => {
      timer = null;
      const next = queued;
      queued = null;
      if (next) void draw(next);
    }, wait);
    timer.unref?.();
  }

  return {
    /** Mark a step as the one being worked on. Unknown names are ignored, not invented. */
    stage(name) {
      if (stopped || !stages.includes(name) || name === lastStage) return Promise.resolve();
      const isLast = stages.indexOf(name) === stages.length - 1;
      if (isLast || !lastAt || now() - lastAt >= minIntervalMs) {
        queued = null;
        return draw(name);
      }
      queued = name;
      schedule();
      return Promise.resolve();
    },
    /** The pipeline is finished; the next message is the result. */
    stop() {
      stopped = true;
      queued = null;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    get current() { return lastStage; },
  };
}

module.exports = {
  ENV_LOGGER_STAGES, TOOL_STAGES, DEFAULT_STAGES,
  stagesFor, stageLines, renderProgress, createStageReporter,
};
