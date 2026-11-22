// The upstream engine reads Lua as latin1. Do not evaluate or run the output.
import { deobfuscateFile } from './src/deobfuscator.js';
try {
  const [input, output, jar] = process.argv.slice(2);
  if (!input || !output || !jar) throw new Error('missing argument');
  deobfuscateFile(input, output, { unluac: jar, raw: true, timeout: 120000 });
} catch {
  // Do not disclose source-derived diagnostics or paths.
  process.stderr.write('PSU_DECODE_FAILED\n');
  process.exitCode = 1;
}
