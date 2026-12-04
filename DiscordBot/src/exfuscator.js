'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {runProcess} = require('./process-runner');
const MAX_INPUT = 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;
const BANNER = '-- EXPERIMENTAL PARTIAL LIFT. NOT ORIGINAL SOURCE OR VERIFIED EQUIVALENT.\n';
const STOP = 'error("UNRESOLVED: runtime guards and environment have not been recovered")\n';
const READING_BANNER = '-- READING AID ONLY; EQUIVALENCE NOT PROVEN.\n'
  + '-- Not original source; guards, captures and effects can be unresolved.\n'
  + '-- Safety barrier follows; do not execute unknown input or output.\n';
const LIFT2_BANNER = '-- reading aid, equivalence not proven\n';
const PREFIX_BANNER = '-- Source reconstruction unavailable; this is an incomplete conditional prefix.\n'
  + '-- Not original source; wrapper, environment, and effects are unverified.\n';
const PREFIX_FUNCTIONS = [
  'local function __exf_reconstructed_prefix(environment)\n',
  'local function __exf_reconstructed_prefix(environment, resolve_global)\n',
];

function hasLifterPrototype(text) {
  return /\bprototype_\d+\s*=\s*function\b/.test(text);
}

function hasRequiredPartialLiftNotices(text) {
  return typeof text === 'string' && text.startsWith(BANNER) && text.includes(STOP);
}

// Build a single guarded inspection file only when the trusted reconstruction
// report and output agree. Any invalid metadata or oversized result leaves the
// original partial lift unchanged. No content here is interpreted as Lua.
function combinePartialPrefix(candidate, sourceText, report, locationValid, maxOutput) {
  const prefix = report?.partial_prefix;
  if (!locationValid || report?.status !== 'unavailable' || prefix?.complete !== false ||
      prefix.prototype !== 0 || !Number.isSafeInteger(prefix.stopped_before) || prefix.stopped_before < 1 ||
      !Number.isSafeInteger(report.prototypes?.[0]?.instructions) ||
      prefix.stopped_before > report.prototypes[0].instructions || prefix.source !== sourceText ||
      typeof sourceText !== 'string' || sourceText.includes('\0') ||
      !PREFIX_FUNCTIONS.some(signature => sourceText.startsWith(PREFIX_BANNER + STOP + signature + '    error("UNRESOLVED: incomplete source prefix; do not execute")\n')) ||
      !hasRequiredPartialLiftNotices(candidate) || !Number.isSafeInteger(maxOutput) || maxOutput < 1) return null;
  const preview=sourceText.slice((PREFIX_BANNER + STOP).length);
  const combined=candidate.replace(STOP, STOP + '\n-- INCOMPLETE CONDITIONAL PREFIX; DO NOT EXECUTE.\n'
    + preview + '\n-- ORIGINAL PARTIAL LIFT FOLLOWS; UNRESOLVED OPERATIONS ARE NOT NO-OPS.\n');
  return Buffer.byteLength(combined, 'utf8') <= maxOutput ? Buffer.from(combined, 'utf8') : null;
}

async function runExfuscator(inputPath, outputPath, options = {}) {
  if (path.resolve(inputPath) === path.resolve(outputPath)) throw Object.assign(new Error('Input and output must differ.'), {code:'EXF_FAILED'});
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const engine = path.join(root, 'ExFuscator');
  const deps = process.env.EXFUSCATOR_DEPS || process.env.GOOFY_DEPS || path.join(root, 'GoofyScrator', '.bot-deps');
  const sandbox = path.join(__dirname, 'exfuscator-sandbox.py');
  const files = ['bot_dispatch.py', 'decompile.py', 'decompiler.py', 'source_reconstruction.py', 'reading_ast.py', 'cleanup.py', 'structure.py', 'semantic.py', 'analysis_v3.py', 'strip_comments.py', 'exfuscator.py', 'discover.py', 'exvm_transport.py', 'transport.py', 'vm_decode.py', 'vm_constants.py', 'vm_instructions.py', 'guarded_handler.py', 'wrapper_profile.py'];
  const flags = options.exfFlags || [];
  if (!Array.isArray(flags) || flags.length > 20 || flags.some(flag => typeof flag !== 'string' || flag.length > 256)) {
    throw Object.assign(new Error('Invalid ExFuscator cleanup options.'), {code:'EXF_FAILED'});
  }
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/python3.11') || !fs.existsSync(sandbox)
      || !fs.existsSync(path.join(__dirname, 'goofy-sandbox.py'))
      || files.some(name => !fs.existsSync(path.join(engine, name)))
      || ['luaparser', 'antlr4', 'multimethod'].some(name => !fs.existsSync(path.join(deps, name)))
      || !fs.existsSync(path.join(root, 'GoofyScrator', 'lua_parse.py'))) {
    throw Object.assign(new Error('ExFuscator analyzer or sandbox dependencies unavailable.'), {code:'EXF_UNAVAILABLE'});
  }
  const work = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'exfuscator-job-'));
  try {
    const inputStat = await fs.promises.lstat(inputPath);
    if (!inputStat.isFile() || !inputStat.size || inputStat.size > MAX_INPUT) throw Object.assign(new Error('Invalid input.'), {code:'EXF_FAILED'});
    const input = await fs.promises.readFile(inputPath);
    if (!input.length || input.length > MAX_INPUT || input.includes(0)) throw Object.assign(new Error('Invalid input.'), {code:'EXF_FAILED'});
    await fs.promises.mkdir(path.join(work, 'ExFuscator'));
    await fs.promises.mkdir(path.join(work, 'GoofyScrator'));
    await fs.promises.mkdir(path.join(work, 'deps'));
    await fs.promises.mkdir(path.join(work, 'tmp'));
    for (const name of files) await fs.promises.copyFile(path.join(engine, name), path.join(work, 'ExFuscator', name));
    await fs.promises.copyFile(path.join(root, 'GoofyScrator', 'lua_parse.py'), path.join(work, 'GoofyScrator', 'lua_parse.py'));
    for (const name of ['luaparser', 'antlr4', 'multimethod']) {
      await fs.promises.cp(path.join(deps, name), path.join(work, 'deps', name), {recursive:true, filter: src => !src.includes('__pycache__')});
    }
    await fs.promises.writeFile(path.join(work, 'input.lua'), input, {mode:0o600, flag:'wx'});
    let result;
    try {
      result = await runProcess('/usr/bin/python3.11', [sandbox, work, '--unconfined', ...flags], {
        cwd:work, env:{PATH:'/usr/bin:/bin', LANG:'C.UTF-8', PYTHONNOUSERSITE:'1', PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.min(options.timeoutMs || 90000, 90000), maxOutputBytes:65536,
      });
    } catch (cause) {
      if (cause.code === 'ETIMEDOUT' || cause.code === 'OUTPUT_LIMIT') throw cause;
      const code = /EXF_SANDBOX_UNAVAILABLE/.test(cause.stderr || '') || ['ENOENT', 'EACCES'].includes(cause.code)
        ? 'EXF_UNAVAILABLE' : /(?:Cleanup failed: unsupported format:|Analysis failed:|unsupported format:)/.test(cause.stderr || '') ? 'EXF_UNSUPPORTED' : 'EXF_FAILED';
      throw Object.assign(new Error(code === 'EXF_UNSUPPORTED' ? 'unsupported format: expected a supported ExFuscator VM or partial lift' : 'ExFuscator cleanup failed.'), {code, cause});
    }
    if (!/EXF_ENGINE_READY/.test(result.stderr)) throw Object.assign(new Error('ExFuscator engine did not initialize.'), {code:'EXF_UNAVAILABLE'});
    const produced = path.join(work, 'result.lua');
    const stat = await fs.promises.lstat(produced);
    const maxOutput = Math.min(options.maxOutputBytes || MAX_OUTPUT, MAX_OUTPUT);
    if (!stat.isFile() || !stat.size || stat.size > maxOutput) throw Object.assign(new Error('Invalid output.'), {code:'EXF_FAILED'});
    const raw = await fs.promises.readFile(produced);
    const text = new TextDecoder('utf-8', {fatal:true}).decode(raw);
    const mode = /^EXF_INPUT=(vm|partial)$/m.exec(String(result.stdout || ''))?.[1];
    if (!mode || !hasLifterPrototype(text)) {
      throw Object.assign(new Error('unsupported format: expected a supported ExFuscator VM or partial lift'), {code:'EXF_UNSUPPORTED'});
    }
    if (mode === 'vm' && !hasRequiredPartialLiftNotices(text)) {
      throw Object.assign(new Error('Missing partial-output safety notices.'), {code:'EXF_FAILED'});
    }
    const body = text.startsWith(BANNER) ? text.slice(BANNER.length) : text;
    // Partial-lift cleanup can remove the old barrier. Always add our own;
    // retain a VM lifter's already validated barrier without duplicating it.
    let candidate = mode === 'vm' ? text : BANNER + '-- Cleanup may change behavior. Do not execute this candidate.\n'
      + (text.includes(STOP) ? '' : STOP) + body;
    if (flags.includes('--report')) {
      const report = result.stderr.split('\n').filter(line => line && line !== 'EXF_ENGINE_READY');
      candidate += '\n-- Cleanup report (verification not run):\n' + report.map(line => '-- ' + line).join('\n') + '\n';
    }
    const data = Buffer.from(candidate, 'utf8');
    if (data.length > maxOutput) throw Object.assign(new Error('Output exceeds limit.'), {code:'OUTPUT_LIMIT'});
    await fs.promises.writeFile(outputPath, data, {mode:0o600, flag:'wx'});
    let outputSize = data.length;
    let readableCandidate;
    // Run presentation in a second process after the main result is safely
    // written. A timeout, parse failure or invalid aid never loses that result.
    try {
      const presentation = await runProcess('/usr/bin/python3.11', [sandbox, work, '--unconfined', '--reading-aid'], {
        cwd:work, env:{PATH:'/usr/bin:/bin', LANG:'C.UTF-8', PYTHONNOUSERSITE:'1', PYTHONDONTWRITEBYTECODE:'1'},
        timeoutMs:Math.min(options.timeoutMs || 90000, 15000), maxOutputBytes:65536,
      });
      if (!/EXF_ENGINE_READY/.test(presentation.stderr)) throw new Error('ExFuscator engine did not initialize.');
      const readable = path.join(work, 'result.readable.lua');
      const readableStat = await fs.promises.lstat(readable);
      if (readableStat.isFile() && readableStat.size > 0 && readableStat.size <= maxOutput) {
        const rawReadable = await fs.promises.readFile(readable);
        const readableText = new TextDecoder('utf-8', {fatal:true}).decode(rawReadable);
        if (readableText.startsWith(READING_BANNER + STOP)) {
          const readablePath = `${outputPath}.readable.lua`;
          await fs.promises.writeFile(readablePath, rawReadable, {mode:0o600, flag:'wx'});
          readableCandidate = {outputPath:readablePath};
        }
      }
    } catch { /* Optional presentation must not discard the safe candidate. */ }
    let lift2srcCandidate;
    let lift2srcFailure = false;
    // lift2src is a separate static presentation pass. It receives only the
    // already-written partial artifact and can never replace the safe output.
    if (mode === 'partial') {
      try {
        const rawStat = await fs.promises.lstat(outputPath);
        const rawText = new TextDecoder('utf-8', {fatal:true}).decode(await fs.promises.readFile(outputPath));
        if (!rawStat.isFile() || !rawStat.size || !rawText.startsWith(BANNER)) throw new Error('not a partial lift');
        const lift2Output = `${outputPath}.lift2src.lua`;
        if (path.resolve(outputPath) === path.resolve(lift2Output)) throw new Error('input/output collision');
        const lift2Root = path.join(root, 'ExFuscator');
        await runProcess(process.env.PYTHON_BIN || 'python3', ['-m', 'lift2src', outputPath, '-o', lift2Output], {
          cwd: lift2Root,
          env: { PATH: '/usr/bin:/bin', PYTHONPATH: lift2Root, LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' },
          timeoutMs: Math.min(options.timeoutMs || 90000, 15000), maxOutputBytes: 65536,
        });
        const lift2Stat = await fs.promises.lstat(lift2Output);
        if (!lift2Stat.isFile() || !lift2Stat.size || lift2Stat.size > maxOutput) throw new Error('invalid lift2src output');
        const lift2Text = new TextDecoder('utf-8', {fatal:true}).decode(await fs.promises.readFile(lift2Output));
        if (!lift2Text.startsWith(LIFT2_BANNER) || lift2Text.includes('\0')) throw new Error('invalid lift2src marker');
        lift2srcCandidate = {outputPath: lift2Output, size: lift2Stat.size};
      } catch { lift2srcFailure = true; /* Readability is optional; preserve the safe partial output. */ }
    }
    let sourceCandidate;
    // Reconstruct from the original VM, not the textual lift. The report and
    // diagnostic are retained only inside the local job; the bot sends a source
    // file only after responsible reconstruction succeeds. Partial lifts lack CFG.
    if (mode === 'vm') {
      const created = [];
      try {
        const sourceRun = await runProcess('/usr/bin/python3.11', [sandbox, work, '--unconfined', '--source-reconstruction'], {
          cwd:work, env:{PATH:'/usr/bin:/bin', LANG:'C.UTF-8', PYTHONNOUSERSITE:'1', PYTHONDONTWRITEBYTECODE:'1'},
          timeoutMs:Math.min(options.timeoutMs || 90000, 30000), maxOutputBytes:65536,
        });
        if (!/EXF_ENGINE_READY/.test(sourceRun.stderr)) throw new Error('ExFuscator engine did not initialize.');
        const source = await fs.promises.readFile(path.join(work, 'result.source.lua'));
        const report = await fs.promises.readFile(path.join(work, 'result.analysis.json'));
        if (!source.length || source.length > maxOutput || !report.length || report.length > maxOutput) throw new Error('Invalid source or report.');
        const parsed = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(report));
        const sourceText = new TextDecoder('utf-8', {fatal:true}).decode(source);
        if (!['partial_model_reconstructed', 'unavailable'].includes(parsed.status) || parsed.schema !== 'exfuscator-source-1') throw new Error('Invalid source reconstruction report.');
        const sourcePath = `${outputPath}.source.lua`, reportPath = `${outputPath}.analysis.json`;
        await fs.promises.writeFile(sourcePath, source, {mode:0o600, flag:'wx'}); created.push(sourcePath);
        await fs.promises.writeFile(reportPath, report, {mode:0o600, flag:'wx'}); created.push(reportPath);
        const failure = parsed.reconstruction_failure;
        const proto = failure?.prototype, pc = failure?.instruction;
        const locationValid = failure?.stage === 'RECONSTRUCTION'
          && Number.isSafeInteger(proto) && proto >= 0 && Array.isArray(parsed.prototypes)
          && proto < parsed.prototypes.length && parsed.prototypes[proto]?.index === proto
          && Number.isSafeInteger(pc) && pc > 0
          && Number.isSafeInteger(parsed.prototypes[proto].instructions)
          && pc <= parsed.prototypes[proto].instructions;
        let hasPrefix = false;
        // On a numeric, controlled failure, optionally place the validated
        // incomplete preview after the existing stop and before the full lift.
        // Never replace or delete the unresolved instructions in the lift.
        const combinedData = combinePartialPrefix(candidate, sourceText, parsed, locationValid, maxOutput);
        if (combinedData) {
          const tempOutput = `${outputPath}.prefix.tmp`;
          let createdTemp = false;
          try {
            await fs.promises.writeFile(tempOutput, combinedData, {mode:0o600, flag:'wx'});
            createdTemp = true;
            await fs.promises.rename(tempOutput, outputPath);
            outputSize = combinedData.length; hasPrefix = true;
          } catch { if (createdTemp) await fs.promises.rm(tempOutput, {force:true}).catch(()=>{}); }
        }
        const trialStop = parsed.hypothesis_preview?.stopped_before;
        const hypothesisPreview = hasPrefix && Number.isSafeInteger(trialStop) && trialStop > 0 &&
          Number.isSafeInteger(parsed.prototypes?.[0]?.instructions) && trialStop <= parsed.prototypes[0].instructions &&
          Array.isArray(parsed.hypothesis_preview?.assumptions) && parsed.hypothesis_preview.assumptions.length === 1 &&
          sourceText.includes('-- HYPOTHESIS ONLY:');
        sourceCandidate = {outputPath:sourcePath, reportPath, status:parsed.status,
          ...(hypothesisPreview ? {hypothesisStop:trialStop} : {}),
          ...(parsed.wrapper_result?.classification === 'discarded-call-results' ? {wrapperDiscardsResults:true} : {}),
          ...(hasPrefix ? {hasPrefix:true} : {}),
          ...(parsed.status === 'unavailable' && locationValid
            ? {fallback:{stage:'RECONSTRUCTION', prototype:proto, instruction:pc}} : {})};
      } catch { for (const file of created) await fs.promises.unlink(file).catch(()=>{}); }
    }
    if (mode === 'vm' && sourceCandidate?.status !== 'partial_model_reconstructed' && !sourceCandidate?.fallback) {
      // Timeouts, validation errors, missing reports and unknown locations do
      // not qualify as CannotReconstruct and must not expose a fallback.
      throw Object.assign(new Error('Source reconstruction unavailable.'), {code:'EXF_RECONSTRUCTION_UNAVAILABLE'});
    }
    const cleanupStatus = /^CLEANUP_STATUS=(applied|failed)(?:;REASON=([^\r\n]*))?$/m.exec(String(result.stdout || ''));
    return {stdout:'', stderr:'', size:outputSize, provider:'local', syntax:'lua52',
            partialAnalysis:true, partialKind:'exfuscator-candidate', outputPath,
            ...(mode === 'partial' ? {exfInputKind:'partial'} : {}),
            ...(sourceCandidate ? {exfSourceCandidate:sourceCandidate} : {}),
            ...(readableCandidate ? {exfReadableCandidate:readableCandidate} : {}),
            ...(lift2srcCandidate ? {exfLift2srcCandidate:lift2srcCandidate} : {}),
            ...(lift2srcFailure ? {exfLift2srcFailure:true} : {}),
            cleanupApplied: cleanupStatus?.[1] === 'applied',
            ...(cleanupStatus?.[1] === 'failed' ? {cleanupFailed:true, cleanupError: cleanupStatus[2] || 'unknown'} : {})};
  } catch (error) {
    if (!error.code || error.code === 'ENOENT' || error.code === 'EEXIST') {
      throw Object.assign(new Error('ExFuscator analysis failed or produced no valid output.'), {code:'EXF_FAILED', cause:error});
    }
    throw error;
  } finally {
    await fs.promises.rm(work, {recursive:true, force:true}).catch(()=>{});
  }
}

module.exports = {runExfuscator, hasLifterPrototype, hasRequiredPartialLiftNotices, combinePartialPrefix};
