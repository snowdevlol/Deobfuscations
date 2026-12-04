'use strict';
// The two MoonVeil projects vendored verbatim under MoonVeil/external/, wired in
// as a *fallback reader* — not as a second deobfuscator.
//
// Why this exists: our own MoonVeil path needs a `luau` interpreter (and, for
// 1.x, a built CLI). On a host without either, every MoonVeil upload died at
// "the runtime is unavailable" with nothing attached. Two upstream projects do
// static work with no Lua VM at all, so they can say something true about a file
// this bot cannot read:
//
//   moonveil21  Nonition/MoonveilDeobfuscator — resolves constants, reads the
//               loader, extracts prototypes/instructions/opcodes. It says of
//               itself, in its own report, `universal_decompiler: false`, and
//               refuses anything whose head is not `MoonVeil 2.1.0`.
//   axom        axom0022/moonveil-deobfuscator-byaxom — a Python pipeline with
//               a lifter per family (v1.* and 2.*), which exports a *candidate*
//               labelled "not equivalence-proven" and reports
//               `recovery_complete: false` when it is not done.
//
// The rules that follow from that:
//   * Neither result is ever called source. A candidate is delivered behind a
//     banner that says who wrote it and that it is unproven; a pure analysis is
//     delivered as comments, so the file holds no Lua that could be run.
//   * Opt-in, like the runtime engine: without MOONVEIL_EXTERNAL_ANALYSIS=1 the
//     module refuses before reading the upload (see `enabled`).
//   * Their words are passed through, their limits are repeated, and a tool that
//     is missing or the wrong version for the file is named as such instead of
//     being quietly skipped.
//   * They run as separate processes with a timeout, an output cap and their own
//     scratch directory. Nothing is imported from the vendored trees.
//
// Supported builds, measured rather than claimed — see `TOOLS[*].versions` and
// the tables in test/moonveil-external-analysis.test.js. A MoonVeil build outside
// their families is refused, not guessed at.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runMoonveilProcess } = require('../moonveil-sandbox');

// Same root every other tool module resolves (src/tools.js): the repository in a
// checkout, `/app/tools` in the image. This file sits one level deeper than
// `src/moonveil-engine.js`, so its default is three levels up, not two.
const TOOLS_ROOT = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../../..'));
const EXTERNAL = path.join(TOOLS_ROOT, 'MoonVeil', 'external');

const fail = (code, message) => Object.assign(new Error(message || code), { code });

// axom's own detector, reused here so the bot and the tool agree on what the
// file claims: MoonVeil( Obfuscator)? <version>(-beta)? inside the head.
const CLAIM_RE = /MoonVeil(?:\s+Obfuscator)?\s+(v?\d+(?:\.\d+)+(?:-beta)?)/i;

const DEFAULT_TIMEOUT_MS = 90000;
const MAX_INPUT_BYTES = 3000000;

// axom's own entry point, called with `keep_analysis=True` so `strings.json` and
// `normalized.lua` survive the run. Nothing inside the vendored tree is edited:
// this is our script importing their package.
const DRIVER = [
  'import json, sys',
  'from moonveil.core import analyze',
  'report = analyze(sys.argv[1], sys.argv[2], max_bytes=int(sys.argv[3]), keep_analysis=True)',
  'print(json.dumps(report))',
].join('\n');
const MAX_CANDIDATE_BYTES = 4 * 1024 * 1024;
const MAX_REPORT_BYTES = 2 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;

const TOOLS = {
  moonveil21: {
    id: 'moonveil21',
    label: 'MoonVeil 2.1.0 analyzer (Nonition)',
    upstream: 'Nonition/MoonveilDeobfuscator',
    commit: 'f2fcc68bae5b9cfbab92cd58a722db3eabccdf50',
    licence: 'MIT, © 2026 Moonveil Profile Toolkit contributors',
    kind: 'analysis',
    // extractor.py refuses any head that is not exactly this one.
    versions: ['2.1.0'],
    supports: version => version === '2.1.0',
    dir: path.join(EXTERNAL, 'moonveil-2.1.0'),
    licencePath: path.join(EXTERNAL, 'moonveil-2.1.0', 'LICENSE'),
  },
  axom: {
    id: 'axom',
    label: 'moonveil-deobfuscator-byaxom (axom)',
    upstream: 'axom0022/moonveil-deobfuscator-byaxom',
    commit: '518e8546d341d26e42e423e8ea4f64a46dc4405a',
    licence: 'MIT, © 2026 Axom',
    kind: 'candidate',
    // core.py branches on the detected family: `v1.*` runs the v1 lifter, `2.*`
    // the v2 lifter, anything else gets `unsupported_family`. Its own samples
    // cover v1.0.5 → 2.0.26.
    versions: ['v1.x', '2.x'],
    supports: version => /^v?1\.\d+(?:\.\d+)*(?:-beta)?$/.test(version) || /^2\.\d+(?:\.\d+)*(?:-beta)?$/.test(version),
    dir: path.join(EXTERNAL, 'axom-moonveil-deobfuscator', 'moonveil-deobfuscator'),
    // Its licence sits at the root of the upstream repository, one level above
    // the package directory the CLI is run from.
    licencePath: path.join(EXTERNAL, 'axom-moonveil-deobfuscator', 'LICENSE'),
  },
};

const ORDER = ['moonveil21', 'axom'];

function enabled(env = process.env) {
  return String(env.MOONVEIL_EXTERNAL_ANALYSIS || '').trim() === '1';
}

/**
 * Where axom's pinned dependencies live, when the host keeps them out of the
 * interpreter's own site-packages (the image does: `MOONVEIL_AXOM_PYTHONPATH`).
 * Only axom gets it, so no other Python tool in this bot inherits an import path
 * it did not ask for.
 */
function pythonPathFor(tool, env = process.env) {
  if (tool !== 'axom') return '';
  return String(env.MOONVEIL_AXOM_PYTHONPATH || '').trim();
}

function pythonFor(tool, env = process.env) {
  if (tool === 'axom') return String(env.MOONVEIL_AXOM_PYTHON || env.MOONVEIL_PYTHON || '').trim() || 'python3';
  return String(env.MOONVEIL_PYTHON || '').trim() || 'python3';
}

/** The version the upload claims, or null. Only the head is read. */
function claimedVersion(headText) {
  const hit = CLAIM_RE.exec(String(headText ?? '').slice(0, 4096));
  return hit ? hit[1] : null;
}

function supports(tool, version) {
  if (!version || !TOOLS[tool]) return false;
  return TOOLS[tool].supports(String(version));
}

/** Every tool that claims this build, in the order they are run. */
function toolsFor(version) {
  return ORDER.filter(id => supports(id, version));
}

/** A printable catalogue for status output and documentation. */
function catalogue() {
  return ORDER.map(id => ({
    id,
    label: TOOLS[id].label,
    upstream: TOOLS[id].upstream,
    kind: TOOLS[id].kind,
    versions: TOOLS[id].versions.join(', '),
    licence: TOOLS[id].licence,
  }));
}

async function head(file, bytes = 4096) {
  let handle;
  try {
    handle = await fs.promises.open(file, 'r');
    const { size } = await handle.stat();
    const buffer = Buffer.alloc(Math.min(bytes, size));
    await handle.read(buffer, 0, buffer.length, 0);
    return buffer.toString('latin1');
  } catch {
    return '';
  } finally {
    await handle?.close().catch(() => {});
  }
}

// One probe per interpreter path per process: starting Python twice to answer
// the same question is the kind of cost that shows up as a slow reply.
const probes = new Map();

function probe(python, args, options = {}) {
  const key = `${python}\u0000${options.extraEnv ? JSON.stringify(options.extraEnv) : ''}\u0000${args.join('\u0000')}`;
  if (probes.has(key)) return probes.get(key);
  const { extraEnv, ...rest } = options;
  const run = (async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'moonveil-probe-'));
    try {
      const dependencies = String(extraEnv?.PYTHONPATH || '').split(path.delimiter).filter(p => path.isAbsolute(p));
      if (path.isAbsolute(python)) dependencies.push(python);
      return await runMoonveilProcess(python, args, {
        timeoutMs: 15000, maxOutputBytes: 64 * 1024, ...rest,
        cwd: dir, jobDir: dir, readOnlyPaths: dependencies,
        env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: dir, TMPDIR: dir, LANG: 'C.UTF-8', ...extraEnv },
      });
    } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
  })().then(result => ({ ok: true, ...result }), error => ({ ok: false, error }));
  probes.set(key, run);
  return run;
}

/** The interpreter's major.minor, or null when it cannot even report itself. */
async function pythonVersion(python, pythonPath = '') {
  const said = await probe(python, ['-c', 'import sys;print("%d.%d" % sys.version_info[:2])'],
    pythonPath ? { extraEnv: { PYTHONPATH: pythonPath } } : {});
  if (!said.ok) return null;
  const hit = /^(\d+)\.(\d+)$/m.exec(String(said.stdout || '').trim());
  return hit ? { major: Number(hit[1]), minor: Number(hit[2]), text: `${hit[1]}.${hit[2]}` } : null;
}

/**
 * What can run, and what is missing. Reasons are the diagnostic: `no-python`
 * sends the operator to PATH, `missing-dependencies` to the requirement file of
 * the upstream project, `not-vendored` to the archive itself.
 */
async function availability(env = process.env, options = {}) {
  const wanted = options.tools || ORDER;
  const result = {};
  for (const id of wanted) {
    const tool = TOOLS[id];
    if (!tool) {
      result[id] = { available: false, reason: 'unknown-tool' };
      continue;
    }
    if (!fs.existsSync(tool.dir)) {
      result[id] = { available: false, reason: 'not-vendored' };
      continue;
    }
    const python = pythonFor(id, env);
    const pythonPath = pythonPathFor(id, env);
    const version = await pythonVersion(python, pythonPath);
    if (!version) {
      result[id] = { available: false, reason: 'no-python', python };
      continue;
    }
    if (version.major < 3 || (version.major === 3 && version.minor < 10)) {
      result[id] = { available: false, reason: 'python-too-old', python, version: version.text };
      continue;
    }
    if (id === 'axom') {
      // Its pipeline imports both at module load; without them every input is a
      // collection error, which is worth naming rather than echoing.
      const imported = await probe(python, ['-c', 'import luaparser, tree_sitter, tree_sitter_luau'],
        pythonPath ? { extraEnv: { PYTHONPATH: pythonPath } } : {});
      if (!imported.ok) {
        result[id] = { available: false, reason: 'missing-dependencies', python, version: version.text };
        continue;
      }
    }
    result[id] = { available: true, reason: null, python, version: version.text };
  }
  return result;
}

/** Whatever was printed that reads like a reason, one bounded line. */
function say(error) {
  const text = String(error?.stderr || '').trim() || String(error?.stdout || '').trim();
  if (!text) return null;
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const named = lines.reverse().find(line => /error|unsupported|not |cannot|expects|refus/i.test(line)) || lines[0];
  return String(named || '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || null;
}

function readCapped(file, max) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || !stat.size) return null;
    if (stat.size > max) return null;
    const data = fs.readFileSync(file);
    if (data.includes(0)) return null;
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return null;
  }
}

async function runMoonveil21(python, inputPath, scratch, timeoutMs, extraEnv = {}) {
  const output = path.join(scratch, 'analysis');
  let completed;
  try {
    completed = await runMoonveilProcess(python, ['-m', 'moonveil21', 'analyze', inputPath, '-o', output], {
      cwd: TOOLS.moonveil21.dir, engineDir: TOOLS.moonveil21.dir, jobDir: scratch, readOnlyPaths: path.isAbsolute(python) ? [python] : [], timeoutMs, maxOutputBytes: MAX_OUTPUT_BYTES,
      env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: scratch, TMPDIR: scratch, LANG: 'C.UTF-8', ...extraEnv, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' },
    });
  } catch (error) {
    // 2 is its documented "unsupported/failed" exit; anything else is a fault.
    if (error?.exitCode === 2) return { status: 'unsupported', detail: say(error) || 'the analyzer reported an unsupported layout' };
    if (error?.code === 'ETIMEDOUT') throw fail('EXT_TIMEOUT', 'The 2.1.0 analyzer did not finish in time.');
    throw fail('EXT_FAILED', say(error) || 'The 2.1.0 analyzer failed.');
  }
  // stdout is a one-line summary; report.json is the record. Both are optional
  // enough to be reported rather than trusted: no report means no result.
  let report = null;
  const raw = readCapped(path.join(output, 'report.json'), MAX_REPORT_BYTES);
  if (raw) {
    try { report = JSON.parse(raw); } catch { report = null; }
  }
  if (!report) throw fail('EXT_FAILED', 'The 2.1.0 analyzer exited 0 without a readable report.json.');
  const status = String(report.status || 'unknown');
  return {
    status: status === 'unsupported' ? 'unsupported' : 'analysis',
    detail: status === 'unsupported' ? 'the analyzed head is not a 2.1.0 layout' : null,
    report: {
      toolVersion: report.tool_version ?? null,
      inputBytes: report.input_bytes ?? null,
      header: report.obfuscator_header ?? null,
      status,
      universalDecompiler: report.universal_decompiler ?? null,
      nativeLuaVmUsed: report.native_lua_vm_used ?? null,
      programEntryInvoked: report.program_entry_invoked ?? null,
      constantsDecoded: report.constants_decoded ?? null,
      vmLoaders: report.vm_loaders ?? null,
      prototypes: report.prototype_count ?? null,
      instructionRecords: report.instruction_records ?? null,
      cleanSourceGenerated: report.clean_source_generated_automatically ?? null,
      // `decoded.partial.lua` is an intermediate with the VM still in it; its
      // presence is reported, never delivered as source.
      partialIsIntermediate: Boolean(report.clean_source_generated_automatically === false),
    },
    artifacts: fs.existsSync(output) ? fs.readdirSync(output).slice(0, 32) : [],
    candidate: null,
    warnings: [
      'Analysis bundle only: constants, VM layout, prototypes and opcode handlers.',
      'It is not decompiled source and its own report says so (universal_decompiler: false).',
    ],
    stderr: String(completed?.stderr || '').trim().slice(0, 400) || null,
  };
}

async function runAxom(python, inputPath, scratch, timeoutMs, extraEnv = {}) {
  const output = path.join(scratch, 'axom');
  fs.mkdirSync(output, { recursive: true });
  const env = { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: scratch, TMPDIR: scratch, LANG: 'C.UTF-8', ...extraEnv, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' };
  let completed;
  try {
    // Its `--_worker` entry point throws the analysis away; `keep_analysis=True`
    // keeps it. Those artifacts — the decoded calls above all — are the only
    // thing a sample that exports no candidate can offer, so the pipeline is
    // driven through its own API instead of its CLI.
    completed = await runMoonveilProcess(python, ['-c', DRIVER, inputPath, output, String(MAX_INPUT_BYTES)], {
      cwd: TOOLS.axom.dir, engineDir: TOOLS.axom.dir, jobDir: scratch, readOnlyPaths: [...String(extraEnv.PYTHONPATH || '').split(path.delimiter).filter(p => path.isAbsolute(p)), ...(path.isAbsolute(python) ? [python] : [])], timeoutMs, maxOutputBytes: MAX_OUTPUT_BYTES, env,
    });
  } catch (error) {
    if (error?.code === 'ETIMEDOUT') throw fail('EXT_TIMEOUT', 'axom did not finish in time.');
    if (error?.exitCode === 2) return { status: 'unsupported', detail: say(error) || 'axom reported no readable output' };
    throw fail('EXT_FAILED', say(error) || 'axom failed.');
  }
  const lines = String(completed?.stdout || '').trim().split(/\r?\n/).filter(Boolean);
  let report = null;
  for (let index = lines.length - 1; index >= 0 && !report; index -= 1) {
    try { report = JSON.parse(lines[index]); } catch { report = null; }
  }
  if (!report || typeof report !== 'object') throw fail('EXT_FAILED', 'axom printed no report.');
  const exported = report.deobfuscated_output || {};
  const exportedStatus = String(exported.status || 'not_exported');
  // `exported_noop` is not a recovery: it is this pipeline saying the input holds
  // no executable code, and the file it writes in that case is a fixed stub with
  // its own advert in it. Delivering that as the user's source is how a
  // deobfuscation ends up "returning" two `print` lines that were never in the
  // upload. Only a real candidate counts as one.
  const stubbed = exportedStatus === 'exported_noop';
  const produced = exportedStatus === 'exported_candidate';
  const text = produced ? readCapped(path.join(output, String(exported.filename || '')), MAX_CANDIDATE_BYTES) : null;
  const status = produced && text ? 'candidate' : (String(report.status) === 'unsupported' ? 'unsupported' : 'analysis');
  // Where the pipeline stopped is the only useful thing it can say when it
  // exports nothing: which stage ran, how many calls it decoded, what it could
  // not construct. Those numbers are passed through instead of a bare failure.
  const stage = report.vm_stage && typeof report.vm_stage === 'object' ? report.vm_stage : null;
  const decoded = readCapped(path.join(output, 'strings.json'), MAX_REPORT_BYTES);
  let strings = [];
  if (decoded) {
    try {
      const parsed = JSON.parse(decoded);
      const values = Array.isArray(parsed) ? parsed : Object.values(parsed);
      // Each entry is `{ method, expression, text, base64, length }`; `text` is
      // the decoded string, which is the part worth handing over.
      strings = values
        .map(item => (item && typeof item === 'object'
          ? (typeof item.text === 'string' ? item.text : String(item.expression ?? ''))
          : String(item ?? '')))
        .filter(item => item.length)
        .slice(0, 40)
        .map(item => item.replace(/[\u0000-\u001f\u007f]/g, char => `\\${char.charCodeAt(0)}`).slice(0, 120));
    } catch { strings = []; }
  }
  // Belt and braces: if the fixed stub is ever handed back under another status,
  // it is still not a candidate.
  const stubText = text && /brought to you by discord\.gg\/25ms/i.test(text) && /skid vm/i.test(text);
  return {
    status: stubText ? 'analysis' : status,
    detail: status === 'unsupported' ? (report.error || report.limitation || 'axom found no reader for this family').toString().slice(0, 200) : null,
    report: {
      toolVersion: report.tool_version ?? null,
      detectedVersion: report.detected_version ?? null,
      status: String(report.status || 'unknown'),
      recoveryComplete: report.recovery_complete === true,
      originalSourceRecovered: report.original_source_recovered === true,
      vmDevirtualized: report.vm_devirtualized === true,
      exportedStatus,
      noExecutableCode: stubbed,
      equivalenceProven: exported.equivalence_proven === true,
      selectedCandidate: exported.selected_candidate ?? null,
      syntaxValid: exported.syntax_valid ?? null,
      cleanup: exported.cleanup ? Object.keys(exported.cleanup).length : 0,
      wrapperFields: report.wrapper_fields_resolved ?? null,
      decoderAttempts: report.decoder_attempts ?? null,
      decoderFailures: report.decoder_failures && typeof report.decoder_failures === 'object'
        ? Object.keys(report.decoder_failures).length : null,
      decodedCalls: report.decoded_calls ?? null,
      stage: stage ? {
        status: String(stage.status || 'unknown'),
        family: stage.family ?? null,
        limitations: Array.isArray(stage.limitations) ? stage.limitations.slice(0, 3).map(item => String(item).slice(0, 160)) : [],
      } : null,
      limitation: typeof report.limitation === 'string' ? report.limitation.slice(0, 200) : null,
      error: typeof report.error === 'string' ? report.error.slice(0, 200) : null,
      strings,
    },
    artifacts: Array.isArray(report.artifacts) ? report.artifacts.slice(0, 32) : [],
    candidate: text && !stubText ? { text, filename: String(exported.filename || 'axom.deobf.txt'), complete: report.recovery_complete === true } : null,
    warnings: [
      'Third-party candidate, exported by axom: not this bot\'s output and not proved equivalent to the upload.',
      ...(Array.isArray(report.warnings) ? report.warnings.slice(0, 4).map(item => String(item).slice(0, 200)) : []),
    ],
  };
}

const RUNNERS = { moonveil21: runMoonveil21, axom: runAxom };

/**
 * Run one tool over one file. Refusals are errors with a code, because the
 * caller has to decide whether to keep going with another tool or to hand the
 * operator a reason.
 */
async function analyse(toolId, inputPath, options = {}) {
  const env = options.env || process.env;
  const tool = TOOLS[toolId];
  if (!tool) throw fail('EXT_UNKNOWN_TOOL', `${toolId} is not a vendored tool`);
  if (options.enabled === false || (options.enabled === undefined && !enabled(env))) {
    throw fail('EXT_DISABLED', 'External MoonVeil analysis is not enabled on this host.');
  }
  const version = options.version ?? claimedVersion(await head(inputPath));
  if (!supports(toolId, version)) {
    throw Object.assign(fail('EXT_UNSUPPORTED_VERSION', `${tool.upstream} does not read ${version || 'this file'}`), {
      tool: toolId, version,
    });
  }
  const state = (await availability(env, { tools: [toolId] }))[toolId];
  if (!state.available) {
    throw Object.assign(fail('EXT_UNAVAILABLE', `${tool.upstream} cannot run: ${state.reason}`), {
      tool: toolId, reason: state.reason,
    });
  }
  // Both tools run with their own directory as the working directory, so a
  // relative upload path would be resolved against the wrong tree.
  const source = path.resolve(inputPath);
  const scratch = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), `moonveil-ext-${toolId}-`));
  try {
    const stat = await fs.promises.stat(source);
    if (!stat.isFile() || !stat.size || stat.size > MAX_INPUT_BYTES) throw fail('EXT_FAILED', 'Input is empty or exceeds the analysis limit.');
    const localInput = path.join(scratch, 'input.lua');
    await fs.promises.copyFile(source, localInput);
    const pythonPath = pythonPathFor(toolId, env);
    const ran = await RUNNERS[toolId](state.python, localInput, scratch,
      Math.min(Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS, 600000),
      pythonPath ? { PYTHONPATH: pythonPath } : {});
    return { ...ran, tool: toolId, label: tool.label, upstream: tool.upstream, commit: tool.commit, licence: tool.licence, version };
  } finally {
    await fs.promises.rm(scratch, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Every tool that claims this build, run in order. A tool that cannot run is
 * reported with its reason instead of vanishing; when nothing ran at all the
 * caller gets a refusal rather than an empty success.
 */
async function advise(inputPath, options = {}) {
  const env = options.env || process.env;
  if (!enabled(env)) throw fail('EXT_DISABLED', 'External MoonVeil analysis is not enabled on this host.');
  const version = options.version ?? claimedVersion(await head(inputPath));
  const wanted = options.tools || toolsFor(version);
  if (!wanted.length) {
    throw Object.assign(fail('EXT_UNSUPPORTED_VERSION', `Neither vendored tool claims ${version || 'this file'}`), { version });
  }
  const results = [];
  const skipped = [];
  for (const id of wanted) {
    try {
      results.push(await analyse(id, inputPath, { ...options, version, env }));
    } catch (error) {
      skipped.push({ tool: id, code: error.code, detail: error.message });
    }
  }
  const ran = results.filter(item => item.status !== 'unsupported');
  if (!ran.length) {
    const reasons = skipped.map(item => `${item.tool}: ${item.detail}`).join('; ');
    throw Object.assign(fail('EXT_NO_RESULT', reasons || 'No vendored tool produced a result'), { version, skipped });
  }
  const candidate = results.find(item => item.candidate) || null;
  return {
    version,
    tools: results,
    skipped,
    candidate: candidate ? { tool: candidate.tool, ...candidate.candidate } : null,
    complete: Boolean(candidate && candidate.candidate.complete),
  };
}

// Every file this bot hands back opens with this one line (src/output-branding.js
// owns it). A delivered candidate carries it and nothing else: the tool's own
// preamble — its banner, its channel links, its per-file warnings — is removed,
// and what is left is the program.
const { BANNER: FILE_BANNER } = require('../output-branding');

/**
 * Whether every tool that ran agrees the upload holds no executable code.
 *
 * A comment-only input is not a deobfuscation problem: there is nothing in it to
 * read, and the only file the pipeline could hand back for it is its own stub.
 * The caller turns this into a refusal with a reason.
 */
function hasNoExecutableCode(advised) {
  if (!advised || advised.candidate) return false;
  // One tool saying "this parsed and there is not a single statement in it" is
  // enough: the others may have failed on the same input for their own reasons,
  // and none of them found a program either.
  return (Array.isArray(advised.tools) ? advised.tools : []).some(result => result.report?.noExecutableCode === true);
}

/**
 * Remove the comment preamble a tool writes above the program.
 *
 * Only the leading run of blank lines and comments is touched: an axom export
 * opens with a `--[[ … ]]` block advertising the tool, then the code. Comments
 * that appear *inside* the program are the program's own and are left alone.
 */
function stripPreamble(text) {
  let out = String(text ?? '').replace(/^\uFEFF/, '');
  for (;;) {
    const before = out;
    out = out.replace(/^(?:[ \t]*(?:\r\n|\n|\r))+/, '');
    out = out.replace(/^[ \t]*--\[(=*)\[[\s\S]*?\]\1\][ \t]*(?:\r\n|\n|\r)?/, '');
    out = out.replace(/^[ \t]*--[^\r\n]*(?:\r\n|\n|\r)?/, '');
    if (out === before) break;
  }
  return out;
}

/**
 * The bytes to deliver.
 *
 * Two shapes, both opening with the bot's one comment line:
 *
 *   * a candidate — the program the tool recovered, without its preamble;
 *   * an analysis bundle — comments only, because there is no program to hand
 *     over: the file then holds no Lua at all and cannot be mistaken for one.
 *
 * Attribution for the vendored tools lives where it is required and where it can
 * be checked: their own LICENSE files and the archive README. It is not stamped
 * into a user's output file.
 */
function render(advised) {
  if (advised.candidate) {
    const program = stripPreamble(advised.candidate.text).replace(/\s+$/, '');
    return `${FILE_BANNER}\n${program}\n`;
  }
  // No program came back, so the useful answer is where each stage stopped. The
  // numbers are the tools' own measurements, printed as they reported them.
  const lines = [FILE_BANNER];
  for (const result of advised.tools) {
    const report = result.report || {};
    lines.push(`-- MoonVeil ${result.version} · ${report.status ?? result.status}`);
    if (result.tool === 'moonveil21') {
      lines.push(`--   header: ${report.header ?? 'not reported'} · constants decoded: ${report.constantsDecoded ?? 'not reported'}`
        + ` · prototypes: ${report.prototypes ?? 'not reported'} · instruction records: ${report.instructionRecords ?? 'not reported'}`);
    }
    if (result.tool === 'axom') {
      const counted = [
        report.wrapperFields != null ? `wrapper fields ${report.wrapperFields}` : null,
        report.decoderAttempts != null ? `decoder attempts ${report.decoderAttempts}` : null,
        report.decoderFailures != null ? `failures ${report.decoderFailures}` : null,
        report.decodedCalls != null ? `decoded calls ${report.decodedCalls}` : null,
      ].filter(Boolean).join(' · ');
      if (counted) lines.push(`--   ${counted}`);
      if (report.stage) {
        lines.push(`--   VM stage: ${report.stage.status}${report.stage.family ? ` (${report.stage.family})` : ''}`);
        for (const limitation of report.stage.limitations) lines.push(`--     ${limitation}`);
      }
      if (report.noExecutableCode) lines.push('--   the input contains no executable code (comments or whitespace only)');
      if (report.limitation) lines.push(`--   stopped at: ${report.limitation}`);
      if (report.error) lines.push(`--   error: ${report.error}`);
      if (report.strings && report.strings.length) {
        lines.push(`--   ${report.strings.length} decoded string(s), longest first 40:`);
        for (const value of report.strings) lines.push(`--     ${value.replace(/[\r\n]+/g, ' ')}`);
      }
    }
  }
  const read = advised.builtin?.read;
  if (read && (read.instructions || read.opcodes)) {
    // Our own reader's measurement of the same file, when it got far enough to
    // take one.
    const parts = [
      read.instructions != null ? `${read.instructions} instructions` : null,
      read.tables != null ? `${read.tables} table(s)` : null,
      read.opcodes != null ? `${read.opcodes} opcodes` : null,
      read.named != null ? `${read.named} named` : null,
      read.unnamed != null ? `${read.unnamed} unnamed` : null,
    ].filter(Boolean).join(' · ');
    lines.push(`-- built-in reader: ${parts}`);
    if (read.reason) lines.push(`--   stopped at: ${String(read.reason).slice(0, 120)}`);
  }
  lines.push('--');
  lines.push('-- This file is comments only: it carries no Lua code and cannot be run.');
  return `${lines.join('\n')}\n`;
}

/** Write the rendered bytes, refusing to overwrite the upload. */
async function deliver(advised, outputPath, options = {}) {
  if (path.resolve(outputPath) === path.resolve(options.inputPath || '')) {
    throw fail('EXT_OUTPUT_CONFLICT', 'The output must not be the upload.');
  }
  const text = render(advised);
  await fs.promises.writeFile(outputPath, text, { encoding: 'utf8', mode: 0o600 });
  return { path: outputPath, bytes: Buffer.byteLength(text), candidate: Boolean(advised.candidate) };
}

module.exports = {
  TOOLS,
  ORDER,
  EXTERNAL,
  enabled,
  pythonFor,
  claimedVersion,
  supports,
  toolsFor,
  catalogue,
  availability,
  analyse,
  advise,
  render,
  hasNoExecutableCode,
  stripPreamble,
  deliver,
  claimedVersionOf: claimedVersion,
};
