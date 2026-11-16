'use strict';

// Formatting is token-checked. Optional cleanup is limited to verified lexical
// renaming and unused local helper declarations; live Clyde helpers encode
// metamethod behavior and cannot generally be replaced by native operators.
const { decompile, Parser, lex, makePrinter, renameBindings, removeUnusedClydeHelpers,
  WATERMARK } = require('../ClydeDecomplier.js');
const { validateLift } = require('./inner_vm/validate.js');
const { simplifyFunctionFallbacks } = require('./function-truthiness.js');

const MAX_SOURCE_BYTES = 256 * 1024;
const MAX_TOKENS = 25000;

function tokensAndComments(source) {
  const tokens = lex(source);
  let previous = 0, comments = false;
  for (const token of tokens) {
    // The lexer consumes strings as tokens, so -- in a quoted or long string
    // is not confused with a comment. Preserve all comments, including Luau
    // directives, by declining to reprint sources that contain any.
    if (source.slice(previous, token.start).includes('--')) comments = true;
    previous = token.end;
  }
  return { tokens: tokens.filter(t => t.type !== 'eof'), comments };
}

function sameTokens(a, b) {
  return a.length === b.length && a.every((t, i) => t.type === b[i].type && t.value === b[i].value);
}

function restoreClydeOutput(source) {
  if (typeof source !== 'string' || !source.trim()) return { output: source, applied: false, reason: 'empty source' };
  if (Buffer.byteLength(source, 'utf8') > MAX_SOURCE_BYTES) return { output: source, applied: false, reason: 'source exceeds the automatic restoration limit' };
  try {
    const input = tokensAndComments(source);
    if (input.comments) return { output: source, applied: false, reason: 'comments or directives must be preserved' };
    if (input.tokens.length > MAX_TOKENS) return { output: source, applied: false, reason: 'source exceeds the automatic restoration token limit' };

    const accept = code => {
      const output = tokensAndComments(code);
      if (!sameTokens(input.tokens, output.tokens)) return false;
      return validateLift(code).ok;
    };

    // Try the supplied restorer without speculative guesses or helper removal.
    // Its other optimizations are still subject to the exact-token guard.
    const restored = decompile(source, { keepVm: true, guess: false, inline: false,
      rename: false, fold: false, loops: false, keepVarargs: true });
    let formatted, mode;
    if (restored.valid && accept(restored.code)) { formatted = restored.code; mode = 'restored'; }
    else {
      // Reject the printer too if it changes tokens or produces invalid Lua.
      const chunk = new Parser(source).parseChunk();
      const printed = WATERMARK + '\n' + makePrinter({ indent: '  ' }).block(chunk.body, 0) + '\n';
      if (accept(printed)) { formatted = printed; mode = 'formatted'; }
      else {
        // Some valid inputs contain optional semicolons or parentheses that
        // the printer omits. Keep the exact source rather than discarding the
        // independently verified identifier-only cleanup below.
        const unchanged = WATERMARK + '\n' + source;
        if (!accept(unchanged)) return { output: source, applied: false, reason: 'restoration changed source tokens or failed validation' };
        formatted = unchanged; mode = 'preserved';
      }
    }

    // Prefer a readable multi-line block layout when it preserves the exact
    // original tokens. This reconstructs formatting, not original line info.
    try {
      const chunk = new Parser(source).parseChunk();
      const expanded = WATERMARK + '\n' + makePrinter({ indent: '  ', expandShortIf: true }).block(chunk.body, 0) + '\n';
      if (accept(expanded)) formatted = expanded;
    } catch (_) { /* Keep the previously verified layout. */ }

    // Token edits are checked by reparsing and comparing each lexical binding.
    // Failure of either independent cleanup leaves the checked formatting intact.
    let renamed = 0, removed = 0;
    try {
      const r = renameBindings(formatted);
      if (validateLift(r.output).ok) { formatted = r.output; renamed = r.renamed; }
    } catch (_) { /* Preserve the last safe output. */ }
    try {
      const r = removeUnusedClydeHelpers(formatted);
      if (validateLift(r.output).ok) { formatted = r.output; removed = r.removed; }
    } catch (_) { /* Preserve the last safe output. */ }
    let simplified = 0;
    try {
      const r = simplifyFunctionFallbacks(formatted);
      if (validateLift(r.output).ok) { formatted = r.output; simplified = r.simplified; }
    } catch (_) { /* Preserve the last safe output. */ }
    if (renamed || removed || simplified) mode = 'cleaned';
    return { output: formatted, applied: true, mode, renamed, removed, simplified };
  } catch (error) {
    // The restorer supports a subset of Luau. An unsupported construct should
    // never destroy a successfully lifted script.
    return { output: source, applied: false, reason: 'restoration could not safely process this source' };
  }
}

module.exports = { restoreClydeOutput, MAX_SOURCE_BYTES, MAX_TOKENS };
