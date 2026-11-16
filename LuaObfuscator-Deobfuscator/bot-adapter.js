'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { deobf } = require('./deobf');

function main(argv) {
  const [, , inputPath, outputPath] = argv;
  if (!inputPath || !outputPath) throw new Error('expected input and output paths');
  const source = fs.readFileSync(path.resolve(inputPath), 'utf8');
  const result = deobf(source, { log: false });
  fs.writeFileSync(path.resolve(outputPath), result.reconstructed, { mode: 0o600 });
}

try {
  main(process.argv);
} catch (error) {
  process.stderr.write(`LuaObfuscator deobfuscation failed: ${String(error?.message || 'unsupported input').slice(0, 240)}\n`);
  process.exitCode = 1;
}
