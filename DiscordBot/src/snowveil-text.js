'use strict';

/**
 * Makes the text SnowVeil's own decoder produces readable.
 *
 * A decoded chunk arrives as one line, and a third of it can be encoded literals
 * that the wrapper carries around; pasted as-is it is 129 KB on a single line.
 * This module shortens those literals inline to a short, valid placeholder,
 * keeps every original verbatim in an appendix, and leaves formatting to the
 * Luau formatter. Nothing is guessed and nothing is dropped: the appendix always
 * carries the complete literal, and the header says what was changed.
 */

/** Characters that are a literal's own delimiters, not content. */
const QUOTES = new Set(['"', "'"]);

/**
 * Every short or long string literal in the source, with its byte range.
 * Escapes are preserved as written, and comments are skipped so a `"` inside a
 * comment cannot open a literal.
 */
function scanLiterals(source) {
  const text = String(source ?? '');
  const literals = [];
  let index = 0;
  while (index < text.length) {
    const character = text[index];
    if (character === '-' && text[index + 1] === '-') {
      const end = text.indexOf('\n', index);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (QUOTES.has(character)) {
      const quote = character;
      let cursor = index + 1;
      let raw = '';
      let closed = false;
      while (cursor < text.length) {
        if (text[cursor] === '\\' && cursor + 1 < text.length) { raw += text.slice(cursor, cursor + 2); cursor += 2; continue; }
        if (text[cursor] === quote) { closed = true; break; }
        raw += text[cursor];
        cursor += 1;
      }
      if (!closed) break; // an unterminated literal ends the scan, not the text
      literals.push({ start: index, end: cursor + 1, quote, raw });
      index = cursor + 1;
      continue;
    }
    index += 1;
  }
  return literals;
}

/** Shannon entropy over the literal's characters, used to describe it in the appendix. */
function entropyOf(text) {
  if (!text) return 0;
  const counts = new Map();
  for (const character of text) counts.set(character, (counts.get(character) || 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const probability = count / text.length;
    entropy -= probability * Math.log2(probability);
  }
  return entropy;
}

function wordShare(text) {
  if (!text) return 0;
  return (text.match(/[A-Za-z0-9\s]/g) || []).length / text.length;
}

/**
 * A literal worth shortening: long, and symbol-heavy enough to be encoded data
 * rather than a long sentence. Prose is left exactly as the decoder wrote it.
 */
function isEncodedLiteral(value, { minLength = 64, maxWordShare = 0.85 } = {}) {
  if (value.length < minLength) return false;
  if (wordShare(value) >= maxWordShare) return false;
  return true;
}

/**
 * Replace encoded literals with `"<literal #N: L chars>"`, a valid Luau string,
 * and collect the originals. The placeholder keeps the program parseable and
 * points at the appendix entry.
 *
 * @returns {{text: string, literals: Array<{index:number, length:number, entropy:number, quote:string, raw:string}>}}
 */
function summariseLiterals(source, options = {}) {
  const text = String(source ?? '');
  const { minLength = 64, maxWordShare = 0.85, maxLiterals = 500 } = options;
  const literals = [];
  let output = '';
  let cursor = 0;
  for (const literal of scanLiterals(text)) {
    if (literals.length >= maxLiterals) break;
    if (!isEncodedLiteral(literal.raw, { minLength, maxWordShare })) continue;
    const index = literals.length + 1;
    literals.push({
      index,
      length: literal.raw.length,
      entropy: entropyOf(literal.raw),
      quote: literal.quote,
      raw: literal.raw,
    });
    output += text.slice(cursor, literal.start);
    output += `"<literal #${index}: ${literal.raw.length} chars>"`;
    cursor = literal.end;
  }
  output += text.slice(cursor);
  return { text: output, literals };
}

/** The appendix: every shortened literal, verbatim, one per entry. */
function formatLiteralAppendix(literals) {
  if (!literals.length) return '';
  const lines = [
    '',
    '-- ── Encoded literals, verbatim (the code above refers to them by number)',
  ];
  for (const literal of literals) {
    lines.push(`-- [${literal.index}] ${literal.length} chars, entropy ${literal.entropy.toFixed(2)}`);
    lines.push(`${literal.quote}${literal.raw}${literal.quote}`);
  }
  return lines.join('\n');
}

/**
 * The whole attachment: what it is, what was shortened, the body, the appendix.
 * Kept here so the wording is tested with the behaviour it describes.
 */
function formatDecodedAttachment({ body, literals = [], bytes = 0, syntax = null, formatted = false } = {}) {
  const header = [
    '-- SnowVeil decoded text observed in the sandbox (Arena Env).',
    `-- ${bytes} byte(s): the chunk the wrapper's own decoder produced.`,
    syntax === 'valid'
      ? '-- Syntax check: valid Luau. It is the decoder output, not verified original source.'
      : '-- Syntax check: does not parse as one chunk; treat this as a fragment.',
    formatted ? '-- Formatted by the bundled Luau formatter.' : '-- Left as the decoder wrote it (formatting failed).',
  ];
  if (literals.length) {
    const total = literals.reduce((sum, literal) => sum + literal.length, 0);
    header.push(`-- ${literals.length} encoded literal(s) (${total} chars) were shortened inline to "<literal #N: L chars>";`);
    header.push('-- their contents are reproduced verbatim after the code.');
  }
  header.push('-- Do not execute it.');
  return `${header.join('\n')}\n\n${String(body ?? '')}\n${formatLiteralAppendix(literals)}`;
}

module.exports = {
  scanLiterals, entropyOf, isEncodedLiteral, summariseLiterals,
  formatLiteralAppendix, formatDecodedAttachment,
};
