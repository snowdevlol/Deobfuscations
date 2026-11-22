// The upstream engine reads Lua as latin1. Do not evaluate or run the output.
import { deobfuscateFile } from './src/deobfuscator.js';
try {
  const [input, output, jar] = process.argv.slice(2);
  if (!input || !output || !jar) throw new Error('missing argument');
  deobfuscateFile(input, output, { unluac: jar, raw: true, timeout: 120000 });
} catch (error) {
  // Fixed stage codes only; do not disclose source-derived data or paths.
  const allowed = new Set(['PSU_PARSE_FAILED','PSU_UNSUPPORTED_SYNTAX','PSU_STAGE_WRAPPER',
    'PSU_STAGE_PAYLOAD','PSU_STAGE_CHUNK','PSU_STAGE_INSTRUCTIONS',
    'PSU_STAGE_LIFT','PSU_UNLUAC_FAILED','PSU_SOURCE_FAILED']);
  process.stderr.write(`${allowed.has(error?.code) ? error.code : 'PSU_DECODE_FAILED'}\n`);
  process.exitCode = 1;
}
