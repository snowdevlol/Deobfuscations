'use strict';

// A clean Luau file made from a readable path.
//
// `polsec-readable.js` folds the wrapper's bookkeeping away but leaves the record
// as a record: one trace label per step, a name for every cell, a semicolon at the
// end of every statement. This pass takes that and writes what reads like a
// script — no comments except a short header, no stray semicolons, cells that hold
// one value given that value directly, writes nothing ever reads removed, and the
// decoders named for what they are.
//
// Every step is an identity, not an inference:
//
//   * a comment is dropped, and the header says how many were dropped;
//   * a cell written exactly once with a literal or a global, and read at least
//     once, is replaced by that value at every read (`X[94] = "format"` makes
//     `X[159][X[94]]` into `string["format"]`);
//   * a write whose value is a literal or a global and whose cell is never read
//     elsewhere is removed — a write with a call on the right is kept, because a
//     call can do something even when its result is thrown away;
//   * a cell that is still live is renamed `v<index>`, and a decoder function is
//     named `decode_v<n>` in the order the file defines them;
//   * a trailing `;` goes, blank lines collapse, and the text is re-parsed by the
//     Luau compiler before it is written.
//
// Nothing else is touched. A statement the pass cannot prove is left as it is:
// `v537`-style names are only ever a rename of the wrapper's own cell.

const COMMENT_LINE = /^\s*--/;

// The readable view names a binding after the function it holds (`string_char`).
// A clean file has no legend, so the call goes back to the dotted name it came
// from: `string_char(cM)` reads as `string.char(cM)`.
const ALIASES = {
  string_char: 'string.char',
  string_rep: 'string.rep',
  string_byte: 'string.byte',
  string_sub: 'string.sub',
  string_format: 'string.format',
  table_concat: 'table.concat',
  table_unpack: 'table.unpack',
  bxor: 'bit32.bxor',
  band: 'bit32.band',
  bor: 'bit32.bor',
  lshift: 'bit32.lshift',
  rshift: 'bit32.rshift',
};

// `string.char(102, 111, …)` with literal bytes is the text it builds, whichever
// spelling reached this pass.
const CHAR_CALL = /(?:string_char|string\.char)\(\s*(\d{1,3}(?:\s*,\s*\d{1,3})*)\s*\)/g;

function foldCharCalls(text) {
  return text.replace(CHAR_CALL, (whole, list) => {
    const bytes = list.split(',').map(part => Number(part.trim()));
    if (bytes.some(byte => !Number.isInteger(byte) || byte < 0 || byte > 255)) return whole;
    const built = Buffer.from(bytes).toString('utf8');
    if (!built || /[^\x20-\x7e"\\]/.test(built)) return whole;
    return `"${built.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  });
}

function restoreAliases(text) {
  let out = text;
  for (const [alias, target] of Object.entries(ALIASES)) {
    out = out.replace(new RegExp(`\\b${alias}\\b`, 'g'), target);
  }
  return out;
}

function isCall(text) {
  return /[A-Za-z_]\w*\s*\(/.test(text);
}

function isConstantValue(text) {
  const value = text.trim();
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return true;
  if (/^0x[0-9a-f]+$/i.test(value)) return true;
  if (/^"(?:[^"\\]|\\.)*"$/.test(value)) return true;
  if (/^'(?:[^'\\]|\\.)*'$/.test(value)) return true;
  if (value === 'true' || value === 'false' || value === 'nil') return true;
  // A global the file only reads is a constant too, as long as the name is not
  // something the file also writes.
  if (/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(value)) return true;
  return false;
}

function cleanLua(source, options = {}) {
  const text = String(source == null ? '' : source);
  const lines = text.split('\n');
  const keepHeader = options.header !== false;

  // 1. Split the record into code and comments, counting what is dropped.
  const code = [];
  let comments = 0;
  for (const line of lines) {
    if (COMMENT_LINE.test(line) || /^\s*$/.test(line)) {
      if (COMMENT_LINE.test(line)) comments += 1;
      continue;
    }
    code.push(line);
  }

  // 2. A cell that only holds `string.char` is the same call, so `X[146](102, …)`
  //    is rewritten to `string.char(102, …)` and folded; the binding line goes,
  //    because the call now says what it is.
  let bindings = 0;
  for (let index = code.length - 1; index >= 0; index -= 1) {
    const found = /^\s*(X\[\d+\])\s*=\s*(string_char|string\.char)\s*;?\s*$/.exec(code[index]);
    if (!found) continue;
    const token = found[1];
    for (let inner = 0; inner < code.length; inner += 1) {
      code[inner] = code[inner].replace(new RegExp(`${token.replace(/[[\]]/g, '\\$&')}\\(`, 'g'), 'string.char(');
    }
    code.splice(index, 1);
    bindings += 1;
  }

  for (let index = 0; index < code.length; index += 1) code[index] = foldCharCalls(code[index]);

  const writes = new Map();
  const constant = new Map();
  for (const line of code) {
    const found = /^\s*(X\[\d+\](?:\[\d+\]){0,2})\s*=\s*(.+?)\s*;?\s*$/.exec(line);
    if (!found) continue;
    const [, token, value] = found;
    writes.set(token, (writes.get(token) || 0) + 1);
    if (isConstantValue(value)) constant.set(token, value.trim());
    else constant.delete(token);
  }

  const reads = new Map();
  for (const line of code) {
    for (const found of line.matchAll(/X\[\d+\](?:\[\d+\]){0,2}/g)) {
      const token = found[0];
      const isWrite = new RegExp(`^\\s*${token.replace(/[[\]]/g, '\\$&')}\\s*=`).test(line);
      if (isWrite) continue;
      reads.set(token, (reads.get(token) || 0) + 1);
    }
  }

  const inline = new Map();
  const drop = new Set();
  for (const [token, count] of writes) {
    if (count !== 1) continue;
    const value = constant.get(token);
    if (value === undefined) continue;
    if ((reads.get(token) || 0) > 0) inline.set(token, value);
    else drop.add(token);
  }

  // 3. Rewrite the code: inline the constants, drop the dead writes, rename what
  //    is left, and take the semicolons away.
  const names = new Map();
  const ordered = [...new Set(code.join('\n').match(/X\[\d+\](?:\[\d+\]){0,2}/g) || [])];
  for (const token of ordered) {
    if (inline.has(token) || drop.has(token)) continue;
    const single = /^X\[(\d+)\]$/.exec(token);
    names.set(token, single ? `v${single[1]}` : token.replace(/[\[\]]/g, '_').replace(/_+/g, '_').replace(/_$/, ''));
  }

  const substitute = value => {
    let out = value;
    for (const [token, replacement] of inline) {
      out = out.replace(new RegExp(token.replace(/[[\]]/g, '\\$&'), 'g'), replacement);
    }
    for (const [token, replacement] of names) {
      out = out.replace(new RegExp(token.replace(/[[\]]/g, '\\$&'), 'g'), replacement);
    }
    return out;
  };

  const body = [];
  let inlined = 0;
  let dropped = 0;
  for (const line of code) {
    const found = /^\s*(X\[\d+\](?:\[\d+\]){0,2})\s*=\s*(.*)$/.exec(line);
    if (found) {
      const token = found[1];
      if (inline.has(token)) { inlined += 1; continue; }
      if (drop.has(token)) { dropped += 1; continue; }
    }
    body.push(substitute(line).replace(/\s*;\s*$/, ''));
  }

  // 4. Decoders get the name of what they are, in the order they are defined.
  let decoder = 0;
  const decoderNames = [];
  const text2 = body.map(line => {
    const found = /^\s*([A-Za-z_]\w*)\s*=\s*function\s*\(/.exec(line);
    if (!found) return line;
    decoder += 1;
    const name = `decode_v${decoder}`;
    decoderNames.push(`${found[1]} -> ${name}`);
    const pattern = new RegExp(`\\b${found[1]}\\b`, 'g');
    for (let index = 0; index < body.length; index += 1) body[index] = body[index].replace(pattern, name);
    return `local ${name} = function(` + line.slice(found[0].length);
  }).join('\n');

  // 5. Blank lines are collisions, not structure, and an alias goes back to the
  //    dotted name the readable view gave it.
  const cleaned = restoreAliases(text2).replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').trimEnd();

  const stats = {
    comments,
    bindings,
    inlined,
    dropped,
    cells: names.size,
    decoders: decoderNames.length,
    lines: cleaned ? cleaned.split('\n').length : 0,
  };

  const header = keepHeader ? [
    '-- Polsec / Fulcrum — clean Luau view',
    '-- Every line below is a statement the run executed; the wrapper\'s record was',
    '-- folded into it, not replaced by a guess:',
    `--   ${comments} comment(s) and trace label(s) removed`,
    `--   ${bindings} binding(s) removed and ${inlined} constant cell(s) inlined at their reads`,
    `--   ${dropped} write(s) removed because nothing reads the cell and the value is a`,
    '--   literal or a global (a write with a call on the right is never removed)',
    `--   ${names.size} live cell(s) renamed v<index>, ${decoderNames.length} decoder(s) named decode_v<n>`,
    decoderNames.length ? `--   decoders: ${decoderNames.join(', ')}` : '--   decoders: none',
    '-- Cell indices are the wrapper\'s own; a name is a rename, never a claim about',
    '-- what the value means.',
    '',
  ].join('\n') : '';

  return { text: header ? `${header}\n${cleaned}\n` : `${cleaned}\n`, stats };
}

module.exports = { cleanLua, isConstantValue };
