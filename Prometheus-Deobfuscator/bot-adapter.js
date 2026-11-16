'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { deobfuscate } = require('./main');

async function main(argv) {
  const [, , inputArg, outputArg] = argv;
  if (!inputArg || !outputArg) throw new Error('expected input and output paths');
  const inputPath = path.resolve(inputArg);
  const outputPath = path.resolve(outputArg);
  const inputStat = await fs.promises.stat(inputPath);
  if (!inputStat.isFile() || inputStat.size === 0 || inputStat.size > 8 * 1024 * 1024) {
    throw new Error('input is empty or exceeds the 8 MiB limit');
  }
  await deobfuscate(inputPath, outputPath, { disableInlining: true });
  const outputStat = await fs.promises.stat(outputPath);
  if (!outputStat.isFile() || outputStat.size === 0 || outputStat.size > 8 * 1024 * 1024) {
    throw new Error('output is empty or exceeds the 8 MiB limit');
  }
}

main(process.argv).catch((error) => {
  process.stderr.write(`Prometheus deobfuscation failed: ${String(error?.message || 'unsupported input').replace(/[\r\n]+/g, ' ').slice(0, 300)}\n`);
  process.exitCode = 1;
});
