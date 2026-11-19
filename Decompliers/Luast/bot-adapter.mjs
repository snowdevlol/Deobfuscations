// Formatting only: never present this toolkit as a VM decompiler.
import { readFile, writeFile } from 'node:fs/promises';
import { formatSource } from './src/formatter.js';
try {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error('missing paths');
  const source = await readFile(input, 'utf8');
  await writeFile(output, formatSource(source), { encoding: 'utf8', mode: 0o600 });
  process.stdout.write('DECOMPLIER_V1:MODE=formatted\n');
} catch {
  process.stderr.write('LUAST_FORMAT_UNSUPPORTED\n');
  process.exitCode = 1;
}
