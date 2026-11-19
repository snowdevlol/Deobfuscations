'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const SUPPORTED = new Set(['rbxlol', 'moonsecv2', 'moonsec', 'ironveil', 'hercules', 'luast', 'clyde', 'f77']);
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
