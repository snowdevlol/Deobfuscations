'use strict';

// Taking the comments out of a Lua file without touching anything else.
//
// A `--` is only a comment when it is not inside a string, and Lua has four
// places a string can hide one: `"…"`, `'…'`, `[[…]]` and the levelled form
// `[==[…]==]`, with escapes inside the quoted ones. A regular expression cannot
// tell those apart, so this walks the bytes once and copies what it reads:
//
//   * quoted strings are copied whole, escapes included;
//   * long strings `[[…]]`, `[=[…]=]` are copied whole, so a `--` inside one
//     survives;
//   * `--[[…]]` and `--[==[…]==]` are dropped whole, newlines included, so a
//     block comment does not leave a file full of blank lines;
//   * `--` to end of line is dropped, the newline kept;
//   * leading comments (the banner a protection tool writes) are kept when
//     `keepBanner` is on, because a file with no banner cannot be identified
//     afterwards, and identification is the first thing every pass does.
//
// Nothing is reformatted: every byte that is not a comment comes back exactly as
// it went in, CRLF included. The only other change is at the edges — blank lines
// left by a removed comment are collapsed, and trailing blank lines at the end of
// the file are dropped.
const LONG_OPEN = /^\[(=*)\[/;

function leadingCommentsEnd(source) {
  // The banner is the run of comments and blank lines before the first code byte.
  let index = 0;
  const length = source.length;
  for (;;) {
    while (index < length && /\s/.test(source[index])) index += 1;
    if (index + 1 >= length || source[index] !== '-' || source[index + 1] !== '-') return index;
    const long = LONG_OPEN.exec(source.slice(index + 2));
    if (long) {
      const close = `]${long[1]}]`;
      const end = source.indexOf(close, index + 2 + long[0].length);
      if (end < 0) return index;
      index = end + close.length;
      continue;
    }
    const end = source.indexOf('\n', index);
    if (end < 0) return length;
    index = end + 1;
  }
}

function stripComments(source, options = {}) {
  const text = String(source == null ? '' : source);
  const keepBanner = options.keepBanner === true;
  const banner = keepBanner ? leadingCommentsEnd(text) : 0;
  let index = 0;
  const length = text.length;
  let out = '';
  let lineComments = 0;
  let blockComments = 0;
  let dropped = 0;

  const copy = (from, to) => { out += text.slice(from, to); };

  while (index < length) {
    const character = text[index];

    // A string is copied whole so a `--` inside it is never read as a comment.
    if (character === '"' || character === "'") {
      const start = index;
      index += 1;
      while (index < length) {
        if (text[index] === '\\') { index += 2; continue; }
        if (text[index] === character) { index += 1; break; }
        index += 1;
      }
      copy(start, index);
      continue;
    }

    // Long string: `[[…]]`, `[=[…]=]`, and their levels.
    if (character === '[') {
      const long = LONG_OPEN.exec(text.slice(index));
      if (long) {
        const close = `]${long[1]}]`;
        const end = text.indexOf(close, index + long[0].length);
        const stop = end < 0 ? length : end + close.length;
        copy(index, stop);
        index = stop;
        continue;
      }
      copy(index, index + 1);
      index += 1;
      continue;
    }

    if (character === '-' && text[index + 1] === '-') {
      // The banner is a comment, but it is the comment identification depends on.
      if (keepBanner && index < banner) {
        const end = text.indexOf('\n', index);
        const stop = end < 0 ? length : end;
        copy(index, stop);
        index = stop;
        continue;
      }
      const long = LONG_OPEN.exec(text.slice(index + 2));
      if (long) {
        const close = `]${long[1]}]`;
        const end = text.indexOf(close, index + 2 + long[0].length);
        blockComments += 1;
        const stop = end < 0 ? length : end + close.length;
        dropped += stop - index;
        index = stop;
        continue;
      }
      // The space in front of the comment went with it, so a line does not end in
      // trailing blanks once its comment is gone.
      out = out.replace(/[ \t]+$/, '');
      let end = text.indexOf('\n', index);
      if (end < 0) end = length;
      // A `\r` before the newline is part of the line, not of the comment run.
      let stopComment = end;
      if (stopComment > index && text[stopComment - 1] === '\r') stopComment -= 1;
      lineComments += 1;
      dropped += stopComment - index;
      index = end;
      continue;
    }

    copy(index, index + 1);
    index += 1;
  }

  // A line that held only a comment is empty now; a run of empty lines is a
  // comment's shadow, so it is trimmed off the top and collapsed elsewhere.
  let cleaned = out
    .replace(/^\n+/, '')
    .split('\n')
    .map(line => (line.trim() === '' ? '' : line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    // Trailing blank lines at the end of the file go; no line's own content is
    // touched, so a string that ends a line keeps its spaces.
    .replace(/[\r\n]+$/, '');
  if (options.trailingNewline !== false && cleaned) cleaned += '\n';

  return {
    text: cleaned,
    stats: {
      lineComments,
      blockComments,
      comments: lineComments + blockComments,
      bytesBefore: Buffer.byteLength(text, 'utf8'),
      bytesAfter: Buffer.byteLength(cleaned, 'utf8'),
      linesBefore: text ? text.split('\n').length : 0,
      linesAfter: cleaned ? cleaned.trimEnd().split('\n').length : 0,
      bannerKept: banner > 0,
    },
  };
}

module.exports = { stripComments, leadingCommentsEnd };
