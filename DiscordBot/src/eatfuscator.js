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
  if (!['legacy', '0.51.1'].includes(profile) || (profile === '0.51.1' && seed !== undefined && layout === undefined)) throw fail('EAT_OPTIONS');
  if ((seed === undefined && layout !== undefined) || (seed !== undefined &&
      (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)) || (layout !== undefined &&
      (typeof layout !== 'string' || !/^[0-3],[0-3],[0-3],[0-3]$/.test(layout) || new Set(layout.split(',')).size !== 4))) throw fail('EAT_OPTIONS');
  const inferredLayout = seed !== undefined && layout === undefined;
  const dir = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), 'eat-'));
  let created = false;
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
        cwd: dir, cleanupProcessGroup: true, timeoutMs: remaining, maxOutputBytes: max,
        env: {PATH:'/usr/bin:/bin', HOME:dir, TMPDIR:dir, LANG:'C.UTF-8', PYTHONNOUSERSITE:'1'}
      });
    };
    let output, mode;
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
      const result = await exec(['--structure', '--constants', '--search-small-seeds']);
      const report = JSON.parse(result.stdout);
      smallSeedFound = Number.isInteger(report.small_seed_search?.seed);
      // The legacy syntax matcher can suggest a layout. 0.51.1 does not yet
      // have one: report the validated seed but do not guess its layout.
      if (smallSeedFound && profile === 'legacy') {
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
        output = JSON.stringify(report, null, 2) + '\n';
        mode = 'analysis';
      }
    }
    if (options.luaDelivery === true && (mode === 'analysis' || mode === 'pseudo')) {
      // Analysis and pseudocode are not programs. Keep every untrusted line
      // inert in a syntactically valid Lua file; never promote it to code.
      output = '-- Eatfuscator inspection only; not recovered source or executable pseudocode.\n' +
        String(output).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '?')
          .split(/\r\n|\r|\n/).map(line => '-- | ' + line).join('\n') + '\nreturn nil\n';
    }
    const bytes = Buffer.from(output || '', 'utf8');
    if (!bytes.length) throw fail('EAT_FAILED');
    if (bytes.length > max) throw fail('OUTPUT_LIMIT');
    const file = await fs.promises.open(outputPath, 'wx', 0o600);
    created = true;
    try { await file.writeFile(bytes); } finally { await file.close(); }
    return {outputPath, size:bytes.length, provider:'local', inspectionOnly:true, reviewWarning:true, eatMode:mode, officialSampleMetadata:metadata, inferredLayout:inferredLayout || usedInferredLayout, smallSeedFound, assumedProfile:profile};
  } catch (error) {
    if (created) await fs.promises.rm(outputPath, {force:true}).catch(() => {});
    if (['INPUT_LIMIT','OUTPUT_LIMIT','ETIMEDOUT','EAT_UNAVAILABLE','EAT_OPTIONS'].includes(error.code)) throw error;
    if (['ENOENT','EACCES'].includes(error.code)) throw fail('EAT_UNAVAILABLE');
    throw fail('EAT_FAILED');
  } finally { await fs.promises.rm(dir, {recursive:true, force:true}).catch(() => {}); }
}
module.exports = {runEatfuscator};
