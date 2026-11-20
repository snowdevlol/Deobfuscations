'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runProcess } = require('./process-runner');
const { validateSource } = require('./lua-formatter');

const DEFAULT_MAX_INPUT_BYTES = 512 * 1024;
const DEFAULT_MAX_OUTPUT_BYTES = 8 * 1024 * 1024;

async function cleanGoofySource(inputPath, outputPath, options = {}) {
  const input = path.resolve(inputPath);
  const output = path.resolve(outputPath);
  if (input === output) throw Object.assign(new Error('Cleaner input and output must differ.'), { code: 'CLEANER_FAILED' });

  const root = path.resolve(process.env.TOOLS_ROOT || path.join(__dirname, '../..'));
  const script = path.join(root, 'GoofyScrator', 'lua-source-cleaner', 'decompiler.py');
  const reportPath = `${output}.report.json`;
  const callsPath = `${output}.calls.txt`;
  const maxInputBytes = Math.min(options.maxInputBytes || DEFAULT_MAX_INPUT_BYTES, DEFAULT_MAX_INPUT_BYTES);
  const maxOutputBytes = Math.min(options.maxOutputBytes || DEFAULT_MAX_OUTPUT_BYTES, DEFAULT_MAX_OUTPUT_BYTES);
  const timeoutMs = Math.max(1, Math.min(options.timeoutMs || 5000, 8000));
  const python = process.env.GOOFY_CLEANER_PYTHON || '/usr/bin/python3';

  try {
    const [inputStat, scriptStat] = await Promise.all([fs.promises.stat(input), fs.promises.stat(script)]);
    if (!inputStat.isFile() || inputStat.size === 0 || inputStat.size > maxInputBytes) {
      throw Object.assign(new Error('Goofy cleaner input is empty or exceeds its 512 KiB limit.'), { code: 'CLEANER_INPUT_LIMIT' });
    }
    if (!scriptStat.isFile()) throw Object.assign(new Error('Goofy cleaner is not installed.'), { code: 'CLEANER_UNAVAILABLE' });
    await fs.promises.mkdir(path.dirname(output), { recursive: true });
    await fs.promises.rm(output, { force: true });
    await fs.promises.rm(reportPath, { force: true });
    await fs.promises.rm(callsPath, { force: true });

    await runProcess(python, [script, input, '--output', output, '--report', reportPath,
      '--calls', callsPath, '--apply-names', '--strip-tool-notes', '--force'], {
      cwd: path.dirname(script),
      env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', PYTHONNOUSERSITE: '1', PYTHONDONTWRITEBYTECODE: '1' },
      timeoutMs,
      maxOutputBytes: 64 * 1024,
    });

    const outputStat = await fs.promises.lstat(output);
    if (!outputStat.isFile() || outputStat.size === 0 || outputStat.size > maxOutputBytes) {
      throw Object.assign(new Error('Goofy cleaner output is empty or exceeds the configured limit.'), { code: 'CLEANER_OUTPUT_LIMIT' });
    }
    const source = await fs.promises.readFile(output, 'utf8');
    const validation = await validateSource(source, {
      tmpDir: options.tmpDir,
      timeoutMs: Math.max(1, Math.min(timeoutMs, options.validationTimeoutMs || 4000)),
      maxInputBytes: maxOutputBytes,
      maxOutputBytes: 256 * 1024,
      luauCompileExecutable: options.luauCompileExecutable,
      styluaExecutable: options.styluaExecutable,
    });
    const report = JSON.parse(await fs.promises.readFile(reportPath, 'utf8'));
    return {
      outputPath: output,
      size: outputStat.size,
      syntax: validation.syntax,
      validator: validation.validator,
      appliedNames: (report.name_suggestions || []).filter(item => item.applied).length,
    };
  } catch (error) {
    await fs.promises.rm(output, { force: true }).catch(() => {});
    throw error;
  } finally {
    await Promise.all([reportPath, callsPath].map(file => fs.promises.rm(file, { force: true }).catch(() => {})));
  }
}

module.exports = { cleanGoofySource, DEFAULT_MAX_INPUT_BYTES, DEFAULT_MAX_OUTPUT_BYTES };
