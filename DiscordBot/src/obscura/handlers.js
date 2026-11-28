'use strict';

/**
 * Static extraction of the Obscura VM's per-opcode handlers.
 *
 * The payload builds a table of handlers, `lah[<opcode>] = function(...) ... end`,
 * and dispatches with `return lah[laf[op]], a, b, ip`. Reading those handlers is
 * how the semantics of each numbered opcode are established — without executing
 * anything.
 *
 * The scanner is syntax-aware enough for Lua: it skips quoted strings and line
 * comments, and counts block openers correctly (`for`/`while` are *not* counted
 * separately from their `do`).
 */

const OPENERS = /(function|if|do|repeat)\b/y;
const CLOSERS = /(end|until)\b/y;

function skipString(source, index) {
  const quote = source[index];
  let i = index + 1;
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2;
      continue;
    }
    if (source[i] === quote) return i + 1;
    i += 1;
  }
  return i;
}

function findHandlerEnd(source, index) {
  let depth = 1;
  let i = index;
  while (i < source.length) {
    const character = source[i];
    if (character === '"' || character === "'") {
      i = skipString(source, i);
      continue;
    }
    if (character === '-' && source.startsWith('--', i)) {
      const newline = source.indexOf('\n', i);
      i = newline < 0 ? source.length : newline;
      continue;
    }
    OPENERS.lastIndex = i;
    const opener = OPENERS.exec(source);
    if (opener) {
      depth += 1;
      i = OPENERS.lastIndex;
      continue;
    }
    CLOSERS.lastIndex = i;
    const closer = CLOSERS.exec(source);
    if (closer) {
      depth -= 1;
      i = CLOSERS.lastIndex;
      if (depth === 0) return i;
      continue;
    }
    i += 1;
  }
  return source.length;
}

const HANDLER_PATTERN = /lah\[(\d+)\]=function/g;

function extractHandlers(source) {
  const handlers = new Map();
  HANDLER_PATTERN.lastIndex = 0;
  let match;
  while ((match = HANDLER_PATTERN.exec(source)) !== null) {
    const opcode = Number(match[1]);
    const end = findHandlerEnd(source, match.index + match[0].length);
    handlers.set(opcode, source.slice(match.index, end));
  }
  return handlers;
}

function summarizeHandler(text) {
  const body = text.slice(text.indexOf('=') + 1);
  const pushes = [...body.matchAll(/lal\.sp=lal\.sp\+(\d+)/g)]
    .reduce((total, match) => total + Number(match[1]), 0);
  const pops = (body.match(/ld\(\)/g) || []).length;
  const markers = [];
  if (body.includes('lo[') || /lh\(a,ip\)/.test(body)) markers.push('constant-pool');
  if (/\blc\(/.test(body)) markers.push('push');
  if (body.includes('ld()')) markers.push('pop');
  if (body.includes('_floor(')) markers.push('arith');
  if (body.includes('..')) markers.push('concat');
  if (/lal\.ip=(?!_dc\+1)/.test(body)) markers.push('jump');
  return { bytes: text.length, pushes, pops, markers };
}

module.exports = { extractHandlers, summarizeHandler };
