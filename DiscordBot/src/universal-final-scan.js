'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const SUPPORTED = new Set(['rbxlol', 'moonsecv2', 'moonsec', 'ironveil', 'hercules', 'luast', 'clyde', 'f77']);
// WeAreDevs retains its own engine and ordinary final-scan behavior. With the
// user's explicit permission, only the separate candidate post-pass applies.
const STRINGS_SUPPORTED = new Set([...SUPPORTED, 'wearedevs']);
const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
async function finalScan(key, output, result, options = {}) {
  if (!SUPPORTED.has(key) || result.partialAnalysis) return result;
  const candidate = output + '.universal-scan.tmp';
  await fs.rm(candidate, { force: true });
  try {
    const run = await runProcess(process.execPath, ['--max-old-space-size=256', path.join(root, 'UniversalDecryptionEngine', 'worker.js'), output, candidate], {
      cwd: options.tmpDir || path.dirname(output), timeoutMs: Math.min(options.timeoutMs || 15000, 15000), maxOutputBytes: 8192,
      env: { PATH: process.env.PATH || '/usr/bin:/bin', NODE_PATH: path.resolve(__dirname, '../node_modules'), HOME: options.tmpDir || path.dirname(output) },
    });
    const report = JSON.parse(run.stdout);
    if (!['scanned', 'unsupported-syntax', 'node-limit', 'reparse-failed'].includes(report.status)
        || !Number.isSafeInteger(report.concatFolded) || report.concatFolded < 0
        || !Number.isSafeInteger(report.strings) || report.strings < 0 || typeof report.changed !== 'boolean') throw new Error('invalid report');
    if (report.changed) {
      const stat = await fs.lstat(candidate);
      if (!stat.isFile() || !stat.size || stat.size > (options.maxOutputBytes || 8 * 1024 * 1024)) throw new Error('invalid output');
      await fs.rename(candidate, output);
      result.size = stat.size;
    }
    return { ...result, universalScan: report };
  } catch {
    return { ...result, universalScan: { status: 'unavailable', encrypted: 'unknown' } };
  } finally { await fs.rm(candidate, { force: true }).catch(() => {}); }
}
module.exports = { finalScan, SUPPORTED };

// Experimental and deliberately separate from the validated engine output.
// A decompiler's broken-cache signature merely triggers the bounded attempt;
// VM matching is heuristic, and a candidate is never substituted for source.
async function recoverStringsCandidate(key, input, output, result, options = {}) {
  if (!STRINGS_SUPPORTED.has(key) || result.partialAnalysis || options.skipStringsCandidate) return result;
  const candidate = output + '.strings-candidate.txt';
  if ([input, output].some(p => path.resolve(p) === path.resolve(candidate))) return result;
  let triggered = false;
  try {
    const fh = await fs.open(output, 'r');
    let prefix;
    try { const buf = Buffer.alloc(8192), read = await fh.read(buf, 0, buf.length, 0); prefix = buf.subarray(0, read.bytesRead).toString('utf8'); }
    finally { await fh.close(); }
    // A cheap, narrow prefilter avoids parsing large unrelated VM inputs.
    // The worker independently verifies the full stub and VM patterns.
    const signature = /^\s*(?:--(?!\[)[^\n]*\n\s*)*local\s+([A-Za-z_]\w*)\s*=\s*\{\s*\}\s*local\s+[A-Za-z_]\w*\s*=\s*(?:\(\s*)?setmetatable\s*\(\s*\{\s*\}\s*,\s*\{\s*__index\s*=\s*\1\s*,\s*__metatable\s*=\s*nil/;
    if (!signature.test(prefix) || !prefix.includes('local function')) return { ...result, stringsCandidateUnavailable: true };
    triggered = true;
    // Paths are controlled by the caller's private temporary job directory.
    await fs.rm(candidate, { force: true });
    const run = await runProcess(process.execPath, ['--max-old-space-size=512', path.join(root, 'UniversalDecryptionEngine', 'recover-candidate.js'), input, output, candidate], {
      cwd: options.tmpDir || path.dirname(output), timeoutMs: Math.min(options.timeoutMs || 25000, 25000), maxOutputBytes: 8192,
      env: { PATH: process.env.PATH || '/usr/bin:/bin', NODE_PATH: path.resolve(__dirname, '../node_modules'), HOME: options.tmpDir || path.dirname(output) },
    });
    const report = JSON.parse(run.stdout);
    if (report.mode !== 'unverified-candidate' || report.encrypted !== 'unknown'
      || !Number.isSafeInteger(report.decoded) || report.decoded < 1
      || !Number.isSafeInteger(report.simplified) || report.simplified < 0 || report.simplified > report.decoded
      || !Number.isSafeInteger(report.unexaminedFunctionReferences) || report.unexaminedFunctionReferences < 0) throw new Error('invalid candidate report');
    const st = await fs.lstat(candidate);
    if (!st.isFile() || !st.size || st.size > Math.min(options.maxOutputBytes || 8 * 1024 * 1024, 8 * 1024 * 1024)) throw new Error('invalid candidate size');
    const candidateFile = await fs.open(candidate, 'r');
    let header;
    try { const buf = Buffer.alloc(90), read = await candidateFile.read(buf, 0, buf.length, 0); header = buf.subarray(0, read.bytesRead).toString('utf8'); }
    finally { await candidateFile.close(); }
    if (!header.startsWith('-- HEURISTIC RECOVERY CANDIDATE:')) throw new Error('missing candidate warning');
    return { ...result, stringsCandidate: { outputPath: candidate, size: st.size,
      decoded: report.decoded, simplified: report.simplified, unexaminedFunctionReferences: report.unexaminedFunctionReferences } };
  } catch {
    await fs.rm(candidate, { force: true }).catch(() => {});
    return triggered ? { ...result, stringsCandidateUnavailable: true } : result;
  }
}
module.exports.recoverStringsCandidate = recoverStringsCandidate;
