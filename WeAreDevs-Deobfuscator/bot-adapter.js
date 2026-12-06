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
  // Never overwrite the submitted source or a previous result on failure.
  await fs.promises.writeFile(outputPath, result.code, { encoding: 'latin1', mode: 0o600, flag: 'wx' });
  // Only fixed review codes cross into Discord; warnings can contain user code.
  const warnings = result.warnings;
  const codes = !Array.isArray(warnings) ? ['unavailable'] : warnings.length
    ? [...new Set(warnings.map(w => String(w?.message || '').startsWith('step failed:') ? 'step-failed' : 'warning'))]
    : ['ok'];
  process.stdout.write(`WRD_REVIEW_V1:${codes.join(',')}\n`);
}

main().catch(() => {
  // Parser errors may include untrusted source and paths; report only a fixed message.
  process.stderr.write('WeAreDevs deobfuscation failed.\n');
  process.exitCode = 1;
});
