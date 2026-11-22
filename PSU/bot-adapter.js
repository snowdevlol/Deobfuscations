// The upstream engine reads Lua as latin1. Do not evaluate or run the output.
import { deobfuscateFile } from './src/deobfuscator.js';
try {
  const [input, output, jar] = process.argv.slice(2);
  if (!input || !output || !jar) throw new Error('missing argument');
  deobfuscateFile(input, output, { unluac: jar, raw: true, timeout: 120000 });
} catch (error) {
  // Only fixed codes leave this process; never disclose input-derived details.
  process.stderr.write(error?.code === 'PSU_UNSUPPORTED_INSTRUCTION' ? 'PSU_UNSUPPORTED_INSTRUCTION\n' : 'PSU_DECODE_FAILED\n');
  process.exitCode = 1;
}
