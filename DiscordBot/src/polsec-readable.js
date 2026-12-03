'use strict';

// A readable view of a lifted path.
//
// The path the lift writes is a faithful record: every statement the run
// executed, in order, labelled with the dispatch step that selected it. That is
// what makes it checkable, and it is also why it reads like a machine — the
// wrapper's own bookkeeping sits between the statements that do the work:
//
//   O = J(O, 27);                     -- the generator's next word
//   f, W2, W3, F, m, W1 = F, f, ...   -- a rotation of six cells
//   X[146](102, 111, 114, 109, 97, 116)  -- `format`, written as char codes
//
// This pass removes exactly those three shapes and nothing else:
//
//   * a state transition (`O = J(...)`, `M = J(...)`) selects the next branch; it
//     computes no value the program uses, so it becomes a comment count;
//   * a cell that was assigned a known function or table once (`X[146] =
//     string.char`) is called by that name afterwards, and the mapping is listed
//     in the header;
//   * `string.char(<bytes>)` with literal bytes is folded to the string it builds,
//     which is how `X[94] = X[146](102, 111, 114, 109, 97, 116)` becomes
//     `x94 = "format"`;
//   * a pure rotation (`a, b, c = b, c, a`) changes no value, only which name
//     holds it, so it is kept as a comment instead of as code.
//
// Everything else is left byte for byte, and the header says how many of each
// shape was changed, so the readable file can always be checked against the
// record it came from. Nothing is inferred: a statement is rewritten only when
// the rewrite is an identity.

// Functions a cell can be renamed after. A *module* (`string`, `table`, `game`)
// is not on this list: renaming `X[159] = string` to `string = string` would
// replace a cell with a name that already means something else.
const KNOWN_FUNCTIONS = [
  'getfenv', 'setfenv', 'getgenv', 'getrenv', 'getreg', 'print', 'warn', 'require',
  'loadstring', 'load', 'unpack', 'pcall', 'xpcall', 'select', 'tostring', 'tonumber',
  'type', 'next', 'pairs', 'ipairs', 'rawget', 'rawset', 'rawequal', 'setmetatable',
  'getmetatable', 'error', 'assert', 'wait', 'spawn', 'delay', 'typeof', 'tick',
];

// The name a lifted cell gets when the file itself shows what it holds.
const GLOBAL_NAMES = {
  'string.char': 'string_char',
  'string.rep': 'string_rep',
  'string.byte': 'string_byte',
  'string.sub': 'string_sub',
  'string.format': 'string_format',
  'table.concat': 'table_concat',
  'table.unpack': 'table_unpack',
  'bit32.bxor': 'bxor',
  'bit32.band': 'band',
  'bit32.bor': 'bor',
  'bit32.lshift': 'lshift',
  'bit32.rshift': 'rshift',
};

const SELF_NAME = name => name.replace(/\./g, '_');

function luaString(text) {
  let out = '"';
  for (const character of text) {
    const code = character.codePointAt(0);
    if (character === '"') out += '\\"';
    else if (character === '\\') out += '\\\\';
    else if (character === '\n') out += '\\n';
    else if (character === '\r') out += '\\r';
    else if (character === '\t') out += '\\t';
    else if (code >= 32 && code <= 126) out += character;
    else if (code < 256) out += `\\${code}`;
    else out += character;
  }
  return `${out}"`;
}

// A cell path as one token: `X[537][3][1]`, `X[146]`, `h[1]`, `P[1]`, `i[1]`.
function cellToken(token) {
  const nested = /^([A-Za-z_]\w*)\[(\d+)\]\[(\d+)\]\[(\d+)\]$/.exec(token);
  if (nested) return `${nested[1] === 'X' ? 'perm' : nested[1]}${nested[2]}_${nested[3]}_${nested[4]}`;
  const cell = /^X\[(\d+)\]$/.exec(token);
  if (cell) return `x${cell[1]}`;
  const slot = /^([A-Za-z_]\w*)\[(\d+)\]$/.exec(token);
  if (slot) return `${slot[1]}${slot[2]}`;
  return null;
}

function splitTop(text, separator) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quote) {
      if (character === '\\') index += 1;
      else if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'") { quote = character; continue; }
    if ('([{'.includes(character)) depth += 1;
    else if (')]}'.includes(character)) depth -= 1;
    else if (character === separator && depth === 0) { parts.push(text.slice(start, index)); start = index + 1; }
  }
  parts.push(text.slice(start));
  return parts.map(part => part.trim());
}

function isSimpleValue(text) {
  return /^[A-Za-z_]\w*(?:\[[^\]]+\])*$/.test(text.trim());
}

function makeReadable(source) {
  const text = String(source == null ? '' : source);
  const lines = text.split('\n');

  // 1. What each cell was assigned once, when that assignment says what it is.
  const assigned = new Map();
  for (const line of lines) {
    if (/^\s*--/.test(line)) continue;
    const found = /^\s*([A-Za-z_]\w*(?:\[\d+\]){0,3})\s*=\s*([A-Za-z_][\w.]*)\s*;\s*$/.exec(line);
    if (!found) continue;
    const value = found[2];
    const known = GLOBAL_NAMES[value] || (KNOWN_FUNCTIONS.includes(value) ? value : null);
    if (!known) continue;
    const token = cellToken(found[1]) || (/^[A-Za-z_]\w*$/.test(found[1]) ? null : null);
    if (!token) continue;
    if (!assigned.has(found[1])) assigned.set(found[1], { name: known, value, count: 1 });
    else assigned.get(found[1]).count += 1;
  }
  // The same name twice for two different cells would be wrong, so a name that
  // is already taken is skipped instead of being reused.
  const used = new Set();
  const names = new Map();
  const legend = [];
  for (const [token, entry] of assigned) {
    if (entry.count !== 1) continue;
    let name = entry.name;
    let suffix = 2;
    while (used.has(name)) { name = `${entry.name}_${suffix}`; suffix += 1; }
    used.add(name);
    names.set(token, name);
    legend.push(`-- name: ${name} = ${token}   (assigned ${entry.value})`);
    const cell = cellToken(token);
    if (cell && cell !== name) names.set(cell, name);
  }

  // A table the path writes into (`h[1] = …`, `P[1] = …`) is a cell slot, and
  // `h[1]` reads better as `h1`. Only the bases the path itself assigns are
  // renamed, so a function parameter like `bt[1]` keeps its name.
  // Column 0 only: inside a function body `bF[1] = bN` writes into a local table,
  // and renaming that to `bF1` would replace the table with a new name. The
  // wrapper's own slots are all written at the top level of the path.
  const slotBases = new Set();
  for (const found of text.matchAll(/^([A-Za-z_]\w*)\[\d+\]\s*=/gm)) slotBases.add(found[1]);
  for (const found of text.matchAll(/\b([A-Za-z_]\w*)\[(\d+)\]/g)) {
    const [token, base, index] = found;
    if (!slotBases.has(base) || base === 'X' || names.has(token)) continue;
    names.set(token, `${base}${index}`);
  }

  // Every nested cell becomes a short stable name, not only the ones that hold a
  // known function: when all of them share one outer index and end in `[1]`, they
  // are the wrapper's working cells and read best as `cell1`, `cell2`, …
  const nestedTokens = new Set();
  for (const found of text.matchAll(/X\[(\d+)\]\[(\d+)\]\[(\d+)\]/g)) nestedTokens.add(found[0]);
  const outers = new Set([...nestedTokens].map(token => /^X\[(\d+)\]/.exec(token)[1]));
  const singleOuter = outers.size === 1;
  for (const token of nestedTokens) {
    if (names.has(token)) continue;
    const found = /^X\[(\d+)\]\[(\d+)\]\[(\d+)\]$/.exec(token);
    if (!found) continue;
    names.set(token, singleOuter && found[3] === '1' ? `cell${found[2]}` : `x${found[1]}_${found[2]}_${found[3]}`);
  }

  const substitute = value => {
    let out = value;
    for (const [token, name] of names) {
      if (!token || token === name) continue;
      const pattern = new RegExp(`${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`, 'g');
      out = out.replace(pattern, name);
    }
    return out;
  };

  // 2. `string.char(104, 116, …)` with literal bytes is the string it builds.
  let folded = 0;
  const charCall = /string_char\(\s*(\d{1,3}(?:\s*,\s*\d{1,3})*)\s*\)/g;
  const fold = value => value.replace(charCall, (whole, list) => {
    const bytes = list.split(',').map(part => Number(part.trim()));
    if (bytes.some(byte => !Number.isInteger(byte) || byte < 0 || byte > 255)) return whole;
    const built = Buffer.from(bytes).toString('utf8');
    if (!built) return whole;
    if (/[^\x20-\x7e]/.test(built)) return whole;
    folded += 1;
    return luaString(built);
  });

  const output = [];
  let transitions = 0;
  let cleanups = 0;
  let shuffles = 0;
  let bindings = 0;
  // A cell that only stores a function (`X[146] = string.char`) is a binding: the
  // call sites now use the name, and the legend says where the name came from, so
  // the assignment itself is dropped instead of reading as `string_char =
  // string.char`.
  const bindingTargets = new Set([...assigned.keys()].filter(token => names.has(token))
    .map(token => names.get(token)));
  for (const raw of lines) {
    const line = raw;
    if (/^\s*$/.test(line) || /^\s*--/.test(line)) { output.push(line); continue; }

    // State transitions choose the next branch; they compute nothing used later.
    // `O, M = M, J(62333297, O)` is the same statement with the two registers
    // swapped on the way in, so the whole line is checked, not just its start.
    const transition = /^\s*(?:O|M)(?:\s*,\s*(?:O|M))*\s*=\s*(.+?)\s*;?\s*$/.exec(line);
    if (transition) {
      const values = splitTop(transition[1], ',');
      if (values.every(value => /^J\(/.test(value) || /^[OM]$/.test(value))
        && values.some(value => /^J\(/.test(value))) { transitions += 1; continue; }
    }
    // The cleanup at the end of the run only clears what the wrapper had set.
    if (/^\s*[A-Za-z_][\w.]*(?:\[\d+\]){0,3}\s*=\s*nil\s*;\s*$/.test(line) && /^(?:\s*)(?:X\[\d+\]|[A-Za-z_]\w*\[\d+\])\s*=/.test(line)) {
      cleanups += 1;
      continue;
    }

    const binding = /^\s*(X\[\d+\](?:\[\d+\]){0,2}|[A-Za-z_]\w*)\s*=\s*([A-Za-z_][\w.]*)\s*;\s*$/.exec(line);
    if (binding && names.has(binding[1]) && names.get(binding[1]) !== binding[2]) { bindings += 1; continue; }

    const body = line.replace(/\s*;\s*$/, '');
    const statement = /^\s*([^=]+?)\s*=\s*(.+)$/.exec(body);
    if (statement) {
      const targets = splitTop(statement[1], ',');
      const values = splitTop(statement[2], ',');
      const pure = targets.length >= 3 && targets.length === values.length
        && targets.every(target => isSimpleValue(target))
        && values.every(value => isSimpleValue(value));
      if (pure) {
        shuffles += 1;
        output.push(`  -- shuffle: ${substitute(body.trim())};`);
        continue;
      }
    }
    output.push(fold(substitute(line)));
  }

  // 3. The same constants are folded in the header notes, so the header does not
  //    quote a call the body has already turned into a string.
  const stats = { transitions, cleanups, shuffles, folded, bindings, names: legend.length };
  const header = [
    '-- readable view of the executed path',
    `-- removed: ${transitions} state transition(s), ${cleanups} cleanup statement(s) and`,
    `--         ${bindings} binding(s) — the wrapper's bookkeeping: a transition picks the next`,
    '--         branch, a cleanup only clears what the wrapper set, a binding only',
    '--         stores a function in a cell the legend already names, and none of',
    '--         them computes a value used later in the path.',
    `-- folded: ${folded} string(s) written as char codes, turned into the text they build;`,
    `--         ${legend.length} name(s) restored from the assignment that gave them.`,
    `-- shuffles: ${shuffles} pure rotation(s) kept as comments — they move values between`,
    '--         cells and change none of them.',
    '-- Everything else is the record itself: a code line here ran, in this order.',
    '',
    ...legend,
  ];
  return { text: [...header, '', ...output].join('\n'), stats };
}

module.exports = { makeReadable, luaString, splitTop };
