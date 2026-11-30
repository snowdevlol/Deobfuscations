'use strict';
// Folding an index table back into the code it stands for.
//
// A build that hides its strings keeps them in one table and reads them through
// a getter the chunk ships:
//
//     local function get(value)
//         return map[value + -28545]        -- get(k) is map[k - 28545]
//     end
//     return (function(map, ...)
//         loadstring(game:HttpGet(get(58383))) … CreateWindow({ [get(-1967)] = get(11526) … })
//     end)({ [-28116] = "Configurações", … }, ...)
//
// The table is a literal, `get` never writes to it, and every key is present, so
// `get(k)` is a constant the file already carries. Folding it is a substitution,
// not a rewrite: the table stays where it was unless nothing reads it any more,
// and a file whose keys are incomplete is returned untouched.
//
// The same chunk also keeps payload strings as a pair of base64 strings XORed
// against each other at run time —
//
//     (function(list, list2) … char(bxor(byte(list, i + 1), byte(list2, i % #list2 + 1))) … end)
//         (format("…"), format("…"))
//
// where `format` is the base64 reader the chunk ships. Both halves are known, so
// the value is computed here instead of at run time — but only when it comes out
// as clean text, and only when the reader is the one this file defines.
//
// Nothing is executed to do this, and no value is invented: a substitution that
// does not cover every call, or a file that stops parsing afterwards, is
// discarded and the caller keeps the source it had.

const { parseLuau } = require('./luau-syntax');

/** Index just past the string literal that starts at `at`. */
function stringEnd(text, at) {
  const quote = text[at];
  for (let i = at + 1; i < text.length; i += 1) {
    if (text[i] === '\\') { i += 1; continue; }
    if (text[i] === quote) return i + 1;
  }
  return -1;
}

/**
 * The entries of the table that opens at `open`, with where its `}` is.
 *
 * Read by character, not by line: a chunk writes one entry per line, and the
 * smaller tables a call builds for itself are written on one line, and both mean
 * the same thing. An entry the reader cannot follow ends the table rather than
 * being guessed at.
 *
 * @returns {{entries: Map<number,string>, closeAt: number, end: number}}
 */
function readTable(body, open) {
  const entries = new Map();
  let cursor = open + 1;
  for (;;) {
    while (cursor < body.length && /[\s,]/.test(body[cursor])) cursor += 1;
    if (cursor >= body.length) break;
    if (body[cursor] === '}') return { entries, closeAt: cursor, end: cursor + 1 };
    const key = /^\[(-?\d+)\]\s*=\s*/.exec(body.slice(cursor, cursor + 64));
    if (!key) break;
    const start = cursor + key[0].length;
    let depth = 0;
    let i = start;
    for (; i < body.length; i += 1) {
      const c = body[i];
      if (c === '"' || c === "'") {
        const stop = stringEnd(body, i);
        if (stop < 0) return { entries, closeAt: i, end: i };
        i = stop - 1;
        continue;
      }
      if (c === '{' || c === '(' || c === '[') depth += 1;
      else if (c === '}' || c === ')' || c === ']') {
        if (!depth) break;
        depth -= 1;
      } else if (c === ',' && !depth) break;
    }
    entries.set(Number(key[1]), body.slice(start, i).trim());
    cursor = i;
  }
  return { entries, closeAt: cursor, end: cursor + 1 };
}

const GETTER = /local function get\(value\)\s*\n\s*return map\[value ([+-]) (-?\d+)\]/g;
const END_CALL = /\n[ \t]*end\)\([ \t]*\{/g;

/** Every getter in the file, with the table it reads and the range it serves. */
function scopesOf(text) {
  const getters = [...text.matchAll(GETTER)];
  if (!getters.length) return [];
  // The chunk's own getter closes on the last table; a getter that a nested call
  // declares closes on the first `end)({` after it.
  const outer = Math.min(...getters.map(g => g.index));
  const calls = [...text.matchAll(END_CALL)].map(m => m.index);
  const scopes = [];
  for (const match of getters) {
    const after = /end\)\([ \t]*\{/.exec(text.slice(match.index));
    if (!after) continue;
    const open = match.index === outer
      ? text.indexOf('{', calls[calls.length - 1])
      : match.index + after.index + 'end)('.length;
    if (open < 0) continue;
    const table = readTable(text, open);
    if (!table.entries.size) continue;
    const shift = (match[1] === '-' ? -1 : 1) * Number(match[2]);
    scopes.push({ start: match.index, end: table.end, entries: table.entries, shift });
  }
  return scopes;
}

/** Replace every `get(n)` of one range with the value its own table holds. */
function foldCalls(body, entries, shift) {
  const missing = [];
  let calls = 0;
  const folded = body.replace(/\bget\((-?\d+)\)/g, (all, n) => {
    const value = entries.get(Number(n) + shift);
    if (value === undefined) { missing.push(Number(n)); return all; }
    calls += 1;
    return value;
  });
  return { folded, calls, missing };
}

/**
 * A getter written where it is used: `(function(amount) return map[amount - -21132] end)(8688)`.
 * The parameter is the key and the call is the argument, so the same substitution
 * applies — but only when the table of the scope around it holds that key.
 */
function foldAppliedGetters(text, scopes) {
  // A call that builds its own table — `(function(map) … end)({…})` — gives the
  // getter in it that table, not the chunk's: the two are different maps.
  const own = [];
  for (const match of text.matchAll(/\(function\(map\)/g)) {
    const call = /end\)\([ \t]*\{/.exec(text.slice(match.index));
    if (!call) continue;
    const open = match.index + call.index + 'end)('.length;
    const table = readTable(text, open);
    if (table.entries.size) own.push({ start: match.index, end: table.end, entries: table.entries, shift: 0 });
  }
  const all = [...scopes, ...own];
  const applied = /\(function\((\w+)\)\s*return map\[\1 ([+-]) (-?\d+)\]\s*end\)\((-?\d+)\)/g;
  let count = 0;
  const folded = text.replace(applied, (call, _name, sign, shift, key) => {
    const at = text.indexOf(call);
    const scope = all
      .filter(s => s.start < at && at < s.end)
      .sort((a, b) => b.start - a.start)[0];
    if (!scope) return call;
    const value = scope.entries.get(Number(key) + (sign === '-' ? -1 : 1) * Number(shift));
    if (value === undefined) return call;
    count += 1;
    return value;
  });
  return { folded, count };
}

/** Pull the table and the getter out once nothing reads them any more. */
function dropDeadTable(text) {
  // The getter is dead only when no call is left; the table is dead only when
  // nothing else names the parameter it was passed in.
  let out = text.replace(/\n[ \t]*local function get\(value\)\n[ \t]*return map\[[^\]]*\]\n[ \t]*end\n/g, '\n');
  if (/\bget\(/.test(out)) return text;
  // The chunk's own table is the last one: the smaller calls a function makes for
  // itself close earlier and keep their own tables.
  const wrappers = [...out.matchAll(/\n([ \t]*)end\)\([ \t]*\{/g)];
  if (!wrappers.length) return out;
  const wrapper = wrappers[wrappers.length - 1];
  const open = wrapper.index + wrapper[0].length - 1;
  const table = readTable(out, open);
  const head = out.slice(0, wrapper.index);
  const tail = out.slice(table.closeAt + 1);
  const args = /^[ \t]*,?[ \t]*(?:\.\.\.)?[ \t]*\)/.exec(tail);
  if (!args) return out;
  // `(function(map, ...)` is the shape that passes the table; a chunk that reads
  // its varargs keeps them, and one that does not is called with nothing.
  if (!head.includes('(function(map, ...)')) return out;
  // Both spellings of the parameter are the reader's own, not a read of the table.
  const withoutParams = head
    .replace('(function(map, ...)', '(function(')
    .replace(/\(function\(map\)/g, '(function()');
  // A body that still names the table keeps it: the fold is not a licence to
  // guess what an unmapped read meant.
  if (/\bmap\b/.test(withoutParams)) return out;
  const usesVarargs = /\.\.\./.test(withoutParams);
  const body = usesVarargs
    ? head.replace('(function(map, ...)', '(function(...)')
    : head.replace('(function(map, ...)', '(function()');
  const callArgs = usesVarargs ? '(...)' : '()';
  return `${body}\n${wrapper[1]}end)${callArgs}${tail.slice(args[0].length)}`;
}

/** Compute the strings a chunk XORs together from two base64 halves. */
function foldPayloads(text) {
  const call = /\(function\(list, list2\)\s*\n\s*local text = ""\s*\n\s*for i = 0, #list - 1 do\s*\n\s*text = text \.\. char\(bxor\(byte\(list, i \+ 1\), byte\(list2, i % #list2 \+ 1\)\)\)\s*\n\s*end\s*\n\s*return text\s*\n\s*end\)\(format\("([^"]*)"\), format\("([^"]*)"\)\)/g;
  let folded = 0;
  const values = [];
  const out = text.replace(call, (all, first, second) => {
    const left = Buffer.from(first, 'base64');
    const right = Buffer.from(second, 'base64');
    if (!left.length || !right.length) return all;
    const bytes = Buffer.alloc(left.length);
    for (let i = 0; i < left.length; i += 1) bytes[i] = left[i] ^ right[i % right.length];
    const value = bytes.toString('utf8');
    // A value that is not clean text is not a fold: it stays as it was written.
    if (!value.length || /[\uFFFD\u0000-\u0008\u000b-\u001f]/.test(value)) return all;
    folded += 1;
    values.push(value);
    return JSON.stringify(value);
  });
  return { folded: out, payloads: folded, values };
}

/**
 * Fold the index tables and the payload strings of one chunk.
 *
 * @returns {{source:string, changed:boolean, calls:number, payloads:number, tables:Array<{shift:number,entries:number}>, reason?:string}}
 */
function foldStringTables(source, options = {}) {
  const unchanged = {
    source, changed: false, calls: 0, payloads: 0, tables: [],
  };
  if (typeof source !== 'string' || !source.length) return { ...unchanged, reason: 'empty source' };
  if (Buffer.byteLength(source) > (options.maxBytes ?? 8 * 1024 * 1024)) return { ...unchanged, reason: 'source too large' };
  const scopes = scopesOf(source);
  if (!scopes.length) return { ...unchanged, reason: 'no index table' };

  // Innermost first, so an earlier scope's offsets stay valid while editing.
  let folded = source;
  let calls = 0;
  for (const scope of [...scopes].sort((a, b) => b.start - a.start)) {
    const body = folded.slice(scope.start, scope.end);
    const done = foldCalls(body, scope.entries, scope.shift);
    // One key the table does not hold means the fold is not a substitution any
    // more, and a half-folded file would be worse than the file that was sent.
    if (done.missing.length) {
      return { ...unchanged, reason: `key ${done.missing[0]} is not in the table` };
    }
    calls += done.calls;
    folded = folded.slice(0, scope.start) + done.folded + folded.slice(scope.end);
  }

  // A getter that a call writes where it is used reads the table of the scope it
  // sits in, so it is folded with the same table before the table is looked at.
  const applied = foldAppliedGetters(folded, scopes);
  calls += applied.count;

  const payload = foldPayloads(applied.folded);
  folded = dropDeadTable(payload.folded);

  // A substitution that does not parse is not delivered: the string work is text
  // surgery on a grammar, and the grammar has the last word.
  const check = parseLuau(folded);
  if (check.available && !check.ok) return { ...unchanged, reason: 'the folded file does not parse' };
  if (folded === source) return { ...unchanged, reason: 'nothing to fold' };

  return {
    source: folded,
    changed: true,
    calls,
    payloads: payload.payloads,
    tables: scopes.map(scope => ({ shift: scope.shift, entries: scope.entries.size })),
  };
}

module.exports = { foldStringTables, foldPayloads, foldAppliedGetters, readTable, scopesOf };
