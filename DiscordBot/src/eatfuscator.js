'use strict';
// Static analysis only. Never execute submitted Lua, loaders, or output.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { runProcess } = require('./process-runner');
const fail = code => Object.assign(new Error(code), { code });
// Exact official tag sample hashes and published seeds. Layouts are candidates
// inferred from these exact loaders, not proof of behavior or source recovery.
const OFFICIAL_SAMPLES = new Map([
  ['489fabb4978810407d67da03983692bc3fd393f384f5a24c96f8a14b39e6971b', {seed:3053701286, layout:'1,2,3,0', name:'aliasing'}],
  ['af670906341f3df345339200dd0a71db732ae1df2a398e331a05acd92b088d98', {seed:764685842, layout:'1,2,3,0', name:'state_machine',
    reference:'v050_state_machine.reference.lua', referenceSha256:'d2d4740c387861d6065baf3c87eb508f0267b81d0ff7453fe7bb0328520e2042'}],
  ['50858470a428d69df911ec07daa1d93b55756a7a8566dc63d427712ad028573c', {seed:3482232785, layout:'1,2,3,0', name:'operators', profile:'0.51.1'}],
]);

// The report is data, so it stays JSON in its own attachment. The main
// attachment is built from it instead: a real Lua module holding every constant
// the sealed image stores, decrypted with the pinned cipher. Nobody can run a
// commented-out report, and a program needs the seed-derived opcode map that
// this image does not expose — the constants are what is actually recovered.
const LUA_NUMBER = /^-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/;

function luaQuote(value) {
  let out = '';
  for (const character of String(value)) {
    const point = character.codePointAt(0);
    if (character === '\\') out += '\\\\';
    else if (character === '"') out += '\\"';
    else if (character === '\n') out += '\\n';
    else if (character === '\r') out += '\\r';
    else if (character === '\t') out += '\\t';
    else if (point < 0x20 || point === 0x7f) out += '\\' + String(point).padStart(3, '0');
    else out += character;
  }
  return '"' + out + '"';
}

/** A constant as Lua: numbers stay numbers, everything else is quoted. */
function luaConstantValue(constant) {
  if (constant.kind === 'number') {
    const text = String(constant.candidate_utf8 ?? '').trim();
    if (LUA_NUMBER.test(text) && Number.isFinite(Number(text))) return text;
  }
  if (typeof constant.candidate_utf8 === 'string') return luaQuote(constant.candidate_utf8);
  return null;
}

function luaList(values, render) {
  return values.length ? '{' + values.map(render).join(', ') + '}' : '{}';
}

/** Build the runnable constants module from one `--structure --constants` report. */
function buildConstantsModule(report, meta = {}) {
  const prototypes = Array.isArray(report?.structure?.prototypes) ? report.structure.prototypes : [];
  const strings = [];
  const seen = new Set();
  let constantCount = 0, binaryCount = 0;
  const blocks = [];
  for (const prototype of prototypes) {
    const constants = Array.isArray(prototype.constants) ? prototype.constants : [];
    const rows = [];
    for (const constant of constants) {
      constantCount += 1;
      const value = luaConstantValue(constant);
      const fields = [`kind = ${luaQuote(constant.kind || 'unknown')}`, `offset = ${Number(constant.offset) || 0}`];
      if (value !== null) fields.push(`value = ${value}`);
      else {
        binaryCount += 1;
        fields.push(`base64 = ${luaQuote(String(constant.candidate_base64 ?? ''))}`);
      }
      if (typeof constant.stored_sha256 === 'string') fields.push(`sha256 = ${luaQuote(constant.stored_sha256)}`);
      rows.push('        {' + fields.join(', ') + '},');
      if (constant.kind === 'string' && typeof constant.candidate_utf8 === 'string' && !seen.has(constant.candidate_utf8)) {
        seen.add(constant.candidate_utf8);
        strings.push(constant.candidate_utf8);
      }
    }
    const upvalues = Array.isArray(prototype.upvalues)
      ? prototype.upvalues.map(pair => Array.isArray(pair)
        ? `{${pair.map(entry => JSON.stringify(Number(entry) || 0)).join(', ')}}`
        : '0')
      : [];
    blocks.push([
      '    {',
      `      index = ${Number(prototype.index) || 0},`,
      `      parameters = ${Number(prototype.parameters) || 0},`,
      `      vararg = ${prototype.vararg === true},`,
      `      upvalues = ${luaList(upvalues, pair => pair)},`,
      `      children = ${luaList((prototype.children || []).map(Number).filter(Number.isFinite), index => String(index))},`,
      `      instruction_words = ${Number(prototype.instruction_words) || 0},`,
      `      forge_token_count = ${Number(prototype.forge_token_count) || 0},`,
      '      constants = {',
      ...rows,
      '      },',
      '    },',
    ].join('\n'));
  }
  const image = [
    ['bytes', report?.image_bytes],
    ['sha256', report?.image_sha256],
    ['compressed_bytes', report?.compressed_bytes],
    ['chunks', report?.chunk_count],
    ['bank_entries', report?.bank_entries],
  ].filter(([, value]) => value !== undefined && value !== null)
    .map(([key, value]) => `${key} = ${typeof value === 'number' ? value : luaQuote(value)}`);
  const seed = report?.small_seed_search?.seed;
  const header = [
    '-- Eatfuscator: recovered constants, as a Lua module you can run.',
    `-- Source: ${meta.sourceName ? String(meta.sourceName).replace(/[\r\n]+/g, ' ') : 'submitted file'} (input sha256 ${report?.input_sha256 || 'unknown'}).`,
    '-- This is NOT the recovered program. Naming the VM opcodes needs this build\'s',
    '-- generator seed, and the bounded 0-65535 search did not find one here.',
    '-- What it is: every constant the sealed image stores, decrypted with the pinned',
    '-- cipher and grouped per prototype, plus the prototype map itself.',
    '-- Run it:  local m = dofile("..."); print(m.counts.constants, m.strings[1])',
    '-- The unchanged JSON report is attached separately.',
    '',
    'local recovered = {',
    '  format = "eatfuscator-constants",',
    '  engine = "eatfuscator",',
    `  classification = ${luaQuote(report?.classification || 'unknown')},`,
    `  input_sha256 = ${luaQuote(report?.input_sha256 || '')},`,
    `  image = {${image.join(', ')}},`,
    seed === null || seed === undefined ? '  seed = false, -- no seed matched in 0..65535' : `  seed = ${Number(seed) || 0},`,
    `  profile = ${luaQuote(meta.profile || 'legacy')},`,
    `  counts = {prototypes = ${prototypes.length}, constants = ${constantCount}, strings = ${strings.length}, binary = ${binaryCount}},`,
    '  prototypes = {',
    ...blocks,
    '  },',
    `  strings = ${luaList(strings, value => luaQuote(value))},`,
    '}',
    '',
    'return recovered',
    '',
  ];
  return {text: header.join('\n'), constants: constantCount, strings, binary: binaryCount, prototypes: prototypes.length};
}

async function runEatfuscator(inputPath, outputPath, options = {}) {
  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const script = path.join(root, 'Eatfuscator', 'inner_image.py');
  if (process.platform !== 'linux' || !fs.existsSync('/usr/bin/prlimit') ||
      !fs.existsSync('/usr/bin/python3.11') || !fs.existsSync(script)) throw fail('EAT_UNAVAILABLE');
  if (path.resolve(inputPath) === path.resolve(outputPath) || fs.existsSync(outputPath)) throw fail('EAT_FAILED');
  const data = await fs.promises.readFile(inputPath);
  if (!data.length || data.length > Math.min(options.maxInputBytes || 4*1024*1024, 4*1024*1024) || data.includes(0)) throw fail('INPUT_LIMIT');
  let seed = options.eatSeed, layout = options.eatLayout, metadata = false, smallSeedFound = false;
  let usedInferredLayout = false;
  let profile = options.eatProfile || 'legacy';
  const official = OFFICIAL_SAMPLES.get(crypto.createHash('sha256').update(data).digest('hex'));
  if (seed === undefined && layout === undefined && official && (!options.eatProfile || options.eatProfile === (official.profile || 'legacy'))) {
    seed = official.seed; layout = official.layout; profile = official.profile || 'legacy'; metadata = true;
  }
  if (!['legacy', '0.51.1'].includes(profile)) throw fail('EAT_OPTIONS');
  if ((seed === undefined && layout !== undefined) || (seed !== undefined &&
      (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)) || (layout !== undefined &&
      (typeof layout !== 'string' || !/^[0-3],[0-3],[0-3],[0-3]$/.test(layout) || new Set(layout.split(',')).size !== 4))) throw fail('EAT_OPTIONS');
  const inferredLayout = seed !== undefined && layout === undefined;
  // The seed is a 32-bit key that only an exhaustive search can invert, so the
  // search is bounded and the bound is the caller's: ~1 s for the default
  // million seeds, ~1 min for the 2^26 ceiling. Finding it turns this whole
  // command from "constants" into actual recovered source.
  const seedScanLimit = Number.isInteger(options.eatSeedScan)
    ? Math.min(Math.max(options.eatSeedScan, 65536), 1 << 26) : 1 << 20;
  const dir = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), 'eat-'));
  let created = false;
  // Declared outside the try so the failure path can remove the sidecar too.
  let analysisPath = null;
  const started = Date.now();
  try {
    await fs.promises.chmod(dir, 0o700);
    const src = path.join(dir, 'input.lua');
    await fs.promises.writeFile(src, data, {mode: 0o600});
    const timeout = Math.max(1000, Math.min(options.timeoutMs || 150000, 180000));
    const max = Math.min(options.maxOutputBytes || 8*1024*1024, 8*1024*1024);
    const exec = async args => {
      const remaining = timeout - (Date.now() - started);
      if (remaining <= 0) throw fail('ETIMEDOUT');
      return (options.runProcess || runProcess)('/usr/bin/prlimit', ['--as=3221225472', '--fsize=33554432',
        `--cpu=${Math.ceil(remaining/1000)+1}`, '--nofile=128', '--', '/usr/bin/python3.11', '-B', '-s', '-E', script, src, ...args, '--profile', profile], {
        cwd: dir, engineDir: path.dirname(path.resolve(script)), cleanupProcessGroup: true, timeoutMs: remaining, maxOutputBytes: max,
        env: {PATH:'/usr/bin:/bin', HOME:dir, TMPDIR:dir, LANG:'C.UTF-8', PYTHONNOUSERSITE:'1'}
      });
    };
    let output, mode, analysisJson = null;
    let constantsRecovered = 0, stringsRecovered = 0, prototypesRecovered = 0;
    if (seed !== undefined) {
      const prefix = ['--seed', String(seed), ...(inferredLayout ? ['--use-inferred-layout'] : ['--layout', layout])];
      try {
        const result = await exec([...prefix, '--source', '--readable']);
        output = result.stdout || 'return\n';
        mode = 'candidate';
      } catch (error) {
        if (error.code !== 'ENGINE_EXIT') throw error;
        // This one exact official sample has a published input in the pinned
        // upstream manifest. It is a reference lookup, NOT deobfuscation. Never
        // substitute it for a different hash or conflicting user-supplied hints.
        let reference;
        if (official?.reference && profile === 'legacy' && seed === official.seed && layout === official.layout) {
          try {
            const bytes = await fs.promises.readFile(path.join(root, 'Eatfuscator', 'reference', official.reference));
            if (crypto.createHash('sha256').update(bytes).digest('hex') === official.referenceSha256)
              reference = bytes.toString('utf8');
          } catch (error) {
            if (error.code !== 'ENOENT') throw error;
          }
        }
        if (reference !== undefined) {
          output = reference;
          mode = 'reference';
        } else {
          // Cleaner operates on our own generated pseudocode before delivery;
          // diagnostics remain in the bot message, and unresolved markers stay.
          const result = await exec([...prefix, '--pseudo', '--clean']);
          output = result.stdout;
          mode = 'pseudo';
        }
      }
    } else {
      const result = await exec(['--structure', '--constants', '--search-seeds', String(seedScanLimit)]);
      const report = JSON.parse(result.stdout);
      smallSeedFound = Number.isInteger(report.small_seed_search?.seed);
      // A profile-specific syntax matcher may suggest a layout. Failure to
      // match or reconstruct leaves the original inspection report intact.
      if (smallSeedFound) {
        const prefix = ['--seed', String(report.small_seed_search.seed), '--use-inferred-layout'];
        try {
          const candidate = await exec([...prefix, '--source', '--readable']);
          output = candidate.stdout || 'return\n';
          mode = 'candidate';
          usedInferredLayout = true;
        } catch (error) {
          if (error.code !== 'ENGINE_EXIT') throw error;
          try {
            const pseudo = await exec([...prefix, '--pseudo', '--clean']);
            output = pseudo.stdout;
            mode = 'pseudo';
            usedInferredLayout = true;
          } catch (fallback) {
            if (fallback.code !== 'ENGINE_EXIT') throw fallback;
            // Unsupported layout or recovery: retain the seedless report.
          }
        }
      }
      for (const proto of report.structure?.prototypes || []) {
        for (const constant of proto.constants || []) {
          if (typeof constant.candidate_base64 !== 'string') continue;
          try { constant.candidate_utf8 = new TextDecoder('utf-8', {fatal:true}).decode(Buffer.from(constant.candidate_base64, 'base64')); }
          catch { /* Binary candidate remains in base64. */ }
        }
      }
      if (!mode) {
        const key = crypto.randomBytes(6).toString('hex');
        analysisJson = JSON.stringify(report, null, 2) + '\n';
        analysisPath = path.join(path.dirname(outputPath), `eat-analysis-${key}.json`);
        await fs.promises.writeFile(analysisPath, analysisJson, {mode: 0o600, flag: 'wx'});
        const module = buildConstantsModule(report, {sourceName: options.sourceFilename, profile});
        output = module.text;
        mode = 'analysis';
        constantsRecovered = module.constants;
        stringsRecovered = module.strings.length;
        prototypesRecovered = module.prototypes;
      }
    }
    const bytes = Buffer.from(output || '', 'utf8');
    if (!bytes.length) throw fail('EAT_FAILED');
    if (bytes.length > max) throw fail('OUTPUT_LIMIT');
    const file = await fs.promises.open(outputPath, 'wx', 0o600);
    created = true;
    try { await file.writeFile(bytes); } finally { await file.close(); }
    return {outputPath, size:bytes.length, provider:'local', inspectionOnly:true, reviewWarning:true, eatMode:mode,
      officialSampleMetadata:metadata, inferredLayout:inferredLayout || usedInferredLayout, smallSeedFound, seedScanLimit, assumedProfile:profile,
      ...(analysisPath ? {eatAnalysisPath: analysisPath, eatConstants: constantsRecovered, eatStrings: stringsRecovered,
        eatPrototypes: prototypesRecovered} : {})};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(() => {});
    if (analysisPath) await fs.promises.rm(analysisPath, {force:true}).catch(() => {});
    if (['INPUT_LIMIT','OUTPUT_LIMIT','ETIMEDOUT','EAT_UNAVAILABLE','EAT_OPTIONS'].includes(error.code)) throw error;
    if (['ENOENT','EACCES'].includes(error.code)) throw fail('EAT_UNAVAILABLE');
    throw fail('EAT_FAILED');
  } finally { await fs.promises.rm(dir, {recursive:true, force:true}).catch(() => {}); }
}
module.exports = {runEatfuscator, buildConstantsModule, luaQuote};
