'use strict';

// Polsec / Fulcrum recovery.
//
// A Fulcrum-protected file is a VM wrapper, not a readable script: the literals
// it needs are built at run time by string.char / table.concat, and a licence
// gate can stop it before it ever reaches the body it protects. Guessing at
// those literals from the source would be fabrication, so this pass does the
// only honest thing available: it runs the payload in a disposable Luau child
// with a bounded loop budget and records what the protection actually built —
// literals, environment reads, dynamic loads, host calls, and the point it
// stopped at — then writes that evidence out as a Lua table.
//
// It is not a devirtualiser and it never claims recovered source. When the file
// is a gate and nothing more (the common case for a Polsec-wrapped script), the
// report says so through `status` and `gate` instead of inventing a body.
const fs = require('node:fs');
const path = require('node:path');
const { fork } = require('node:child_process');
const { liftDispatchPath, dispatchProbes, stateTable, rangeTrees,
  renderStaticTables } = require('./polsec-lift');
const { compileLuau } = require('./polsec-compile');
const { dryRunListing } = require('./polsec-dryrun');
const { findLinks, renderLinks } = require('./polsec-links');
const { makeReadable } = require('./polsec-readable');
const { cleanLua } = require('./polsec-clean');
const { compositionOf, describeComposition } = require('./polsec-composition');
const { buildSource } = require('./polsec-source');

const MAX_INPUT_BYTES = 4 * 1024 * 1024;
// A newer gate build lists more states than the first one did, and `--all` writes a
// line per statement: the cap is a guard against a runaway report, not a judgement
// about size, so it is well above what a real gate produces.
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const DEFAULT_WALL_MS = 20000;
const MAX_WALL_MS = 45000;
const DEFAULT_BUDGET_STEPS = 200000;
const MAX_BUDGET_STEPS = 2000000;
const MAX_LITERALS = 400;
const MAX_LITERAL_TEXT = 32 * 1024;
const PRELUDE = path.join(__dirname, 'polsec-prelude.luau');
const MAX_HOST_ANSWERS = 256;
const MAX_HOST_ANSWER_BYTES = 256 * 1024;
const MAX_HOST_TOTAL_BYTES = 2 * 1024 * 1024;
const WORKER = path.join(__dirname, 'polsec-worker.js');

const fail = (code, message) => Object.assign(new Error(message || code), { code });

// Host answers are the responses a real run received, keyed `kind key`
// (`http https://example.test/body`). They are replayed verbatim, so a body the
// wrapper only decodes after a successful request can be reached offline. A
// request with no entry stays unanswered: this pass never invents a response.
function readHostAnswers(options) {
  let answers = options.hostAnswers;
  if ((!answers || typeof answers !== 'object') && options.hostFile) {
    let text;
    try {
      text = fs.readFileSync(options.hostFile, 'utf8');
    } catch {
      throw fail('POLSEC_HOST_FILE', 'Host answers file could not be read');
    }
    try {
      answers = JSON.parse(text);
    } catch {
      throw fail('POLSEC_HOST_FILE', 'Host answers file is not JSON');
    }
  }
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return {};
  const out = {};
  let total = 0;
  let count = 0;
  for (const [key, value] of Object.entries(answers)) {
    if (typeof key !== 'string' || !key.trim() || key.length > 400) continue;
    if (typeof value !== 'string') continue;
    const bytes = Buffer.byteLength(value, 'utf8');
    if (bytes > MAX_HOST_ANSWER_BYTES) continue;
    total += bytes;
    if (total > MAX_HOST_TOTAL_BYTES) break;
    count += 1;
    if (count > MAX_HOST_ANSWERS) break;
    out[key] = value;
  }
  return out;
}

const HEADER = [
  '-- Polsec / Fulcrum executed path',
  '-- Produced by: .flc (Arena)',
  '-- Method: the input was executed in a simulated Luau state with a bounded loop',
  '--         budget; every dispatch step it took was recorded, and each step was',
  '--         resolved back to the branch in the file that produced it.',
  '-- The statements below are therefore the wrapper\'s own code, in execution',
  '-- order, printed one statement per line with pure numeric expressions folded',
  '-- an else-free chain of tests written as one condition, and a statement too',
  '-- long to read on one line continued at its own commas.',
  '-- Each step is labelled with the (s, x, h) that selected it and with the word',
  '-- J = x * divisor + h the generator produced, so every line can be checked',
  '-- against the trace. VM registers (W[...]) keep their names — they are the',
  '-- wrapper\'s state, not the original program\'s variables.',
  '-- The branch tests also ask whether a memo flag is still nil and what a',
  '-- register holds; both are read at the fetch and travel with the step, so those',
  '-- questions are answered from the trace. A conditional the trace cannot answer',
  '-- is printed with both its sides, under one comment saying so: it is never',
  '-- resolved by guessing.',
  '-- This is not the original source: the file does not contain one.',
].join('\n');

// Banners are forgeable, so a banner alone is never called proof: the structural
// signals are what distinguish a Fulcrum VM from a file that merely mentions it.
const SIGNALS = [
  { key: 'banner', weight: 45, test: source => /obfuscated by\s+Fulcrum/i.test(source.slice(0, 2048)) },
  { key: 'vendor', weight: 15, test: source => /polsec\.net/i.test(source) },
  { key: 'numericSweep', weight: 15, test: source => /for\s+[A-Za-z_]\w*\s*=\s*\d{2,},\s*-?\d+,\s*-?\d+\s+do/.test(source) },
  { key: 'registerTriples', weight: 15, test: source => /[A-Za-z_]\w*\[\d+\]\[\d+\]\[\d+\]/.test(source) },
  { key: 'decoderCalls', weight: 10, test: source => (source.match(/string\.char/g) || []).length >= 5 },
  { key: 'fenvProbe', weight: 5, test: source => /getfenv\s*\(/.test(source) },
];

function analyzeSource(source) {
  const evidence = [];
  let score = 0;
  for (const signal of SIGNALS) {
    let matched = false;
    try { matched = signal.test(source) === true; } catch { matched = false; }
    if (!matched) continue;
    evidence.push(signal.key);
    score += signal.weight;
  }
  const numericConstants = (source.match(/(?<![\w.])\d{7,}(?![\w.])/g) || []).length;
  const longestRunOfJunk = (source.match(/if\s+\d+\s*<\s*[A-Za-z_]\w*\s*then/gi) || []).length;
  // Shape only: these counts describe how the wrapper was generated, they do not
  // name an opcode. They are here so two Fulcrum builds can be told apart.
  const anatomy = {
    registerCells: new Set(source.match(/[A-Za-z_]\w*\[\d+\]\[\d+\]\[\d+\]/g) || []).size,
    localDeclarations: (source.match(/\blocal\b/g) || []).length,
    functions: (source.match(/\bfunction\b/g) || []).length,
    loops: (source.match(/\bfor\b|\bwhile\b|\brepeat\b/g) || []).length,
    branchTests: (source.match(/\bif\b/g) || []).length,
    stringCalls: (source.match(/string\.char/g) || []).length,
    concatCalls: (source.match(/table\.concat/g) || []).length,
    bitCalls: (source.match(/bit32\.\w+|bit\.\w+/g) || []).length,
    numericConstants,
    sourceLines: source.split('\n').filter(line => line.trim()).length,
  };
  // A banner plus a vendor URL is what a forged wrapper copies first, so text
  // alone can never lift the verdict above 'low'; a structural signal is what
  // separates a real Fulcrum build from a file that merely names one.
  const structural = ['numericSweep', 'registerTriples', 'decoderCalls', 'fenvProbe'].some(key => evidence.includes(key));
  const confidence = !structural ? (score > 0 ? 'low' : 'none')
    : score >= 60 ? 'high' : 'medium';
  return {
    family: 'Polsec',
    engine: 'Fulcrum',
    confidence,
    score,
    evidence,
    numericConstants,
    numericSweeps: longestRunOfJunk,
    anatomy,
    bytes: Buffer.byteLength(source, 'utf8'),
  };
}

// One line of `-- label: value`, with the value kept on one line so the file
// stays parseable as Lua no matter what the target decoded.
function commentLine(label, value) {
  const text = String(value === null || value === undefined ? '' : value)
    .replace(/[\r\n\t]+/g, ' ').replace(/--\[\[|\]\]/g, ' ').slice(0, 600);
  return `-- ${label}: ${text}`;
}

function collapseLiterals(events) {
  const seen = new Set();
  const literals = [];
  for (const [kind, text] of events) {
    if (!['char', 'concat', 'rep', 'load'].includes(kind) || !text) continue;
    const bounded = text.slice(0, MAX_LITERAL_TEXT);
    if (seen.has(bounded)) continue;
    seen.add(bounded);
    literals.push([kind, bounded]);
    if (literals.length >= MAX_LITERALS) break;
  }
  return literals;
}

function pick(strings, pattern) {
  for (const value of strings) if (pattern.test(value)) return value;
  return null;
}

// Consecutive duplicates are dropped: a wrapper that holds its caller in a loop
// repeats the same branch forever, and listing it 60,000 times would hide the
// program behind its trap.
function dispatchTriples(events) {
  const steps = [];
  let previous = null;
  for (const [kind, text] of events) {
    if (kind !== 'dispatch' || text === previous) continue;
    previous = text;
    const fields = text.split(':');
    const parts = fields.map(Number);
    // site, group, opcode, operand, the five fetch constants of the loop, and the
    // two probe records read at the fetch (memo flags, register values).
    if (fields.length === 11 && parts.slice(0, 9).every(Number.isFinite)) {
      steps.push({
        site: parts[0],
        s: parts[1],
        x: parts[2],
        h: parts[3],
        signature: [parts[4] ? 'mod' : 'div', parts[5], parts[6], parts[7], parts[8]].join(':'),
        flags: fields[9],
        cells: fields[10],
      });
    } else if (parts.length === 9 && parts.every(Number.isFinite)) {
      steps.push({ site: parts[0], s: parts[1], x: parts[2], h: parts[3], signature: parts.slice(4).join(':') });
    } else if (parts.length === 3 && parts.every(Number.isFinite)) {
      steps.push({ s: parts[0], x: parts[1], h: parts[2], signature: null });
    }
  }
  return steps;
}

// The register image arrives in pieces, because one event is capped. A piece is
// `index/total/text`; anything else is dropped, and a gap means no image rather
// than half an image.
function assembleImage(parts) {
  const pieces = new Map();
  let total = 0;
  for (const raw of parts) {
    const text = String(raw);
    const first = text.indexOf('/');
    const second = first < 0 ? -1 : text.indexOf('/', first + 1);
    if (first < 1 || second < 0) continue;
    const index = Number(text.slice(0, first));
    const count = Number(text.slice(first + 1, second));
    if (!Number.isInteger(index) || !Number.isInteger(count) || index < 1 || count < 1) continue;
    total = Math.max(total, count);
    pieces.set(index, text.slice(second + 1));
  }
  if (!pieces.size || pieces.size !== total) return null;
  let image = '';
  for (let index = 1; index <= total; index += 1) {
    const piece = pieces.get(index);
    if (piece === undefined) return null;
    image += piece;
  }
  return image;
}

// Every scalar the image holds, as `W[514][23][1] = 42`: the paths the listing
// writes are the paths the image has, so the legend can be read next to the code
// without a lookup table of its own.
function flattenCells(node, prefix, out, limit) {
  if (out.length >= limit) return;
  if (Array.isArray(node)) {
    for (let index = 0; index < node.length; index += 1) flattenCells(node[index], `${prefix}[${index + 1}]`, out, limit);
    return;
  }
  if (node && typeof node === 'object') {
    for (const [key, item] of Object.entries(node)) flattenCells(item, `${prefix}[${key}]`, out, limit);
    return;
  }
  out.push({ path: prefix, value: node });
}

function imageStats(image, options = {}) {
  if (!image) return null;
  const limit = Math.max(0, Number(options.cells) || 12);
  let tables = 0;
  let cells = 0;
  let valid = true;
  const values = [];
  try {
    const parsed = JSON.parse(image);
    for (const table of Array.isArray(parsed.tables) ? parsed.tables : []) {
      tables += 1;
      if (table && table.cells && typeof table.cells === 'object') {
        cells += Object.keys(table.cells).length;
        if (values.length < limit) flattenCells(table.cells, 'W', values, limit);
      }
    }
  } catch {
    valid = false;
  }
  return { tables, cells, bytes: Buffer.byteLength(image), valid, values };
}

function buildReport({ analysis, events, source, run, budgetSteps, wallMs, lift, triples, registers, sandbox }) {
  const literals = collapseLiterals(events);
  const strings = literals.map(([, text]) => text);
  const byKind = kind => {
    const seen = new Set();
    const out = [];
    for (const [eventKind, text] of events) {
      if (eventKind !== kind || seen.has(text)) continue;
      seen.add(text);
      out.push(text.slice(0, 400));
      if (out.length >= 200) break;
    }
    return out;
  };
  const notice = pick(strings, /whitelisting service|do(?:es)? not (?:attempt|try) to deobfuscate|terms of service/i);
  const subscription = pick(strings, /^[0-9a-f]{12,32}:[0-9a-f]{12,32}$/i);
  const digest = pick(strings, /^[0-9a-f]{48,64}$/i);
  const dynamicLoads = events.filter(([kind]) => kind === 'load').map(([, text]) => text).slice(0, 20);
  const network = byKind('http');
  const answeredHost = events.filter(([kind]) => kind === 'host-answer').map(([, text]) => text);
  const unansweredHost = events.filter(([kind]) => kind === 'host-unanswered').map(([, text]) => text);
  // A request is not a body. What counts here is text the wrapper actually took
  // in and could decode: a dynamic load carrying a payload, or a literal too long
  // to be anything but one. An unanswered request must never read as "decoded".
  const loadedBodies = dynamicLoads.filter(text => text.length > 256);
  const bodySeen = loadedBodies.length > 0 || strings.some(text => text.length > 4096);

  const status = run.ok ? 'complete'
    : /POLSEC_LOOP_BUDGET/.test(String(run.error || '')) ? 'budget'
      : run.timedOut ? 'timeout'
        : 'error';

  return {
    status,
    bodySeen,
    registers,
    sandbox,
    strings,
    literals,
    // Every link the file carries, decoded from arrays where that is where it
    // lives, plus the calls that could send it. Computed once, printed above.
    links: findLinks(source),
    notice,
    subscription,
    digest,
    dynamicLoads,
    network,
    hostAnswers: answeredHost.slice(0, 40),
    hostUnanswered: unansweredHost.slice(0, 40),
    globals: byKind('getglobal'),
    host: byKind('game').concat(byKind('gameMember')).slice(0, 40),
    output: byKind('print').concat(byKind('warn')).slice(0, 20),
    mocks: byKind('mock').slice(0, 20),
    executor: byKind('executor'),
    lift,
    steps: triples.length,
    stop: {
      reason: run.ok ? 'complete' : run.timedOut ? 'timeout' : /POLSEC_LOOP_BUDGET/.test(String(run.error || '')) ? 'loop budget' : 'error',
      detail: run.ok ? null : String(run.error || '').slice(0, 200),
      steps: run.steps || 0,
      budgetSteps,
      wallMs,
      loopInstrumented: run.instrumented === true,
      loopsInstrumented: run.loops || 0,
      dispatchSites: run.dispatchSites || 0,
      truncated: run.truncated === true,
    },
    anatomy: analysis.anatomy,
    evidence: analysis.evidence,
    confidence: analysis.confidence,
  };
}

function renderReport(report, analysis) {
  const lines = [HEADER, ''];
  lines.push(commentLine('engine', 'Fulcrum (polsec.net)'));
  lines.push(commentLine('confidence', `${report.confidence} (${report.evidence.join(', ') || 'no signal'})`));
  lines.push(commentLine('status', `${report.status}; body decoded: ${report.bodySeen ? 'yes' : 'no'}`));
  lines.push(commentLine('stop', `${report.stop.reason} after ${report.stop.steps} instrumented steps `
    + `(budget ${report.stop.budgetSteps}, wall ${report.stop.wallMs} ms, `
    + `${report.stop.loopsInstrumented} loops instrumented, ${report.stop.dispatchSites} dispatch sites traced)`
    + (report.stop.detail ? ` — ${report.stop.detail}` : '')));
  const undecided = report.lift.unresolved
    ? `${report.lift.unresolved} steps depended on state this pass does not model`
    : 'every step was decided from the trace';
  lines.push(commentLine('dispatch', `${report.steps} distinct steps after collapsing repeats; `
    + `${report.lift.sites} fetch sites; ${report.lift.states} state groups; `
    + `${report.lift.resolved} statements lifted; ${report.lift.noOp} steps selected no branch; `
    + undecided));
  lines.push(commentLine('literals', `${report.strings.length} decoded by the wrapper`));
  // Every place the file could talk to, including links it writes as numbers:
  // the caller wants all of them, not the first one a grep finds.
  for (const line of renderLinks(report.links, { limit: 20 })) lines.push(line);
  // What the path is made of, in the report's own words. A count of statements
  // reads like recovered program unless the report says which part is the wrapper.
  if (report.lift.path) {
    const composition = describeComposition(compositionOf(report.lift.path), { bodySeen: report.bodySeen });
    lines.push(commentLine('composition', composition.line.replace(/^composition: /, '')));
    lines.push(commentLine('what this is', composition.verdict));
  }
  if (report.subscription) lines.push(commentLine('gate.subscription', report.subscription));
  if (report.digest) lines.push(commentLine('gate.digest', report.digest));
  if (report.notice) lines.push(commentLine('gate.notice', report.notice));
  if (report.host.length) lines.push(commentLine('host calls', report.host.join(', ')));
  if (report.network.length) {
    lines.push(commentLine('host answers', `${report.hostAnswers.length} answered from a recording, `
      + `${report.hostUnanswered.length} unanswered`));
    for (const url of report.network.slice(0, 8)) lines.push(commentLine('http', url));
  }
  if (report.registers) {
    lines.push(commentLine('registers', report.registers.valid
      ? `${report.registers.tables} table(s), ${report.registers.cells} cells at the first host call (image ${report.registers.bytes} bytes)`
      : `image of ${report.registers.bytes} bytes could not be read back`));
    // What the image held, spelled the way the listing spells it. These are
    // values, not names: nothing here is called anything the run did not show.
    for (const cell of report.registers.values || []) {
      const text = typeof cell.value === 'string' ? JSON.stringify(cell.value.slice(0, 120)) : String(cell.value);
      lines.push(commentLine('cell', `${cell.path} = ${text}`));
    }
  }
  if (report.sandbox) lines.push(commentLine('sandbox', sandboxText(report.sandbox)));
  if (report.globals.length) lines.push(commentLine('environment reads', report.globals.join(', ')));
  if (report.output.length) lines.push(commentLine('printed', report.output.join(' | ')));
  lines.push(commentLine('anatomy', `${report.anatomy.registerCells} register cells, ${report.anatomy.loops} loops, `
    + `${report.anatomy.branchTests} branch tests, ${report.anatomy.stringCalls} string.char sites, `
    + `${report.anatomy.numericConstants} long numeric constants, ${report.anatomy.sourceLines} source lines`));
  lines.push(commentLine('note', report.hostAnswers.length
    ? 'The wrapper moved past its gate on responses replayed from a recording supplied with this run; no response was invented, and the answers are listed above so they can be checked.'
    : report.bodySeen
    ? 'A dynamic load or host request happened before the run stopped; the path below is what executed, not the loaded text.'
    : report.notice
      ? 'The wrapper built its own refusal notice and then stopped calling the host. No protected body was decoded, so the path below is the gate it ran.'
      : 'The run stopped before a body was decoded; the path below is what executed.'));
  lines.push('');
  lines.push('-- ==== executed path ====');
  lines.push(report.lift.path || '-- (no dispatch step could be resolved to a branch)');
  lines.push('-- ==== end of path ====');
  lines.push('');
  for (const [kind, text] of report.literals) {
    lines.push(commentLine(`literal (${kind})`, text));
  }
  if (!report.literals.length) lines.push('-- literal: none decoded');
  lines.push(commentLine('input bytes', analysis.bytes));
  return lines.join('\n') + '\n';
}

// One child process per input. The wall clock belongs to the parent, so a target
// that ignores its loop budget is killed rather than trusted to stop.
// The compiler's verdict is a comment like every other header line, so it goes
// with them — right under the anatomy, which is where the file stops describing
// itself and starts listing code. A comment cannot change whether the file
// compiles, which is why it is added after the check and not before it.
// A dry run reports one of three things: it finished, it stopped somewhere, or it
// never started. Each is said in its own words so a refusal cannot read like a
// pass.
function sandboxText(sandbox) {
  const steps = Number(sandbox.steps) || 0;
  if (sandbox.ran) return `the listing ran ${steps} step(s) with every name it does not define stubbed, then ended`;
  if (sandbox.error) return `the listing stopped after ${steps} step(s): ${sandbox.error}`;
  return `the listing was not run: ${sandbox.reason || 'no reason reported'}`;
}

function addCommentAfter(anchor, body, line) {
  const lines = body.split('\n');
  const at = lines.findIndex(text => text.startsWith(anchor));
  if (at < 0) return `${line}\n${body}`;
  lines.splice(at + 1, 0, line);
  return lines.join('\n');
}

function addLuauLine(body, luau) {
  const line = luau.ok
    ? '-- luau: the compiler accepts this listing as Luau'
    : `-- luau: ${luau.count} compile error(s): ${luau.errors.slice(0, 3).join(' | ')}`;
  const lines = body.split('\n');
  const index = lines.findIndex(text => text.startsWith('-- anatomy:'));
  if (index < 0) return `${line}\n${body}`;
  lines.splice(index + 1, 0, line);
  return lines.join('\n');
}

function runChild(source, probes, options) {
  const wallMs = Math.max(1000, Math.min(Number(options.timeoutMs) || DEFAULT_WALL_MS, MAX_WALL_MS));
  const budgetSteps = Math.max(1000, Math.min(Number(options.budgetSteps) || DEFAULT_BUDGET_STEPS, MAX_BUDGET_STEPS));
  return new Promise((resolve, reject) => {
    const child = fork(WORKER, [], {
      execArgv: ['--max-old-space-size=256', '--wasm-max-mem-pages=4096'],
      env: { PATH: process.env.PATH || '/usr/bin:/bin', LANG: 'C.UTF-8' },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const events = [];
    const images = [];
    let settled = false;
    const finish = (value, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child.connected) child.disconnect();
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      if (error) reject(error); else resolve(value);
    };
    const timer = setTimeout(() => {
      finish({ ok: false, timedOut: true, error: 'POLSEC_WALL_CLOCK', steps: 0, events });
    }, wallMs);
    child.on('message', message => {
      if (!message) return;
      if (message.type === 'events' && Array.isArray(message.events)) {
        for (const event of message.events) {
          if (!Array.isArray(event)) continue;
          // The image never enters `events`: it is data for a file, not a finding.
          if (event[0] === 'image') { images.push(event[1]); continue; }
          events.push(event);
        }
        return;
      }
      if (message.type === 'done') {
        if (message.code === 'POLSEC_UNAVAILABLE') return finish(null, fail('POLSEC_UNAVAILABLE', 'Luau runtime unavailable'));
        finish({ ...message, events, image: assembleImage(images) });
      }
    });
    child.on('error', () => finish(null, fail('POLSEC_FAILED', 'Recovery worker could not start')));
    child.on('exit', (code, signal) => {
      // A child that finished disconnects first; give a message already on the
      // wire a moment to arrive before calling the run lost.
      setTimeout(() => {
        if (!settled) finish({ ok: false, error: `POLSEC_WORKER_EXIT:${signal || code}`, steps: 0, events });
      }, 150);
    });
    child.send({ type: 'run', source, probes, budgetSteps, preludePath: PRELUDE,
      hostAnswers: options.hostAnswers || {}, image: options.image === true }, error => {
      if (error) finish(null, fail('POLSEC_FAILED', 'Recovery worker could not start'));
    });
  });
}

async function runPolsec(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw fail('POLSEC_FAILED', 'Input and output paths must differ');
  const stat = await fs.promises.lstat(inputPath).catch(() => null);
  if (!stat || !stat.isFile()) throw fail('POLSEC_UNSUPPORTED', 'Input is not a file');
  if (!stat.size) throw fail('POLSEC_UNSUPPORTED', 'Input is empty');
  if (stat.size > MAX_INPUT_BYTES) throw fail('INPUT_LIMIT', 'Input exceeds the size limit');
  const buffer = await fs.promises.readFile(inputPath);
  if (buffer.includes(0)) throw fail('POLSEC_UNSUPPORTED', 'Input is binary, not Lua text');
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { throw fail('POLSEC_UNSUPPORTED', 'Input is not valid UTF-8'); }

  const stage = (name) => { try { options.onStage?.(name); } catch {} };
  stage('Reading wrapper');
  const analysis = analyzeSource(source);
  if (analysis.confidence === 'none') throw fail('POLSEC_UNSUPPORTED', 'No Polsec or Fulcrum evidence in the input');

  const budgetSteps = Math.max(1000, Math.min(Number(options.budgetSteps) || DEFAULT_BUDGET_STEPS, MAX_BUDGET_STEPS));
  const wallMs = Math.max(1000, Math.min(Number(options.timeoutMs) || DEFAULT_WALL_MS, MAX_WALL_MS));
  // The probe scan is the same parse the lift needs, so it is done once here and
  // sent to the worker; the child then instruments without parsing anything.
  let probes = [];
  try { probes = dispatchProbes(source); } catch { probes = []; }
  const hostAnswers = readHostAnswers(options);
  const dumpFile = typeof options.dumpFile === 'string' && options.dumpFile ? path.resolve(options.dumpFile) : '';
  stage('Tracing fetch sites');
  const run = await runChild(source, probes, {
    ...options, hostAnswers, image: Boolean(dumpFile) || options.image === true,
  });
  const registers = imageStats(run.image, { cells: 12 });
  if (dumpFile && run.image) await fs.promises.writeFile(dumpFile, run.image, { mode: 0o600 });
  const events = run.events || [];
  const triples = dispatchTriples(events);
  let lift = { path: '', steps: 0, resolved: 0, unresolved: 0, states: 0 };
  stage('Lifting the branches');
  try { lift = liftDispatchPath(source, triples); }
  catch { lift = { path: '', steps: triples.length, resolved: 0, unresolved: triples.length, states: 0, reason: 'lift-failed' }; }

  stage('Verifying lifted source');
  const report = buildReport({ analysis, events, source, run, budgetSteps, wallMs, lift, triples, registers });
  let body = renderReport(report, analysis);
  // `--all` asks for the other half of the picture. The executed path is what ran;
  // the dispatch table is what else the file has — every state block of every
  // fetch site, statically, with nothing decided inside it.
  let stateBlocks = 0;
  let rangeLeaves = 0;
  if (options.allStates === true) {
    try {
      const table = stateTable(source);
      const ranges = rangeTrees(source);
      // The contents list numbers the lines of the file the reader gets, so the
      // path above it has to be counted.
      const made = body.split('\n').length - 1;
      body += renderStaticTables(table, ranges, { offset: made });
      stateBlocks = table.blocks;
      rangeLeaves = ranges.leaves;
    } catch {
      body += '\n-- the static state table could not be built for this input\n';
    }
  }
  // Asked for, the listing is put in front of the Luau compiler, and the verdict
  // is printed with the rest of the header instead of being left to the reader.
  let luau = null;
  if (options.validate === true) {
    luau = await compileLuau(body);
    body = addLuauLine(body, luau);
  }
  // A dry run answers a different question: not "is this Luau" but "does it
  // execute". Every name it does not define is a stub and every loop is bounded,
  // so what comes back is how far it got and what it reached for.
  let sandbox = null;
  if (options.sandbox === true) {
    sandbox = await dryRunListing(body, {
      timeoutMs: Number(options.sandboxTimeoutMs) || 20000,
      budgetSteps: Number(options.sandboxSteps) || 50000,
      // The cells the image recorded start with the values the wrapper held;
      // everything else is a stub.
      image: run.image,
    });
    body = addCommentAfter('-- anatomy:', body, commentLine('sandbox', sandboxText(sandbox)));
  }
  stage('Preparing download');
  const bytes = Buffer.from(body, 'utf8');
  if (bytes.length > MAX_OUTPUT_BYTES) throw fail('OUTPUT_LIMIT', 'Recovery report exceeds the output limit');
  await fs.promises.rm(outputPath, { force: true }).catch(() => {});
  await fs.promises.writeFile(outputPath, bytes, { mode: 0o600 });

  // The record and the readable view are written side by side: the first is what
  // ran, the second is the same statements with the wrapper's bookkeeping folded
  // away, so one can be checked against the other. No second run, no invention.
  let readablePath = null;
  let readableStats = null;
  if (report.lift.path) {
    try {
      const readable = makeReadable(report.lift.path);
      readablePath = outputPath.replace(/\.lua$/i, '') + '.readable.lua';
      await fs.promises.rm(readablePath, { force: true }).catch(() => {});
      await fs.promises.writeFile(readablePath, `${readable.text}\n`, { mode: 0o600 });
      readableStats = readable.stats;
    } catch {
      readablePath = null;
      readableStats = null;
    }
  }

  // And a third file for reading rather than checking: the same statements, with
  // the comments gone, constants inlined, dead writes removed and the decoders
  // named. Built from the readable view, so the three files stay in step.
  let cleanPath = null;
  let cleanStats = null;
  if (readablePath) {
    try {
      const readable = await fs.promises.readFile(readablePath, 'utf8');
      const cleaned = cleanLua(readable);
      cleanPath = outputPath.replace(/\.lua$/i, '') + '.clean.luau';
      await fs.promises.rm(cleanPath, { force: true }).catch(() => {});
      await fs.promises.writeFile(cleanPath, cleaned.text, { mode: 0o600 });
      cleanStats = cleaned.stats;
    } catch {
      cleanPath = null;
      cleanStats = null;
    }
  }

  // A fourth file, and the only one with no machine in it: what the gate does,
  // written as plain Lua, with the strings it decoded quoted as it decoded them.
  let sourcePath = null;
  if (report.bodySeen === false || report.bodySeen === undefined) {
    try {
      const built = buildSource(report);
      sourcePath = outputPath.replace(/\.lua$/i, '') + '.source.luau';
      await fs.promises.rm(sourcePath, { force: true }).catch(() => {});
      await fs.promises.writeFile(sourcePath, built.text, { mode: 0o600 });
    } catch {
      sourcePath = null;
    }
  }

  return {
    outputPath,
    readablePath,
    readableStats,
    cleanPath,
    cleanStats,
    sourcePath,
    size: bytes.length,
    family: 'Polsec',
    engine: 'Fulcrum',
    mode: 'recovery',
    status: report.status,
    literals: report.strings.length,
    gate: Boolean(report.notice || report.subscription || report.digest),
    bodySeen: report.bodySeen,
    statements: lift.resolved,
    steps: triples.length,
    stateBlocks,
    rangeLeaves,
    registers,
    dumpPath: dumpFile && run.image ? dumpFile : null,
    luau,
    sandbox,
    unresolved: lift.unresolved,
    noOp: lift.noOp || 0,
    partialAnalysis: true,
    inspectionOnly: true,
    partialKind: 'polsec-recovery',
    note: report.bodySeen
      ? 'The executed path is listed in order; a dynamic load or host request happened before the run stopped.'
      : report.notice
        ? 'The executed path is listed in order. The wrapper built its own refusal notice and stopped calling the host, so this is the gate it ran, not a protected body.'
        : 'The executed path is listed in order; the run stopped before a body was decoded.',
  };
}

module.exports = { runPolsec, analyzeSource, buildReport, renderReport, dispatchTriples, HEADER, SIGNALS };
