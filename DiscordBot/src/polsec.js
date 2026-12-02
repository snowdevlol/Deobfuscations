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

const MAX_INPUT_BYTES = 4 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const DEFAULT_WALL_MS = 20000;
const MAX_WALL_MS = 45000;
const DEFAULT_BUDGET_STEPS = 200000;
const MAX_BUDGET_STEPS = 2000000;
const MAX_LITERALS = 400;
const MAX_LITERAL_TEXT = 32 * 1024;
const PRELUDE = path.join(__dirname, 'polsec-prelude.luau');
const WORKER = path.join(__dirname, 'polsec-worker.js');

const fail = (code, message) => Object.assign(new Error(message || code), { code });

const HEADER = [
  '-- Polsec / Fulcrum recovery report',
  '-- Produced by: .flc (Arena)',
  '-- Method: the input was executed in a simulated Luau state with a bounded loop',
  '--         budget; literals, environment reads, dynamic loads and host calls were',
  '--         recorded as the protection built them.',
  '-- Not original source. The VM is not devirtualised, and a licence gate stops a',
  '-- protected body before it is ever decoded.',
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

function luaString(value) {
  const text = String(value);
  let out = '"';
  for (const character of text) {
    const code = character.codePointAt(0);
    if (character === '"') out += '\\"';
    else if (character === '\\') out += '\\\\';
    else if (character === '\n') out += '\\n';
    else if (character === '\r') out += '\\r';
    else if (character === '\t') out += '\\t';
    else if (code < 0x20 || code === 0x7f) out += '\\' + String(code).padStart(3, '0');
    else out += character;
  }
  return out + '"';
}

function luaValue(value, depth = 0) {
  if (value === null || value === undefined) return 'nil';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    if (!value.length) return '{}';
    return '{ ' + value.map(item => luaValue(item, depth)).join(', ') + ' }';
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    if (!entries.length) return '{}';
    const pad = ' '.repeat((depth + 1) * 2);
    const close = ' '.repeat(depth * 2);
    return '{\n' + entries.map(([key, item]) => `${pad}${key} = ${luaValue(item, depth + 1)}`)
      .join(',\n') + '\n' + close + '}';
  }
  return luaString(value);
}

// A decoded literal is a piece of text the protection itself produced. Identical
// pieces are merged, the longest is kept as the notice when it reads like one,
// and each entry keeps how it was built so the report is checkable.
function collapseLiterals(events) {
  const seen = new Set();
  const literals = [];
  for (const [kind, text] of events) {
    if (!['char', 'concat', 'rep', 'load'].includes(kind)) continue;
    if (!text) continue;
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

function buildReport({ analysis, events, run, budgetSteps, wallMs }) {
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
  const hostNames = byKind('game').concat(byKind('gameMember')).slice(0, 100);
  const bodySeen = dynamicLoads.length > 0 || network.length > 0 || strings.some(text => text.length > 4096);

  const status = run.ok ? 'complete'
    : /POLSEC_LOOP_BUDGET/.test(String(run.error || '')) ? 'budget'
      : run.timedOut ? 'timeout'
        : 'error';

  const gate = {
    required: Boolean(notice || subscription || digest),
    notice,
    subscription,
    digest,
    needsRuntime: strings.some(value => /^(?:getgenv|IsLoaded|Loaded|Wait)$/.test(value)),
  };

  return {
    kind: 'polsec-recovery',
    engine: 'Fulcrum (polsec.net)',
    family: 'Polsec',
    confidence: analysis.confidence,
    status,
    bodySeen,
    stop: {
      reason: status,
      detail: run.ok ? null : String(run.error || '').slice(0, 300),
      steps: run.steps || 0,
      budgetSteps,
      wallMs,
      loopInstrumented: run.instrumented === true,
      loopsInstrumented: run.loops || 0,
      loopsSkipped: run.skipped || 0,
      guardNote: run.guardReason || null,
      truncated: run.truncated === true,
    },
    evidence: {
      banner: analysis.evidence.includes('banner'),
      vendor: analysis.evidence.includes('vendor'),
      numericSweep: analysis.evidence.includes('numericSweep'),
      registerTriples: analysis.evidence.includes('registerTriples'),
      decoderCalls: analysis.evidence.includes('decoderCalls'),
      fenvProbe: analysis.evidence.includes('fenvProbe'),
      numericConstants: analysis.numericConstants,
      bytes: analysis.bytes,
    },
    anatomy: analysis.anatomy,
    literals: literals.length,
    strings,
    globals: byKind('getglobal'),
    setGlobals: byKind('setglobal'),
    host: hostNames,
    network,
    dynamicLoads,
    output: byKind('print').concat(byKind('warn')).slice(0, 50),
    mocks: byKind('mock').slice(0, 50),
    executor: byKind('executor'),
    gate,
    // A wrapper that builds its own refusal notice and then stops touching the
    // host is not busy: it is holding the caller in a non-yielding loop, which is
    // the behaviour the notice describes. Named as a suspicion, never as proof.
    trapSuspected: status === 'budget' && Boolean(notice) && !bodySeen,
    note: status === 'complete'
      ? 'The payload returned on its own. The literals above are what it built while running; the VM itself is not devirtualised.'
      : bodySeen
        ? 'The payload issued a dynamic load or a host request before it stopped; the recovered text is evidence of that step, not recovered source.'
        : notice
          ? 'The wrapper built its own refusal notice and then stopped calling the host. Everything it decoded is listed above; no protected body was ever decoded, so none is reported.'
          : 'The payload stopped before it decoded a body. A Polsec-wrapped file normally asks its runtime for a licence at this point, so what is recovered here is the gate itself, not the protected script.',
  };
}

// One child process per input. The wall clock belongs to the parent, so a target
// that ignores its loop budget is killed rather than trusted to stop.
function runChild(source, options) {
  const wallMs = Math.max(1000, Math.min(Number(options.timeoutMs) || DEFAULT_WALL_MS, MAX_WALL_MS));
  const budgetSteps = Math.max(1000, Math.min(Number(options.budgetSteps) || DEFAULT_BUDGET_STEPS, MAX_BUDGET_STEPS));
  return new Promise((resolve, reject) => {
    const child = fork(WORKER, [], {
      execArgv: ['--max-old-space-size=256', '--wasm-max-mem-pages=4096'],
      env: { PATH: process.env.PATH || '/usr/bin:/bin', LANG: 'C.UTF-8' },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    const events = [];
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
        for (const event of message.events) if (Array.isArray(event)) events.push(event);
        return;
      }
      if (message.type === 'done') {
        if (message.code === 'POLSEC_UNAVAILABLE') return finish(null, fail('POLSEC_UNAVAILABLE', 'Luau runtime unavailable'));
        finish({ ...message, events });
      }
    });
    child.on('error', () => finish(null, fail('POLSEC_FAILED', 'Recovery worker could not start')));
    child.on('exit', (code, signal) => {
      if (!settled) finish({ ok: false, error: `POLSEC_WORKER_EXIT:${signal || code}`, steps: 0, events });
    });
    child.send({ type: 'run', source, budgetSteps, preludePath: PRELUDE }, error => {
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

  const analysis = analyzeSource(source);
  if (analysis.confidence === 'none') throw fail('POLSEC_UNSUPPORTED', 'No Polsec or Fulcrum evidence in the input');

  const run = await runChild(source, options);
  const budgetSteps = Math.max(1000, Math.min(Number(options.budgetSteps) || DEFAULT_BUDGET_STEPS, MAX_BUDGET_STEPS));
  const wallMs = Math.max(1000, Math.min(Number(options.timeoutMs) || DEFAULT_WALL_MS, MAX_WALL_MS));
  const report = buildReport({ analysis, events: run.events || [], run, budgetSteps, wallMs });

  const body = `${HEADER}\n\nreturn ${luaValue(report)}\n`;
  const bytes = Buffer.from(body, 'utf8');
  if (bytes.length > MAX_OUTPUT_BYTES) throw fail('OUTPUT_LIMIT', 'Recovery report exceeds the output limit');
  await fs.promises.rm(outputPath, { force: true }).catch(() => {});
  await fs.promises.writeFile(outputPath, bytes, { mode: 0o600 });

  return {
    outputPath,
    size: bytes.length,
    family: 'Polsec',
    engine: 'Fulcrum',
    mode: 'recovery',
    status: report.status,
    literals: report.strings.length,
    gate: report.gate.required,
    bodySeen: report.bodySeen,
    partialAnalysis: true,
    inspectionOnly: true,
    partialKind: 'polsec-recovery',
    note: report.note,
  };
}

module.exports = { runPolsec, analyzeSource, buildReport, luaValue, HEADER, SIGNALS };
