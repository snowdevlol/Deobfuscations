'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { deobfuscate } = require('./src/index');

async function main() {
  const [inputPath, outputPath] = process.argv.slice(2);
  if (!inputPath || !outputPath) throw new Error('usage: bot-adapter.js <input> <output>');
  const source = await fs.promises.readFile(inputPath, 'latin1');
  const result = deobfuscate(source, { name: path.basename(inputPath) });
  if (!result || typeof result.code !== 'string' || !result.code.trim()) throw new Error('empty WeAreDevs output');
  await fs.promises.writeFile(outputPath, result.code, { encoding: 'latin1', mode: 0o600 });
}

main().catch((error) => {
  process.stderr.write(`WeAreDevs deobfuscation failed: ${String(error?.message || error).replace(/[\r\n]+/g, ' ').slice(0, 500)}\n`);
  process.exitCode = 1;
});
