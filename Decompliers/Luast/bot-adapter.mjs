// Static source-level decompilation: proven acyclic numeric dispatcher paths
// are lifted, while unknown/dynamic/cyclic control flow is retained.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { transform, formatConservatively } = require('./src/decompiler.cjs');
try {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error('missing paths');
  const source = await readFile(input, 'utf8');
  const result = transform(source);
  let text = formatConservatively(result.source);
  if (result.loops) text = '-- Luast source-level decompilation; control flow is partially reconstructed, behavior is unverified.\n' + text;
  await writeFile(output, text, { encoding: 'utf8', mode: 0o600 });
  process.stdout.write(`DECOMPLIER_V1:MODE=${result.loops ? 'decompiled' : 'formatted'}\n`);
} catch {
  process.stderr.write('LUAST_DECOMPILER_UNSUPPORTED\n');
  process.exitCode = 1;
}
