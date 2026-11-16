'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { deobfuscate } = require('./main');
const advanced = require('./advanced/src');

async function runAdvanced(inputPath, outputPath) {
  const source = await fs.promises.readFile(inputPath, 'latin1');
  const result = advanced.deobfuscate(source, {
    name: path.basename(inputPath),
    // The bot has already classified this request as Prometheus. The
    // advanced detector is intentionally stricter, so do not reject a valid
    // sample solely because the two detectors use different heuristics.
    detect: false,
  });
  const code = String(result?.code || '');
  if (!code.trim()) throw new Error('advanced engine returned empty source');
  advanced.parse(code, { name: path.basename(outputPath) });
  await fs.promises.writeFile(outputPath, code, 'latin1');
}

async function main(argv) {
  const [, , inputArg, outputArg] = argv;
  if (!inputArg || !outputArg) throw new Error('expected input and output paths');
  const inputPath = path.resolve(inputArg);
  const outputPath = path.resolve(outputArg);
  const inputStat = await fs.promises.stat(inputPath);
  if (!inputStat.isFile() || inputStat.size === 0 || inputStat.size > 8 * 1024 * 1024) {
    throw new Error('input is empty or exceeds the 8 MiB limit');
  }
  try {
    await deobfuscate(inputPath, outputPath, { disableInlining: true });
  } catch (legacyError) {
    await fs.promises.rm(outputPath, { force: true });
    try {
      await runAdvanced(inputPath, outputPath);
    } catch (advancedError) {
      throw new Error(
        `legacy engine: ${legacyError?.message || legacyError}; ` +
        `advanced engine: ${advancedError?.message || advancedError}`,
      );
    }
  }
  const outputStat = await fs.promises.stat(outputPath);
  if (!outputStat.isFile() || outputStat.size === 0 || outputStat.size > 8 * 1024 * 1024) {
    throw new Error('output is empty or exceeds the 8 MiB limit');
  }
}

main(process.argv).catch((error) => {
  process.stderr.write(`Prometheus deobfuscation failed: ${String(error?.message || 'unsupported input').replace(/[\r\n]+/g, ' ').slice(0, 300)}\n`);
  process.exitCode = 1;
});
