#!/usr/bin/env node
// The user's MooNard restorer remains independent of Clyde's decoder.
// Use its output when the original token stream is preserved; otherwise use
// the previously hardened restorer rather than silently changing semantics.
'use strict';
const attached = require('./vendor/ClydeDecomplier.js');
const safety = require('./clyde/hardened_restorer.js');

function tokenData(source) {
  const tokens = safety.lex(source);
  let last = 0, comments = false;
  for (const token of tokens) {
    if (source.slice(last, token.start).includes('--')) comments = true;
    last = token.end;
  }
  return { comments, tokens: tokens.filter(t => t.type !== 'eof') };
}

function decompile(source, options = {}) {
  // Keep prior validation, warnings, scope checks and partial-syntax fallback.
  // Token identity is deliberately conservative: a reparse alone is not a
  // proof that the supplied restorer's semantic rewrites are safe.
  const checked = safety.decompile(source, options);
  if (!checked.valid || checked.semantic?.complete === false) return { ...checked, engine: 'hardened' };
  try {
    const input = tokenData(source);
    // Always try the supplied restorer; comments/directives still require the
    // checked fallback because its printer does not preserve them.
    const result = attached.decompile(source, options);
    if (!input.comments) {
      if (result.valid) {
        const output = tokenData(result.code);
        const unchanged = input.tokens.length === output.tokens.length &&
          input.tokens.every((t, i) => t.type === output.tokens[i].type && t.value === output.tokens[i].value);
        if (unchanged) {
          // Rebrand only the exact header emitted by the attached engine; do
          // not alter comments or strings from user-provided input.
          const oldHeader = attached.WATERMARK + '\n';
          const code = result.code.startsWith(oldHeader)
            ? safety.WATERMARK + '\n' + result.code.slice(oldHeader.length)
            : result.code;
          return { ...checked, code, engine: 'attached' };
        }
      }
    }
  } catch (_) { /* Preserve the independently checked fallback. */ }
  return { ...checked, engine: 'hardened' };
}

module.exports = { ...safety, decompile };
if (require.main === module) process.exit(safety.main(process.argv.slice(2), decompile));
