'use strict';

// Optional source-level reading aid. The input and output are parsed, never
// executed; this must never overwrite the ordinary Luast result.
const fs = require('node:fs/promises');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const { validateLuau } = require('./lua-formatter');

const MAX_INPUT = 512 * 1024;
const MAX_REPORT = 4 * 1024 * 1024;
const HEADER = '-- Luast source-level decompilation; control flow is partially reconstructed, behavior is unverified.\n' +
  '-- Hash folding may assume standard type, buffer and bit32 globals.\n';

async function compactLuastCandidate(input, destination, options = {}) {
  input = path.resolve(input);
  destination = path.resolve(destination);
  const tmpDir = path.resolve(options.tmpDir || path.dirname(destination));
  const deadline = Date.now() + Math.min(options.timeoutMs || 15000, 15000);
  const remaining = () => Math.max(1, deadline - Date.now());
  const tool = path.join(process.env.TOOLS_ROOT || path.resolve(__dirname, '../..'), 'Luast', 'decompiler', 'tool.py');
  const limit = Math.min(options.maxOutputBytes || 8 * 1024 * 1024, 8 * 1024 * 1024);
  let workDir;
  if (path.resolve(input) === path.resolve(destination)) return null;
  try {
    const original = await fs.lstat(input);
    if (!original.isFile() || original.size <= 0 || original.size > MAX_INPUT) return null;
    const bytes = await fs.readFile(input);
    if (!bytes.length || bytes.length > MAX_INPUT) return null;
    const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!/\bwhile\s+true\s+do\b/.test(source)) return null;
    workDir = await fs.mkdtemp(path.join(tmpDir, 'luast-readable-'));
    const candidate = path.join(workDir, 'candidate.luau');
    const report = path.join(workDir, 'report.txt');
    await runProcess(process.env.LUAST_PYTHON || process.env.PYTHON_BIN || 'python3',
      [tool, input, '-o', candidate, '--report', report, '--factor-joins'], {
        cwd: workDir, jobDir: tmpDir, engineDir: path.dirname(path.dirname(tool)), timeoutMs: remaining(), maxOutputBytes: 8192,
        env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: workDir, TMPDIR: workDir,
          LANG: 'C.UTF-8', PYTHONDONTWRITEBYTECODE: '1' },
      });
    if (Date.now() >= deadline) return null;
    const [candidateStat, reportStat] = await Promise.all([fs.lstat(candidate), fs.lstat(report)]);
    if (!candidateStat.isFile() || !candidateStat.size || candidateStat.size + Buffer.byteLength(HEADER) >= original.size
        || candidateStat.size + Buffer.byteLength(HEADER) > limit || !reportStat.isFile() || reportStat.size > MAX_REPORT) return null;
    const summary = new TextDecoder('utf-8', { fatal: true }).decode(await fs.readFile(report));
    const section = summary.split('Dispatcher CFG path checks (state-graph paths; payload control flow and branch feasibility are not counted):\n')[1];
    const hasLift = section && /^line \d+: before=\S+; after=\S+; accepted$/m.test(section);
    const hasPrunedGraph = /^Dispatcher graphs specialized; runtime loops retained:\n(?:line \d+: states=\d+; pruned\n)+/m.test(summary);
    if (!hasLift && !hasPrunedGraph) return null;
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await fs.readFile(candidate));
    if (!text.trim() || text.includes('\0')) return null;
    await validateLuau(HEADER + text, { ...options, maxInputBytes: limit, timeoutMs: remaining() });
    if (Date.now() >= deadline) return null;
    await fs.writeFile(destination, HEADER + text, { encoding: 'utf8', mode: 0o600 });
    return { outputPath: destination, size: Buffer.byteLength(HEADER + text), method: 'factored' };
  } catch {
    // The regular source and the older optional candidate remain available.
    await fs.rm(destination, { force: true }).catch(() => {});
    return null;
  } finally {
    if (workDir) await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { compactLuastCandidate, MAX_INPUT, HEADER };
