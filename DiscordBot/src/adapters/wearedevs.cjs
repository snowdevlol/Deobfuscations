'use strict';

const fs = require('node:fs');
const path = require('node:path');

function main() {
  const inputPath = process.argv[2];
  const outputPath = process.argv[3];
  if (!inputPath || !outputPath) throw new Error('missing input/output path');
  const engineDir = process.env.WEAREDEVS_ENGINE_DIR || path.resolve(__dirname, '../../../Wearedevs/engine');
  const engineEntry = path.join(engineDir, 'src', 'index.js');
  if (!fs.existsSync(engineEntry)) throw new Error('WeAreDevs engine is not installed; run Wearedevs/setup.sh');
  const { deobfuscate, NotPrometheusError } = require(engineEntry);
  const source = fs.readFileSync(inputPath, 'latin1');
  try {
    const result = deobfuscate(source, { name: path.basename(inputPath) });
    fs.writeFileSync(outputPath, result.code, 'latin1');
  } catch (error) {
    if (error instanceof NotPrometheusError) throw new Error('الملف ليس من صيغة WeAreDevs/Prometheus المدعومة.');
    throw error;
  }
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
