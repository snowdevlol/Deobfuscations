'use strict';
// Adapter for Hercules entry candidates or recovered source. Output is always
// a heuristic candidate; constants alone are not enough to reconstruct a program.
const fs = require('node:fs');
const { decompile } = require('./hercules-decompiler');
try {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error('missing paths');
  const source = fs.readFileSync(input, 'utf8').replace(/^\uFEFF/, '');
  const marked = /^\s*-- PARTIAL, UNVERIFIED CODE CANDIDATE(?:; NOT THE ORIGINAL PROGRAM\.)?(?:\r?\n|$)/.test(source);
  const wrapper = /^\s*local\s+function\s+(?:__herc_)?candidate_entry\s*\(\s*__herc_/.test(source);
  const recovered = /^\s*-- deobfuscated by Arena Deobfuscations \(Hercules\)(?:\r?\n|$)/i.test(source);
  const already = /^\s*-- UNVERIFIED HERCULES CANDIDATE; NOT THE ORIGINAL PROGRAM\.(?:\r?\n|$)/.test(source);
  if (!(marked || wrapper || recovered || already)) throw new Error('unsupported input');
  if ((marked || wrapper) && (!/\blocal\s+function\s+(?:__herc_)?candidate_entry\s*\(/.test(source)
      || !/\b__herc_pc\b/.test(source))) throw new Error('not a supported entry candidate');
  const result = decompile(source, { keepTamper: true, keepFloats: true, keepEntry: marked || wrapper || already });
  if (!result.valid) throw new Error('candidate not reconstructed');
  fs.writeFileSync(output,
    '-- UNVERIFIED HERCULES CANDIDATE; NOT THE ORIGINAL PROGRAM.\n' +
    '-- Heuristic transformation; names and control flow may be guessed or incomplete.\n' +
    '-- Unknown helper values and the entry factory are retained where available.\n' +
    '-- Do not execute unknown code. Syntax checks do not establish behavioral equivalence.\n' +
    (/unknown empty value.*was replaced/i.test(source) ? '-- Earlier stage guessed an unknown empty value; it cannot be recovered from this input.\n' : '') +
    '\n' + result.code,
    { mode: 0o600 });
  process.stdout.write('DECOMPLIER_V1:MODE=candidate\n');
} catch {
  // No user data or stack traces in diagnostics.
  process.stderr.write('HERCULES_CANDIDATE_UNSUPPORTED\n');
  process.exitCode = 1;
}
