'use strict';

// The supplied restorer can perform speculative repairs and remove VM helper
// functions. Clyde helpers encode important metamethod behavior and syntax
// alone cannot prove equivalence, so the automatic pipeline only accepts an
// output with exactly the same non-comment tokens as the original lift.
const { decompile, Parser, lex, makePrinter, WATERMARK } = require('../ClydeDecomplier.js');
const { validateLift } = require('./inner_vm/validate.js');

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
    if (restored.valid && accept(restored.code)) return { output: restored.code, applied: true, mode: 'restored' };

    // If restoration changes tokens, try just the supplied parser/printer.
    // Reject this too if the printer changes a token or produces invalid Lua.
    const chunk = new Parser(source).parseChunk();
    const formatted = WATERMARK + '\n' + makePrinter({ indent: '  ' }).block(chunk.body, 0) + '\n';
    if (accept(formatted)) return { output: formatted, applied: true, mode: 'formatted' };
    return { output: source, applied: false, reason: 'restoration changed source tokens or failed validation' };
  } catch (error) {
    // The restorer supports a subset of Luau. An unsupported construct should
    // never destroy a successfully lifted script.
    return { output: source, applied: false, reason: 'restoration could not safely process this source' };
  }
}

module.exports = { restoreClydeOutput, MAX_SOURCE_BYTES, MAX_TOKENS };
