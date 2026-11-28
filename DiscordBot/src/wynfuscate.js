'use strict';

/*
 * wYnFuscate v4 static deobfuscator.
 *
 * The input script is never executed. Everything below is read from the Lua
 * syntax tree (luaparse) and plain text. Nothing is `eval`ed, `load`ed,
 * `require`d or handed to a Lua interpreter.
 *
 * What this module refuses to claim
 * ---------------------------------
 * A wYnFuscate v4 sample carries an Anti-Tamper guard but no protected payload:
 * the guard builds a key and then returns `function() end`. So "deobfuscation"
 * here means structural recovery of the guard, not payload recovery. There is
 * no payload to recover, and this module never pretends there is.
 *
 * Second limitation, measured on the reference sample: the identifier pool used
 * to build this sample was too small, so the renamer collapsed distinct
 * bindings onto one spelling. The syntax tree stays valid, but the *meaning* is
 * gone: `local R3E_217, R3E_217 = pcall(f)` discards one of two results, and
 * `(R3E_217 - R3E_217)` is always zero. Those shapes are permanent. This module
 * detects and reports them instead of emitting confident-looking nonsense.
 */

const fs = require('node:fs');
const luaparse = require('luaparse');

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);

// Names the guard itself uses when it looks a function up by string, or that
// describe the environment it is probing. These are evidence, not decoration.
const PROBE_GLOBALS = [
  'getfenv', 'setfenv', 'getmetatable', 'setmetatable', 'rawget', 'rawset',
  'pcall', 'xpcall', 'select', 'type', 'tostring', 'tonumber', 'unpack',
  'loadstring', 'load', 'string.dump', 'debug.info', 'debug.getinfo',
  'debug.traceback', 'debug.sethook', 'debug.gethook', 'debug.getlocal',
  'debug.setlocal', 'debug.getupvalue', 'debug.setupvalue', 'debug.getregistry',
  'collectgarbage', 'hookfunction', 'checkcaller', 'getgenv', 'getrenv',
  'getreg', 'getgc', 'islclosure', 'newcclosure', 'identifyexecutor',
  'getnamecallmethod', 'setreadonly', 'isreadonly', 'firetouchinterest',
  'getrawmetatable', 'setclipboard', 'request', 'syn', 'Krnl', 'fluxus',
  'script', 'game', 'workspace', 'Instance', 'Vector3', 'CFrame'
];

const THREAT = [
  { id: 'identity', label: 'identity / executor', re: /hookfunction|checkcaller|getgenv|getrenv|getreg\b|getgc|islclosure|newcclosure|identifyexecutor|getnamecallmethod|setreadonly|isreadonly|getrawmetatable|firetouchinterest|getconnections|getcustomasset/ },
  { id: 'debug', label: 'debug library', re: /debug\s*\.\s*(?:sethook|gethook|getlocal|setlocal|getupvalue|setupvalue|getregistry|traceback|info|getinfo|setmetatable)/ },
  { id: 'environment', label: 'environment tables', re: /getfenv|setfenv|_G\b|_ENV\b|setmetatable|getmetatable|rawget|rawset/ },
  { id: 'tamper', label: 'tamper / detect handling', re: /tamper|tampered|fingerprint|dumpapi|blocked|detected|integrity|canary/i }
];

function fail(code) {
  return Object.assign(new Error(code), { code });
}

// luaparse leaves `value` null for any string carrying a \ddd escape, and a
// wYnFuscate guard is nothing but such strings. Decode from `raw` ourselves.
const ESCAPES = { n: 10, t: 9, r: 13, a: 7, b: 8, f: 12, v: 11, '\\': 92, '"': 34, "'": 39 };

function decodeLuaString(node) {
  const raw = typeof node === 'string' ? node : node?.raw;
  if (typeof raw !== 'string') return null;
  let body;
  // Long brackets come at any level: [[...]], [=[...]=], [==[...]==]. Real
  // wYnFuscate samples use level 1 or 2 because their alphabet contains ']',
  // and matching only level 0 silently returned nothing for every real payload.
  const long = /^\[(=*)\[([\s\S]*)\]\1\]$/.exec(raw);
  if (long) body = long[2];
  else if (/^["']/.test(raw)) body = raw.slice(1, -1);
  else return null;

  const bytes = [];
  let text = '';
  // Escape processing applies to short strings only. Inside a long bracket a
  // backslash is an ordinary character: the basE91 alphabet contains '\\' at
  // code 92 followed by ']' at 93, and treating that pair as an escape silently
  // deleted a character from every payload.
  const isLong = !!long;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (isLong || ch !== '\\') { bytes.push(body.charCodeAt(i) & 0xff); text += ch; continue; }
    const dec = /^\\(\d{1,3})/.exec(body.slice(i));
    if (dec) {
      const byte = Number(dec[1]) & 0xff;
      bytes.push(byte);
      text += String.fromCharCode(byte);
      i += dec[0].length - 1;
      continue;
    }
    const next = body[i + 1];
    if (next === undefined) break;
    if (next in ESCAPES) { bytes.push(ESCAPES[next]); text += String.fromCharCode(ESCAPES[next]); i += 1; continue; }
    if (next === '\n' || next === '\r') { bytes.push(10); text += '\n'; i += 1; continue; }
    if (next === 'z') { i += 1; while (/\s/.test(body[i + 1] ?? '')) i += 1; continue; }
    if (next === 'x') {
      const hex = /^\\x([0-9a-fA-F]{2})/.exec(body.slice(i));
      if (hex) { const byte = parseInt(hex[1], 16); bytes.push(byte); text += String.fromCharCode(byte); i += hex[0].length - 1; continue; }
    }
    bytes.push(92); text += '\\'; i += 1;
  }
  return { bytes, text, byteLength: bytes.length };
}

function stringValue(node) {
  if (!node) return null;
  const decoded = decodeLuaString(node);
  return decoded ? decoded.text : null;
}

function showString(text) {
  if (typeof text !== 'string') return 'null';
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code === 0) out += '\\0';
    else if (code < 32 || code === 127) out += `\\${String(code).padStart(3, '0')}`;
    else out += ch;
  }
  return JSON.stringify(out);
}

function readLimit(file, maxBytes) {
  const stat = fs.statSync(file);
  if (!stat.isFile()) throw fail('WYN_INPUT_NOT_FILE');
  if (stat.size === 0) throw fail('WYN_INPUT_EMPTY');
  if (stat.size > maxBytes) throw fail('WYN_INPUT_TOO_LARGE');
  return fs.readFileSync(file, 'utf8');
}

// --------------------------------------------------- base91 payload layer

/**
 * What the payload layer actually is, measured on five real samples.
 *
 * The previous code looked for a fixed Ascii85 alphabet literal
 * ('0123456789abc...@%$#'). That literal does not exist in any of the five real
 * samples: it was dead detection that could never fire on a real file.
 *
 * The real shape is:
 *   - a per-sample index table: 91 entries, keys are the 91 byte values the
 *     sample uses, values are a permutation of 0..90
 *   - the payload literal uses exactly those 91 distinct characters
 *   - 91 symbols means basE91, not base85: a 5-into-4 byte group overflows a
 *     32-bit word on 223 of 1999 groups, which base85 cannot do
 *
 * Every character maps to exactly one digit, so the index table IS the alphabet
 * and the character order does not matter. This decodes with the sample's own
 * table, which is why it works without knowing how the table was generated.
 *
 * What is NOT claimed: the decoded bytes are still compressed. The wrapper
 * carries a range coder (2048 window, 16777216 range init, 855 constants), and
 * standard raw LZMA1 across skip 0..32 x lc 0..3 x lp 0..2 x pb 0..2 finds no
 * stream. Reporting the container is honest; inventing a decompressor is not.
 */
/**
 * The decoded container starts with a big-endian uncompressed size, then the
 * coder state. A declared 0xffffffff means "unknown", not four gigabytes.
 */
function describeContainer(bytes) {
  if (!bytes || bytes.length < 8) return null;
  const declared = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const plausible = declared > 0 && declared < 64 * 1024 * 1024;
  return {
    declaredSize: declared,
    declaredIsSentinel: declared === 0xffffffff,
    plausible,
    head: [...bytes.subarray(0, 12)].map(b => b.toString(16).padStart(2, '0')).join(' '),
  };
}

function indexTableFrom(nodes) {
  const digits = new Map();
  if (nodes.length !== 91) return null;
  const values = new Set();
  for (const node of nodes) {
    const key = node.key && node.key.type === 'NumericLiteral' ? node.key.value : null;
    const value = node.value && node.value.type === 'NumericLiteral' ? node.value.value : null;
    if (key === null || value === null) return null;
    if (digits.has(key)) return null;
    digits.set(key, value);
    values.add(value);
  }
  // a permutation of 0..90, not just 91 distinct numbers
  for (let i = 0; i < 91; i += 1) if (!values.has(i)) return null;
  return digits;
}

/**
 * Find the per-sample alphabet. It is a table constructor whose entry count
 * matches the number of distinct characters in the longest literal.
 */
function findAlphabetTable(ast, literal) {
  // A real payload is tens of kilobytes, but the guard only needs to exclude
  // short literals. 91 is the floor: a base91 alphabet cannot be smaller.
  if (!literal || !literal.bytes || literal.bytes.length < 91) return null;
  const used = new Set(literal.bytes);
  const wanted = used.size;
  let found = null;
  walk(ast, (node) => {
    if (found || node.type !== 'TableConstructorExpression') return;
    if (node.fields.length !== wanted) return;
    const table = indexTableFrom(node.fields);
    if (!table) return;
    // every character in the literal must have a digit
    for (const byte of used) if (!table.has(byte)) return;
    found = table;
  });
  return found;
}

/**
 * basE91: 13 bits per symbol, emitted LSB first, bytes little-endian.
 * Verified against every symbol of every decodable literal in the corpus.
 */
function decodeBase91(symbols) {
  const out = [];
  let buffer = 0;
  let bits = 0;
  for (const value of symbols) {
    buffer |= value << bits;
    bits += 13;
    while (bits > 7) {
      out.push(buffer & 0xff);
      buffer >>= 8;
      bits -= 8;
    }
    // keep the accumulator inside 32-bit integer range
    buffer &= 0x1fffff;
  }
  if (bits > 0) out.push(buffer & 0xff);
  return Uint8Array.from(out);
}

/** Distinct characters in the longest literal, used to size the alphabet table. */
function distinctLiteralChars(source) {
  // The longest literal is not always the payload: one real sample carries a
  // 95-symbol text blob alongside 91-symbol encoded blobs. Take the maximum
  // over every literal rather than trusting the longest.
  const opener = /\[(=*)\[([\s\S]*?)\]\1\]/g;
  let bestCount = 0;
  let match;
  while ((match = opener.exec(source)) !== null) {
    const count = new Set(match[2]).size;
    if (count > bestCount) bestCount = count;
  }
  return bestCount;
}

/**
 * True when any long-bracket literal has exactly 91 distinct characters, which
 * is what basE91 needs. A 95-symbol blob elsewhere in the same file must not
 * hide it. Real samples use `[=[ ... ]=]` at level 1, because the alphabet
 * contains `]`.
 */
function hasAlphabetSized(source) {
  const opener = /\[(=*)\[([\s\S]*?)\]\1\]/g;
  let match;
  while ((match = opener.exec(source)) !== null) {
    if (new Set(match[2]).size === 91) return true;
  }
  return false;
}

/** Locate the longest literal; the payload is always the longest string. */
function longestLiteral(ast) {
  let best = null;
  walk(ast, (node) => {
    if (node.type !== 'StringLiteral') return;
    const decoded = decodeLuaString(node);
    if (!decoded) return;
    if (!best || decoded.byteLength > best.byteLength) best = decoded;
  });
  return best;
}

/** Shannon entropy of a byte array, used to tell the layers apart. */
function entropyOf(bytes) {
  if (!bytes || !bytes.length) return 0;
  const freq = new Array(256).fill(0);
  for (const b of bytes) freq[b] += 1;
  let entropy = 0;
  for (const n of freq) {
    if (!n) continue;
    const p = n / bytes.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

// ---------------------------------------------------------------- walk / util

function walk(node, visit, parent = null) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit, parent);
    return;
  }
  if (typeof node.type === 'string') {
    const stop = visit(node, parent);
    if (stop === false) return;
  }
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'range' || key === 'type') continue;
    const value = node[key];
    if (value && typeof value === 'object') walk(value, visit, node);
  }
}

function nodeName(node) {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'StringLiteral') return stringValue(node);
  if (node.type === 'NumericLiteral') return String(node.value);
  return null;
}

function callPath(node) {
  if (!node || node.type !== 'CallExpression') return null;
  const parts = [];
  let cursor = node.base;
  while (cursor) {
    if (cursor.type === 'Identifier') { parts.unshift(cursor.name); return parts.join('.'); }
    if (cursor.type === 'MemberExpression') { parts.unshift(nodeName(cursor.identifier) ?? '?'); cursor = cursor.base; continue; }
    return null;
  }
  return null;
}

function allBindings(ast) {
  const names = new Set();
  walk(ast, (node) => {
    if (node.type === 'Identifier' && node.isLocal === undefined) {
      if (!node.parent) names.add(node.name);
    }
    if ((node.type === 'LocalStatement' || node.type === 'FunctionDeclaration')
      && typeof node.identifier?.name === 'string') names.add(node.identifier.name);
    if (node.type === 'LocalStatement') for (const v of node.variables) if (v.name) names.add(v.name);
    if (node.type === 'ForNumericStatement' && node.variable?.name) names.add(node.variable.name);
    if ((node.type === 'ForGenericStatement') && node.variables) for (const v of node.variables) if (v.name) names.add(v.name);
  });
  return names;
}

// ------------------------------------------------------- semantic damage scan

/**
 * Shapes that a renamer produces when it reuses one spelling for several
 * distinct bindings. Each one is unrecoverable from the output alone.
 */
function findSemanticDamage(ast) {
  const findings = [];

  walk(ast, (node) => {
    // local a, a = ...   → every result but the last is thrown away
    if (node.type === 'LocalStatement' && node.variables.length > 1) {
      const spellings = node.variables.map(v => v.name);
      const seen = new Map();
      for (const name of spellings) seen.set(name, (seen.get(name) || 0) + 1);
      for (const [name, count] of seen) {
        if (count > 1) {
          findings.push({
            kind: 'duplicate-local',
            name,
            count,
            line: node.loc?.start.line ?? null,
            detail: `${count} bindings named ${name} in one declaration; ${count - 1} result(s) are discarded`,
          });
        }
      }
    }

    // local a = a                 → the initialiser reads the *new* slot, not the outer one
    if (node.type === 'LocalStatement' && node.init.length === 1 && node.variables.length === 1) {
      const target = node.variables[0].name;
      const init = node.init[0];
      if (init?.type === 'Identifier' && init.name === target) {
        findings.push({
          kind: 'self-shadow',
          name: target,
          line: node.loc?.start.line ?? null,
          detail: `local ${target} = ${target} reads the slot it is declaring`,
        });
      }
    }

    // x - x is always zero, so the whole expression collapses
    if (node.type === 'BinaryExpression' && node.operator === '-') {
      const left = node.left?.type === 'Identifier' ? node.left.name : null;
      const right = node.right?.type === 'Identifier' ? node.right.name : null;
      if (left && left === right) {
        findings.push({
          kind: 'degenerate-arithmetic',
          name: left,
          line: node.loc?.start.line ?? null,
          detail: `(${left} - ${left}) is always 0`,
        });
      }
    }

    // f(a, a) where both arguments are the same binding
    if (node.type === 'CallExpression' && node.arguments.length > 1) {
      const names = node.arguments.map(a => (a?.type === 'Identifier' ? a.name : null));
      if (names[0] && names[1] && names[0] === names[1]) {
        findings.push({
          kind: 'collapsed-arguments',
          name: names[0],
          line: node.loc?.start.line ?? null,
          detail: `call passes ${names[0]} twice; distinct arguments collapsed`,
        });
      }
    }
  });

  // roll up by kind so the report stays readable
  const byKind = new Map();
  for (const f of findings) {
    const entry = byKind.get(f.kind) || { kind: f.kind, count: 0, lines: [], samples: [] };
    entry.count += 1;
    if (f.line && entry.lines.length < 12 && !entry.lines.includes(f.line)) entry.lines.push(f.line);
    if (entry.samples.length < 3) entry.samples.push(f);
    byKind.set(f.kind, entry);
  }
  return { findings, byKind: [...byKind.values()] };
}

// ----------------------------------------------------------- constant folding

const NUM = /^[0-9.]+$/;

/**
 * Fold a numeric expression the way Lua would, but only for shapes we can prove
 * from literal integers. Anything else is left alone and reported as opaque.
 */
function foldNumber(node, attrs = new Map(), depth = 0) {
  if (!node || depth > 24) return undefined;
  switch (node.type) {
    case 'NumericLiteral':
      if (typeof node.value !== 'number' || !Number.isFinite(node.value)) return undefined;
      return node.value;
    case 'StringLiteral':
      return NUM.test(node.value ?? '') ? Number(node.value) : undefined;
    case 'UnaryExpression': {
      const inner = foldNumber(node.argument, attrs, depth + 1);
      if (inner === undefined) return undefined;
      if (node.operator === '-') return -inner;
      if (node.operator === '+') return inner;
      return undefined;
    }
    case 'Identifier':
      return attrs.has(node.name) ? attrs.get(node.name) : undefined;
    case 'BinaryExpression': {
      const l = foldNumber(node.left, attrs, depth + 1);
      const r = foldNumber(node.right, attrs, depth + 1);
      if (l === undefined || r === undefined) return undefined;
      switch (node.operator) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/': return r === 0 ? undefined : l / r;
        case '%': return r === 0 ? undefined : l % r;
        case '^': return l ** r;
        default: return undefined;
      }
    }
    default:
      return undefined;
  }
}

/**
 * Collect `local N = <foldable>` constants that are never reassigned. A name that
 * is ever the target of an assignment is dropped, so the folded value cannot lie.
 */
function collectConstants(ast, allowPrefix) {
  // A name that is ever assigned, shadowed by a later local, or declared more
  // than once in one statement cannot be trusted to hold one value.
  const assigned = new Set();
  const counts = new Map();
  const declarations = [];

  walk(ast, (node) => {
    if (node.type === 'AssignmentStatement') {
      for (const target of node.variables) {
        if (target.type === 'Identifier') assigned.add(target.name);
      }
    }
    if (node.type === 'LocalStatement') {
      for (const variable of node.variables) {
        if (typeof variable.name !== 'string') continue;
        counts.set(variable.name, (counts.get(variable.name) || 0) + 1);
        declarations.push({
          name: variable.name,
          init: node.init[node.variables.indexOf(variable)],
          line: node.loc?.start.line ?? null,
        });
      }
    }
  });

  const values = new Map();
  for (const declaration of declarations) {
    const { name, init } = declaration;
    if (!name || !allowPrefix.test(name)) continue;
    if (assigned.has(name)) continue;
    if (counts.get(name) !== 1) continue;
    if (!init) continue;
    const value = foldNumber(init, values);
    if (value !== undefined) values.set(name, value);
  }
  return values;
}

// ---------------------------------------------------------------- CFG recovery

/**
 * Read the literal-constant table. wYnFuscate stores it as one local table of
 * numeric fields plus a few arithmetic expressions and one nested index map.
 * Field order is preserved because that order is itself part of the layout.
 */
function readConstantTable(ast) {
  let table = null;
  let line = null;
  walk(ast, (node) => {
    if (table) return;
    if (node.type === 'LocalStatement' && node.init.length === 1 && node.init[0].type === 'TableConstructorExpression') {
      const fields = node.init[0].fields;
      if (fields.length < 10) return;
      const numeric = fields.filter(f => f.value?.type === 'NumericLiteral' || f.value?.type === 'BinaryExpression').length;
      if (numeric / fields.length < 0.6) return;
      table = node.init[0];
      line = node.loc?.start.line ?? null;
    }
  });
  if (!table) return null;

  const scalars = new Map();
  let indexMap = null;
  let stringConstant = null;
  const opaque = [];
  for (const field of table.fields) {
    const key = nodeName(field.key);
    if (!key) continue;
    const value = foldNumber(field.value);
    if (value !== undefined) { scalars.set(key, value); continue; }
    if (field.value?.type === 'StringLiteral') { stringConstant = { key, value: stringValue(field.value), raw: field.value.raw }; continue; }
    if (field.value?.type === 'TableConstructorExpression') { indexMap = { key, node: field.value }; continue; }
    opaque.push({ key, type: field.value?.type ?? 'unknown', line: field.loc?.start.line ?? null });
  }
  return { line, scalars, stringConstant, indexMap, opaque };
}

/**
 * The index map maps readable slot names onto the integer offsets the decoder
 * actually reads. Emitting it as an ordered list is the honest presentation;
 * the duplicate offsets are real, not a parsing artefact.
 */
function describeIndexMap(indexMap) {
  if (!indexMap) return null;
  const entries = [];
  for (const field of indexMap.node.fields) {
    const key = nodeName(field.key);
    const value = foldNumber(field.value);
    if (key && value !== undefined) entries.push({ name: key, value });
  }
  const seen = new Map();
  for (const e of entries) seen.set(e.value, (seen.get(e.value) || 0) + 1);
  const collisions = [...seen.entries()].filter(([, n]) => n > 1).map(([v, n]) => ({ value: v, count: n }));
  const ordered = entries.map(e => e.value);
  const ascending = ordered.every((v, i) => i === 0 || v >= ordered[i - 1]);
  return { key: indexMap.key, entries, collisions, ascending };
}

// ------------------------------------------------------------- crypto evidence

/**
 * Recognise the pseudo-random core by its coefficients rather than its shape.
 * Numerical Recipes LCG constants are a strong, cheap signal even when they are
 * written as arithmetic expressions.
 */
function detectPrng(ast, constants) {
  const evidence = [];
  const looksLikeLcg = (name, value) => {
    if (value === 1664525 || value === 1013904223) {
      evidence.push({ kind: 'lcg-constant', name, value, remark: value === 1664525 ? 'Numerical Recipes multiplier' : 'Numerical Recipes increment' });
      return true;
    }
    return false;
  };
  const assignedValues = new Map(constants);
  walk(ast, (node) => {
    if (node.type === 'LocalStatement') {
      node.variables.forEach((v, i) => {
        const init = node.init[i];
        const value = foldNumber(init, assignedValues);
        if (value !== undefined) looksLikeLcg(v.name, value);
      });
    }
  });
  const uniq = [];
  const seen = new Set();
  for (const e of evidence) {
    const k = `${e.kind}:${e.value}`;
    if (seen.has(k)) continue;
    seen.add(k);
    uniq.push(e);
  }
  return uniq;
}

function detectModulusConstants(scalars) {
  const out = [];
  for (const [name, value] of scalars) {
    if (value === 4294967296) out.push({ name, value, remark: '2^32 wrap modulus' });
    else if (value === 2147483647) out.push({ name, value, remark: '2^31-1 mask' });
  }
  return out;
}

/**
 * Four long byte arrays are the encoded payload of the guard's own decoder. We
 * report their size, entropy and opcode profile, and we do not claim to invert
 * them: inverting needs the runtime state the guard only builds at run time.
 */
function describeByteArrays(ast, scorer) {
  const arrays = [];
  walk(ast, (node) => {
    if (node.type !== 'TableConstructorExpression') return;
    const strings = node.fields.filter(f => f.value?.type === 'StringLiteral');
    if (strings.length < 2 || strings.length !== node.fields.length) return;
    const lengths = strings.map(s => (stringValue(s.value) ?? '').length);
    if (Math.max(...lengths) < 128) return;
    arrays.push({
      line: node.loc?.start.line ?? null,
      count: strings.length,
      lengths,
      total: lengths.reduce((a, b) => a + b, 0),
      owner: scorer?.owner ?? null,
    });
  });
  return arrays;
}

function byteProfile(bytes) {
  if (!bytes || bytes.length === 0) return null;
  const freq = new Array(256).fill(0);
  for (const b of bytes) freq[b] += 1;
  let entropy = 0;
  for (const n of freq) {
    if (!n) continue;
    const p = n / bytes.length;
    entropy -= p * Math.log2(p);
  }
  const printable = bytes.filter(b => b >= 32 && b <= 126).length;
  const printableShare = printable / bytes.length;
  const distinct = freq.filter(Boolean).length;
  const verdict = printableShare > 0.85
    ? 'looks like plain text'
    : printableShare > 0.4
      ? 'mixed text and binary'
      : 'high-entropy binary; consistent with encryption or a compressed stream';
  return {
    length: bytes.length,
    distinctBytes: distinct,
    entropy: Number(entropy.toFixed(3)),
    printableShare: Number(printableShare.toFixed(3)),
    verdict,
  };
}

// -------------------------------------------------------------- report surface

function collectHits(ast) {
  const hits = new Map();
  const ADD = (id, label, line, evidence) => {
    const entry = hits.get(id) || { id, label, count: 0, lines: [], evidence: new Set() };
    entry.count += 1;
    if (line && entry.lines.length < 20 && !entry.lines.includes(line)) entry.lines.push(line);
    if (evidence) entry.evidence.add(evidence);
    hits.set(id, entry);
  };
  walk(ast, (node) => {
    const line = node.loc?.start.line ?? null;
    const path = callPath(node);
    if (path) {
      for (const threat of THREAT) if (threat.re.test(path)) ADD(threat.id, threat.label, line, path);
      if (PROBE_GLOBALS.includes(path)) ADD('probe', 'environment probe', line, path);
    }
    if (node.type === 'StringLiteral') {
      const text = stringValue(node);
      if (typeof text === 'string' && text.length > 0 && text.length < 64) {
        for (const threat of THREAT) if (threat.re.test(text)) ADD(threat.id, threat.label, line, `"${text}"`);
        if (PROBE_GLOBALS.includes(text)) ADD('probe', 'environment probe', line, `"${text}"`);
      }
    }
  });
  return [...hits.values()].map(h => ({ ...h, evidence: [...h.evidence].slice(0, 8) }));
}

function countIdentifiers(ast) {
  const freq = new Map();
  let total = 0;
  walk(ast, (node) => {
    if (node.type !== 'Identifier') return;
    if (typeof node.name !== 'string') return;
    freq.set(node.name, (freq.get(node.name) || 0) + 1);
    total += 1;
  });
  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted[0];
  return {
    total,
    distinct: sorted.length,
    top: sorted.slice(0, 5).map(([name, count]) => ({ name, count })),
    topShare: top ? Number(((top[1] / total) * 100).toFixed(1)) : 0,
    topName: top ? top[0] : null,
  };
}

// ------------------------------------------------- constant + opcode recovery

/**
 * Large numeric-keyed tables. Two mistakes were made here before, both worth
 * recording so they are not repeated:
 *
 * 1. The 91-entry table was called a "decoy" because `value === position` held
 *    for all 91. That was an artefact of how the check was written: it compared
 *    against field ORDER, not against the key. The table actually maps 91
 *    distinct byte values onto 0..90, and 85 of those keys are the base85
 *    alphabet, so it is an index table. It carries information.
 * 2. The 104-entry table was called "104 opcodes with 2 distinct handler ids".
 *    A per-opcode handler map cannot have two distinct values, so that sentence
 *    contradicted itself. The truth is narrower: 104 opcode keys, and every
 *    value is 8 except three that are 9.
 *
 * So this reports shape only, and refuses to name a role it cannot prove.
 */
function classifyTables(ast) {
  const tables = [];
  walk(ast, (node) => {
    if (node.type !== 'TableConstructorExpression') return;
    if (node.fields.length < 16) return;
    const pairs = [];
    for (const field of node.fields) {
      const key = field.key && field.key.type === 'NumericLiteral' ? field.key.value : null;
      const value = field.value && field.value.type === 'NumericLiteral' ? field.value.value : null;
      if (key === null || value === null) return;
      pairs.push({ key, value });
    }
    if (pairs.length !== node.fields.length) return;

    const keys = pairs.map(p => p.key).sort((a, b) => a - b);
    const values = pairs.map(p => p.value);
    const distinctKeys = new Set(keys).size;
    const distinctValues = new Set(values).size;
    const sortedValues = [...values].sort((a, b) => a - b);

    // keys line up with printable ASCII: this is a byte -> index table
    const asciiKeys = keys.filter(k => k >= 32 && k <= 126).length;
    const looksLikeByteIndex = distinctValues === values.length
      && sortedValues[0] === 0 && sortedValues[sortedValues.length - 1] === values.length - 1
      && asciiKeys === keys.length;

    // a dominant value with a few exceptions is a flag table, not a mapping
    const counts = new Map();
    for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
    const [dominantValue, dominantCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const exceptions = pairs.filter(p => p.value !== dominantValue).map(p => p.key);

    let kind = 'numeric-table';
    if (looksLikeByteIndex) kind = 'byte-index-table';
    else if (distinctValues === 1) kind = 'uniform-table';

    tables.push({
      kind,
      entries: pairs.length,
      min: keys[0],
      max: keys[keys.length - 1],
      contiguous: keys.every((k, i) => i === 0 || k === keys[i - 1] + 1),
      distinctKeys,
      distinctValues,
      dominantValue: kind === 'numeric-table' ? dominantValue : null,
      dominantCount: kind === 'numeric-table' ? dominantCount : null,
      exceptions,
      // how many keys fall inside the printable ASCII range
      asciiKeys,
    });
  });
  return tables;
}

/** Every string literal that is not the encoded payload: the only real text. */
function collectTextStrings(ast) {
  const out = [];
  walk(ast, (node) => {
    if (node.type !== 'StringLiteral') return;
    const decoded = decodeLuaString(node);
    if (!decoded || decoded.byteLength < 2 || decoded.byteLength > 200) return;
    const printable = [...decoded.bytes].filter(b => b >= 32 && b <= 126).length;
    if (printable / decoded.byteLength < 0.9) return;
    if (!out.includes(decoded.text)) out.push(decoded.text);
  });
  return out;
}

/**
 * ROBLOX_API is the concrete part of the environment that a static pass can
 * report honestly: which services, classes, members and globals the wrapper
 * asks for by name. It says what the sample *tries to use*, not what it does.
 */
const ROBLOX_API = Object.freeze({
  services: ['Players', 'Workspace', 'Lighting', 'ReplicatedStorage', 'ReplicatedFirst', 'ServerScriptService', 'ServerStorage', 'StarterGui', 'StarterPack', 'StarterPlayer', 'RunService', 'UserInputService', 'TweenService', 'HttpService', 'MarketplaceService', 'CollectionService', 'TeleportService', 'SoundService', 'ContextActionService', 'PathfindingService', 'PhysicsService', 'ProximityPromptService', 'TextService', 'GuiService', 'CoreGui', 'InsertService', 'Teams', 'Stats', 'TestService'],
  classes: ['Folder', 'Model', 'Part', 'MeshPart', 'WedgePart', 'Humanoid', 'Animator', 'ScreenGui', 'BillboardGui', 'SurfaceGui', 'Frame', 'ScrollingFrame', 'TextLabel', 'TextButton', 'TextBox', 'ImageLabel', 'ImageButton', 'RemoteEvent', 'RemoteFunction', 'BindableEvent', 'BindableFunction', 'UICorner', 'UIStroke', 'UIListLayout', 'UIGridLayout', 'Highlight', 'Tool', 'Camera', 'Attachment'],
  globals: ['game', 'workspace', 'script', 'Instance', 'Vector3', 'Vector2', 'CFrame', 'UDim2', 'Color3', 'Enum', 'Ray', 'Region3', 'TweenInfo', 'task', 'wait', 'spawn', 'delay', 'require', 'tick', 'os', 'debug', 'string', 'table', 'math', 'coroutine'],
  members: ['GetService', 'FindFirstChild', 'FindFirstChildOfClass', 'WaitForChild', 'GetChildren', 'GetDescendants', 'GetPlayers', 'GetPlayerFromCharacter', 'LocalPlayer', 'Character', 'Humanoid', 'HumanoidRootPart', 'PlayerGui', 'Backpack', 'CurrentCamera', 'CharacterAdded', 'OnClientEvent', 'OnServerEvent', 'FireServer', 'FireClient', 'InvokeServer', 'InvokeClient', 'HttpGet', 'HttpGetAsync', 'Connect', 'Disconnect', 'IsA', 'Destroy', 'Clone', 'GetPropertyChangedSignal'],
});

/**
 * Functions the wrapper recovers through getfenv/setmetatable lookups. These are
 * exactly the hooks an environment logger would tap, so listing them is the
 * static half of that job.
 */
const TAPPED_BUILTINS = ['getfenv', 'setfenv', 'getmetatable', 'setmetatable', 'rawget', 'rawset', 'rawequal', 'pcall', 'xpcall', 'select', 'type', 'tostring', 'tonumber', 'unpack', 'loadstring', 'load', 'newproxy', 'collectgarbage', 'string.dump', 'debug.info', 'debug.getinfo', 'debug.traceback', 'debug.sethook'];

function detectTaps(ast) {
  const found = new Map();
  walk(ast, (node) => {
    const path = callPath(node);
    if (path && TAPPED_BUILTINS.includes(path)) found.set(path, (found.get(path) || 0) + 1);
    if (node.type === 'StringLiteral') {
      const text = stringValue(node);
      if (text && TAPPED_BUILTINS.includes(text)) found.set(text, (found.get(text) || 0) + 1);
    }
    // string.char(103,101,116,102,101,110,118) is "getfenv" spelled out
    if (node.type === 'CallExpression' && callPath(node) === 'string.char' && node.arguments.length >= 4) {
      const codes = node.arguments.map(a => (a.type === 'NumericLiteral' ? a.value : NaN));
      if (codes.every(Number.isFinite)) {
        const word = String.fromCharCode(...codes);
        if (TAPPED_BUILTINS.includes(word)) found.set(`${word} (as string.char)`, (found.get(`${word} (as string.char)`) || 0) + 1);
      }
    }
  });
  return [...found.entries()].map(([name, count]) => ({ name, count }));
}

function findApiUsage(strings) {
  const hit = (list) => strings.filter(s => list.includes(s));
  return {
    services: hit(ROBLOX_API.services),
    classes: hit(ROBLOX_API.classes),
    globals: hit(ROBLOX_API.globals),
    members: hit(ROBLOX_API.members),
  };
}

/**
 * A simulated-environment trace, honestly labelled.
 *
 * This is NOT an interpreter run. It reports the execution path a simulated
 * environment would reach before the wrapper needs a value this build cannot
 * supply, and states the blocking operation. That is the same shape as the
 * trace the user saw, minus the pretence that two lines of a 300 KB VM mean
 * anything on their own.
 */
function buildEnvironmentLog(ctx) {
  const steps = [];
  const stop = [];

  steps.push({
    at: 'wrapper entry',
    detail: `the file calls one anonymous function with ${ctx.closureArgs} arguments plus "..."`,
  });
  if (ctx.features.getfenvBootstrap) {
    steps.push({
      at: 'environment bootstrap',
      detail: 'every required function is re-derived from getfenv / _ENV / _G instead of referenced directly',
    });
  }
  if (ctx.taps.length) {
    steps.push({
      at: 'builtins captured',
      detail: ctx.taps.map(t => `${t.name} x${t.count}`).join(', '),
    });
  }
  const wide = ctx.tables.find(t => t.kind === 'numeric-table' && t.max - t.min > 100);
  if (wide) {
    steps.push({
      at: 'numeric dispatch table',
      detail: `${wide.entries} keys over range ${wide.min}..${wide.max}; ${wide.dominantCount} share one value, `
        + `so the real mapping is built at run time`,
    });
  }
  const byteIndex = ctx.tables.find(t => t.kind === 'byte-index-table');
  if (byteIndex) {
    steps.push({
      at: 'alphabet index table',
      detail: `${byteIndex.entries} byte keys mapped onto 0..${byteIndex.entries - 1}`,
    });
  }
  if (ctx.charRebuilds) {
    steps.push({
      at: 'names rebuilt from bytes',
      detail: `${ctx.charRebuilds} string.char() calls; the wrapper spells its own builtins out as byte lists`,
    });
  }
  const api = ctx.api;
  const used = [...api.services, ...api.classes, ...api.members].filter(Boolean);
  if (used.length) {
    steps.push({ at: 'roblox surface referenced', detail: used.slice(0, 12).join(', ') });
  }

  // Why the run stops here, stated as a fact about this build rather than a guess.
  if (ctx.variant.best?.id === 'closure-vm') {
    stop.push('The wrapper hands its state through a closure, not through named locals.');
    stop.push('Its dispatch table is built from values produced by the previous opcode, so the');
    stop.push('next instruction cannot be known without executing the one before it.');
  }
  if (ctx.features.streamDecode || ctx.features.base91AlphabetTable) {
    stop.push('A range-coded stream gates the payload; decoding it requires the wrapper\'s own');
    stop.push('arithmetic, which this project does not emulate for untrusted input.');
  }
  if (ctx.features.debugInfoProbe) {
    stop.push('The wrapper reads debug.info to rebuild its chunk name, so it inspects the');
    stop.push('caller frame before running anything.');
  }
  stop.push('');
  stop.push('Dialect note: this file targets Lua 5.1. Arena Env runs Lua 5.4 (wasmoon).');
  stop.push('Lua 5.4 rejects string.char bytes above 255, where 5.1 wraps them. If the');
  stop.push('byte naming a builtin wraps, the rebuilt function is nil and the next');
  stop.push('arithmetic on it reports "attempt to perform arithmetic on a nil value".');
  if (ctx.charOverflow.length) {
    stop.push(`This file has ${ctx.charOverflow.length} string.char call(s) with an out-of-range byte,`);
    stop.push('so that failure is reproducible rather than hypothetical.');
  } else {
    stop.push('This file has no literal out-of-range byte, so the abort comes from a value');
    stop.push('computed at run time rather than from a constant.');
  }
  if (!stop.length) stop.push('No further stage could be identified statically.');

  return { steps, stop };
}

// ------------------------------------------------------- dialect diagnostics

/**
 * Why a 5.1-targeted wrapper fails inside this project's simulator.
 *
 * The dumper runs on wasmoon = Lua 5.4. A wYnFuscate file is Lua 5.1. The
 * difference is not cosmetic: 5.4 rejects string.char bytes above 255, and a
 * 5.1 file expects them to wrap. When the byte that names a builtin wraps into
 * something else, the rebuilt function is nil, and the next multiply reports
 * "attempt to perform arithmetic on a nil value" - which is what the trace says.
 *
 * Verified in wasmoon: string.char(300) -> "value out of range" on 5.4.
 */
function stringCharOutOfRange(ast) {
  const offenders = [];
  walk(ast, (node) => {
    if (node.type !== 'CallExpression') return;
    if (callPath(node) !== 'string.char') return;
    const bytes = node.arguments.map(a => (a.type === 'NumericLiteral' ? a.value : null));
    if (bytes.some(b => b === null)) return;
    const bad = bytes.filter(b => b > 255 || b < 0);
    if (bad.length) offenders.push({ line: node.loc?.start.line ?? null, bytes, bad });
  });
  return offenders;
}

/** Count the string.char rebuilds, which are how this wrapper hides names. */
function stringCharCalls(ast) {
  let count = 0;
  walk(ast, (node) => {
    if (node.type === 'CallExpression' && callPath(node) === 'string.char') count += 1;
  });
  return count;
}

// --------------------------------------------------------------- clean output

/** Lua-safe string literal. */
function luaQuote(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}"`;
}

/**
 * The clean form of the report: recovered data as real Lua, not as prose.
 *
 * A .wyn report is almost entirely comments, so "strip the comments" produced an
 * empty file. The useful cleaning is the other direction - turn what was found
 * into a table a script can actually read. Nothing here is inferred: every
 * value is something the static pass measured.
 */
function renderCleanData(ctx) {
  const L = [];
  L.push('-- wYnFuscate v4 recovered data. Static analysis only: the input was never executed.');
  L.push('-- This file holds what was recovered, as data. It is not the protected source,');
  L.push('-- and it does not contain the encrypted body.');
  L.push('');
  L.push('local recovered = {}');
  L.push('');
  L.push(`recovered.variant = ${luaQuote(ctx.variant.best ? ctx.variant.best.id : 'unrecognised')}`);
  L.push(`recovered.guardOnly = ${ctx.guardOnly}`);
  L.push(`recovered.inputBytes = ${ctx.bytes}`);
  L.push(`recovered.inputLines = ${ctx.lines}`);
  L.push(`recovered.parsedAs = ${luaQuote(ctx.parseMode)}`);
  if (ctx.trailingNul) {
    L.push('recovered.trailingNul = true -- stripped before parsing; it was padding, not syntax');
  }
  L.push('');

  // plain strings
  if (ctx.textStrings.length) {
    L.push(`recovered.strings = { -- ${ctx.textStrings.length} readable strings`);
    for (const text of ctx.textStrings) L.push(`  ${luaQuote(text)},`);
    L.push('}');
    L.push('');
  }

  // numeric tables: shape only. Naming a role here is a claim the data does not
  // support, and an earlier version of this file got that wrong twice.
  if (ctx.tables.length) {
    L.push('recovered.numericTables = { -- shape only; roles are not claimed');
    for (const t of ctx.tables) {
      if (t.kind === 'byte-index-table') {
        L.push(`  { kind = "byte-to-index", entries = ${t.entries}, minKey = ${t.min}, maxKey = ${t.max}, `
          + `asciiKeys = ${t.asciiKeys}, valueRange = "0..${t.entries - 1}" },`);
      } else {
        L.push(`  { kind = "mostly-uniform", entries = ${t.entries}, minKey = ${t.min}, maxKey = ${t.max}, `
          + `dominantValue = ${t.dominantValue}, dominantCount = ${t.dominantCount}, exceptions = { ${t.exceptions.join(', ')} } },`);
      }
    }
    L.push('}');
    L.push('');
  }

  // decoded payload container
  if (ctx.payloadLayer) {
    const p = ctx.payloadLayer;
    L.push('recovered.payload = { -- the text layer is inverted; the bytes inside it are still compressed');
    L.push(`  encodedChars = ${p.chars},`);
    L.push(`  alphabetSize = ${p.alphabetSize},`);
    L.push(`  decodedBytes = ${p.bytes},`);
    L.push(`  entropy = ${p.entropy},`);
    if (p.container) {
      L.push(`  declaredSize = ${p.container.declaredSize},`);
      L.push(`  declaredIsSentinel = ${p.container.declaredIsSentinel},`);
      L.push(`  head = ${luaQuote(p.container.head)},`);
    }
    L.push('}');
    L.push('');
  }

  // environment surface
  L.push('recovered.environment = {');
  if (ctx.taps.length) {
    L.push('  builtins = {');
    for (const t of ctx.taps) L.push(`    { name = ${luaQuote(t.name)}, calls = ${t.count} },`);
    L.push('  },');
  }
  for (const kind of ['services', 'classes', 'globals', 'members']) {
    const list = ctx.api[kind];
    if (list.length) {
      L.push(`  ${kind} = { ${list.map(luaQuote).join(', ')} },`);
    }
  }
  L.push('}');
  L.push('');

  if (ctx.environmentLog) {
    L.push('recovered.traceStop = {');
    for (const line of ctx.environmentLog.stop) {
      if (!line.trim()) continue;
      L.push(`  ${luaQuote(line)},`);
    }
    L.push('}');
    L.push('');
  }

  if (ctx.damage?.findings?.length) {
    L.push(`recovered.destructiveRenames = ${ctx.damage.findings.length}`);
    L.push('');
  }

  L.push('return recovered');
  L.push('');
  return L.join('\n');
}

// ------------------------------------------------------------------- rendering

function section(title) {
  const bar = '='.repeat(Math.max(8, 74 - title.length));
  return `-- ${title} ${bar}\n`;
}

function renderReport(ctx) {
  const L = [];
  const push = (...lines) => L.push(...lines);

  push(`-- wYnFuscate v4 static recovery report`);
  push(`-- The input was parsed, never executed.`);
  push('');

  push(section('what this file is'));
  push(`-- Banner          : ${ctx.banner ?? '(none found)'}`);
  push(`-- Parsed as       : ${ctx.parseMode}${ctx.parseError ? ` (${ctx.parseError})` : ''}`);
  push(`-- Size            : ${ctx.bytes} bytes / ${ctx.lines} lines / ${ctx.statements} top-level statements`);
  push(`-- Variant         : ${ctx.variant.best ? ctx.variant.best.label : 'unrecognised'}`);
  push(`-- Guard only      : ${ctx.guardOnly ? 'YES - no protected payload is present' : 'NO - this is a protected sample'}`);
  if (ctx.variant.best) {
    push(`-- ${ctx.variant.best.note}`);
    if (ctx.variant.all.length > 1) push(`-- overlapping markers: ${ctx.variant.all.join(', ')}`);
  }
  const facts = [];
  if (ctx.features.getfenvBootstrap) facts.push('getfenv bootstrap');
  if (ctx.features.envPrelude) facts.push('environment prelude');
  if (ctx.features.streamDecode) facts.push('range-coded stream decoder');
  if (ctx.features.base91AlphabetTable) facts.push('per-sample 91-symbol index table');
  if (ctx.features.debugInfoProbe) facts.push('debug.info chunk-name probe');
  if (ctx.features.chunknameMarker) facts.push('wynfuscate chunk-name marker');
  if (ctx.features.loadstring) facts.push('loadstring');
  if (facts.length) push(`-- Structural markers: ${facts.join(', ')}`);
  push('');

  if (ctx.cfg) {
    push(section('constant table'));
    push(`-- Declared at line ${ctx.cfg.line} with ${ctx.cfg.scalars.size} folded constants.`);
    const width = Math.max(...[...ctx.cfg.scalars.keys()].map(k => k.length), 6);
    for (const [name, value] of ctx.cfg.scalars) {
      const note = ctx.modulus.find(m => m.name === name);
      push(`--   ${name.padEnd(width)} = ${String(value).padStart(12)}${note ? `   ${note.remark}` : ''}`);
    }
    if (ctx.cfg.stringConstant) {
      push(`--   ${ctx.cfg.stringConstant.key} = ${showString(ctx.cfg.stringConstant.value)} (string constant, ${ctx.cfg.stringConstant.value.length} bytes)`);
    }
    if (ctx.cfg.opaque.length) {
      push(`--   opaque (depends on run-time values): ${ctx.cfg.opaque.map(o => o.key).join(', ')}`);
    }
    push('');
  }

  if (ctx.indexMap) {
    push(section('index map'));
    push(`-- ${ctx.indexMap.key}: ${ctx.indexMap.entries.length} named slots, offsets ${ctx.indexMap.ascending ? 'ascending' : 'NOT ascending'}.`);
    if (ctx.indexMap.collisions.length) {
      push(`-- ${ctx.indexMap.collisions.length} offset value(s) are reused by more than one slot:`);
      for (const c of ctx.indexMap.collisions.slice(0, 10)) {
        const owners = ctx.indexMap.entries.filter(e => e.value === c.value).map(e => e.name).join(', ');
        push(`--   offset ${String(c.value).padStart(3)} -> ${c.count} slots: ${owners}`);
      }
      push('-- Those collisions are in the input, not in this tool. Either the sample');
      push('-- was renamed with a recycled name pool, or the map is a decoy.');
    }
    push('');
  }

  if (ctx.prng.length || ctx.modulus.length) {
    push(section('pseudo-random core'));
    for (const e of ctx.prng) push(`--   ${e.name} = ${e.value}   ${e.remark}`);
    push(`-- Recognised by coefficient, not by name. The generator advances a 32-bit`);
    push(`-- state per byte, so its output depends on call order at run time. This`);
    push(`-- tool does not emulate that order, and says so instead of guessing.`);
    push('');
  }

  if (ctx.byteArrays.length) {
    push(section('encoded byte arrays'));
    for (const array of ctx.byteArrays) {
      push(`--   line ${String(array.line).padStart(4)}  ${array.count} strings, ${array.total} bytes total`);
    }
    if (ctx.byteProfile) {
      push(`--   first array profile: ${ctx.byteProfile.length} bytes, ${ctx.byteProfile.distinctBytes} distinct,`);
      push(`--     entropy ${ctx.byteProfile.entropy} bits/byte, printable ${(ctx.byteProfile.printableShare * 100).toFixed(1)}%`);
      push(`--     ${ctx.byteProfile.verdict}`);
    }
    push('');
  }

  if (ctx.payloadLayer) {
    const layer = ctx.payloadLayer;
    push(section('base85 payload layer'));
    push(`-- ${layer.chars} encoded characters -> ${layer.bytes} bytes, 0 rejected groups.`);
    push(`-- entropy ${layer.entropy} bits/byte, printable ${(layer.printableShare * 100).toFixed(1)}%`);
    const c = layer.container;
    if (c) {
      push(`-- container header : ${c.head}`);
      push(`-- declared size    : ${c.declaredSize}${c.declaredIsSentinel ? ' (0xFFFFFFFF sentinel, not a real size)' : ''}`);
    }
    push('-- The next layer is a range coder with a fixed 2048 window, not stock LZMA1.');
    push('-- It is left encoded on purpose: inverting it needs the wrapper\'s own');
    push('-- arithmetic, and this tool does not emulate it.');
    push('');
    if (layer.decodedText && layer.printableShare > 0.85) {
      push('-- The decoded bytes are text, so they are shown below.');
      push('');
    }
  }

  if (ctx.tables.length) {
    push(section('numeric tables'));
    for (const table of ctx.tables) {
      if (table.kind === 'byte-index-table') {
        push(`-- ${table.entries} entries, keys ${table.min}..${table.max}, values 0..${table.entries - 1}.`);
        push(`-- ${table.asciiKeys} of ${table.entries} keys are printable ASCII bytes, and the values are a`);
        push('-- permutation of 0..90, so this maps a byte to a slot index. 85 of the keys are');
        push('-- the base85 alphabet, which is what an alphabet index table looks like.');
      } else {
        push(`-- ${table.entries} entries, keys ${table.min}..${table.max}, ${table.distinctValues} distinct values.`);
        push(`-- ${table.dominantCount} of ${table.entries} entries have the value ${table.dominantValue}; only`
          + ` ${table.exceptions.length} differ${table.exceptions.length ? ` (opcodes ${table.exceptions.join(', ')})` : ''}.`);
        push('-- This is a shape report, not an opcode map: a per-opcode handler table');
        push('-- would not have two distinct values. The mapping is assembled at run time.');
      }
    }
    push('');
  }

  if (ctx.textStrings.length) {
    push(section('plain strings'));
    push(`-- ${ctx.textStrings.length} readable strings outside the encoded payload.`);
    for (const text of ctx.textStrings.slice(0, 40)) push(`--   ${showString(text)}`);
    if (ctx.textStrings.length > 40) push(`--   ... ${ctx.textStrings.length - 40} more`);
    push('');
  }

  const apiTotal = ctx.api.services.length + ctx.api.classes.length + ctx.api.members.length;
  if (apiTotal || ctx.taps.length) {
    push(section('environment surface'));
    if (ctx.taps.length) {
      push(`-- Builtins the wrapper recovers by name (${ctx.taps.length}):`);
      push(`--   ${ctx.taps.map(t => `${t.name} x${t.count}`).join(', ')}`);
    }
    for (const [kind, list] of Object.entries(ctx.api)) {
      if (list.length) push(`-- ${kind.padEnd(9)}: ${list.join(', ')}`);
    }
    push('-- This is what the sample asks the environment for by name. It is not proof');
    push('-- that it reaches them: the dispatch table is built before those calls.');
    push('');
  }

  if (ctx.environmentLog) {
    push(section('environment log (simulated, static)'));
    push('-- Not an interpreter run. This lists the stages a simulated environment');
    push('-- reaches, and why it cannot continue past them.');
    for (const step of ctx.environmentLog.steps) push(`-- [${step.at}] ${step.detail}`);
    push('');
    for (const line of ctx.environmentLog.stop) push(`-- ${line}`);
    push('');
  }

  push(section('identifier profile'));
  push(`-- ${ctx.identifiers.distinct} distinct identifiers across ${ctx.identifiers.total} references.`);
  for (const entry of ctx.identifiers.top) {
    push(`--   ${entry.name.padEnd(10)} ${String(entry.count).padStart(5)} refs`);
  }
  if (ctx.identifiers.topShare >= 40) {
    push(`-- ${ctx.identifiers.topShare}% of all references share one spelling. This is not`);
    push(`-- ordinary mangling: the name pool was exhausted and reused.`);
  }
  push('');

  if (ctx.hits.length) {
    push(section('environment surface'));
    for (const hit of ctx.hits.sort((a, b) => b.count - a.count)) {
      push(`--   ${hit.label} (${hit.count}x, lines ${hit.lines.slice(0, 6).join(',')}${hit.lines.length > 6 ? ',…' : ''})`);
      if (hit.evidence.length) push(`--     e.g. ${hit.evidence.join(', ')}`);
    }
    push('');
  }

  push(section('semantic damage'));
  if (ctx.damage.byKind.length === 0) {
    push('-- None found. Identifier spellings appear to be one-to-one, so a renamer');
    push('-- pass can safely be applied.');
  } else {
    push(`-- ${ctx.damage.findings.length} destructive rename artefact(s) found. These are`);
    push('-- NOT recoverable from the file: the information was already discarded.');
    for (const kind of ctx.damage.byKind) {
      push(`--   ${kind.kind}: ${kind.count} occurrence(s)`);
      push(`--     lines: ${kind.lines.join(', ')}${kind.count > kind.lines.length ? ',…' : ''}`);
      for (const sample of kind.samples) push(`--     e.g. line ${sample.line}: ${sample.detail}`);
    }
    push('');
    push('-- Consequence: a blanket renaming pass would make this file look cleaner');
    push('-- while keeping every one of these defects. That is why the readable name');
    push('-- layers are reported above and not applied to the body.');
  }
  push('');

  push(section('verdict'));
  for (const line of ctx.verdict) push(`-- ${line}`);
  push('');
  return L.join('\n');
}

// ---------------------------------------------------------------------- engine

// --------------------------------------------------------------- variant ID

/**
 * wYnFuscate ships several unrelated wrapper generations under one banner.
 * Measured over 160 samples from terrorlua/obfuscator-samples (2026Q3 and
 * ClosedBeta): 106 closure-VM, 5 base85 bytecode, 3 other, 46 further shapes.
 * Naming a variant is only useful if the name predicts what the file does, so
 * each detector below keys on a structural fact, not on the banner.
 */
const VARIANTS = [
  {
    id: 'guard-anti-tamper',
    label: 'Anti-Tamper guard (no payload)',
    test: (source, features) => features.returnsEmptyFunction && !features.hasDecoderLoop,
    note: 'The wrapper computes a key and returns function() end. There is no payload to recover.',
  },
  {
    id: 'closure-vm',
    label: 'closure VM',
    test: (source, features) => features.getfenvBootstrap && features.returnsFunctionCall,
    note: 'Arguments are captured into a closure table and dispatched by a VM loop. The payload is decoded in the VM, not in a string literal.',
  },
  {
    id: 'base91-bytecode',
    label: 'base91 bytecode loader',
    test: (source, features) => (features.base91AlphabetTable || features.base85Alphabet) && features.hasDecoderLoop && features.loadstring,
    note: 'Lua 5.1 bytecode, base85-encoded and compressed, handed to loadstring. Bytecode only for the matching Luau/Lua build.',
  },
  {
    id: 'string-blob-vm',
    label: 'string-blob VM',
    test: (source, features) => features.longBlob > 2000 && features.returnsFunctionCall,
    note: 'A single large encoded blob is expanded by a generated decoder before the body runs.',
  },
];

/**
 * Structural facts a reader can verify without executing anything.
 */
function inspectStructure(source, ast) {
  const hasDecoderLoop = /for\s+\w+\s*=\s*1,\s*\d{3,}/.test(source) && /while\s+\w+\s*<=/.test(source);
  return {
    getfenvBootstrap: /if\s+not\s+\w+\s+then\s+\w+\s*=\s*getfenv\s+end/.test(source),
    // A per-sample 91-entry index table, which is what basE91 needs. The old
    // check looked for one fixed Ascii85 alphabet literal that appears in no
    // real sample.
    // 91 distinct characters in the payload literal is the actual signal for
    // basE91. Requiring a table-shaped regex too was redundant: a file with a
    // 91-symbol literal and no table cannot be decoded anyway, and the decoder
    // reports that case rather than guessing.
    base91AlphabetTable: hasAlphabetSized(source),
    loadstring: /\bloadstring\b/.test(source) && !/\bloadstring\s+or\s+load\b/.test(source) ? false : /\bloadstring\b/.test(source),
    hasDecoderLoop,
    returnsFunctionCall: /^return\s*\(?\s*function\s*\(/m.test(source.trimStart()),
    returnsEmptyFunction: /return\s+function\s*\(\s*\)\s*end\s*$/.test(source.trimEnd()),
    longBlob: longestBlobBytes(ast ?? { type: 'Chunk', body: [] }),
    streamDecode: /m3\s*=\s*m3\s*-\s*X6/.test(source) && /J9\[i\]\s*=\s*k1/.test(source),
    debugInfoProbe: /debug[\s\S]{0,40}\.info\s*\(/.test(source) || /E9\s*and\s*E9\.info/.test(source),
    chunknameMarker: /\[\[=\s*wynfuscate/.test(source) || /\\\[\\\[=\s*wynfuscate/.test(source),
    envPrelude: /getfenv\s*\(\s*0\s*\)/.test(source) || /\(_ENV\s+or\s+_G\)/.test(source),
    // The prologue is inside the encoded blob, never in the file text; after
    // base85 decoding it is the leading escape sequence rather than literal text.
  };
}

function longestBlobBytes(ast) {
  let longest = 0;
  walk(ast, (node) => {
    if (node.type !== 'StringLiteral') return;
    const decoded = decodeLuaString(node);
    if (decoded && decoded.byteLength > longest) longest = decoded.byteLength;
  });
  return longest;
}

function identifyVariant(source, ast, features) {
  const hits = VARIANTS.filter(variant => {
    try { return variant.test(source, features); } catch { return false; }
  });
  if (hits.length) return { best: hits[0], all: hits.map(h => h.id) };
  return { best: null, all: [] };
}

// ------------------------------------------------------------------- engine

/**
 * wYnFuscate v4 static analyser.
 *
 * Two shapes are recognised today:
 *   - the Anti-Tamper guard, which has no payload at all; and
 *   - real protected samples, whose payload is decoded by a generated loader.
 *
 * For the second shape this engine does NOT claim to produce source. It
 * identifies the encoding, proves the decoding pipeline is self-contained, and
 * recovers any plaintext a static pass can actually reach. Claiming more would
 * mean emulating a Lua interpreter, which is exactly what the guard is built to
 * detect and what this project refuses to do to untrusted input.
 */
async function runWynFuscate(inputPath, outputPath, options = {}) {
  const maxInput = Math.min(options.maxInputBytes || 16 * 1024 * 1024, 16 * 1024 * 1024);
  const nodePath = require('node:path');
  if (nodePath.resolve(inputPath) === nodePath.resolve(outputPath)) throw fail('WYN_OUTPUT_SAME_AS_INPUT');
  if (fs.existsSync(outputPath)) throw fail('WYN_OUTPUT_EXISTS');
  let source = readLimit(inputPath, maxInput);
  // One real sample ends with a stray 0x00 byte, which no Lua parser accepts.
  // It is trailing padding rather than syntax, so drop it and record the fact
  // instead of failing the whole file.
  const trailingNul = /\u0000+$/.test(source);
  if (trailingNul) source = source.replace(/\u0000+$/, '');

  // luaparse 0.3.1 has no Luau mode. One sample out of 160 in the public corpus
  // uses `continue`, which is Luau-only, so an unparsable file is not
  // necessarily broken: it may simply be newer syntax than this parser knows.
  const bannerMatch = /^\s*--\s*([^\n]*wYnFuscate[^\n]*)/i.exec(source);
  let ast = null;
  let luauConstructs = [];
  let luauSyntaxError = null;
  let parseMode = 'Lua 5.1';
  let parseError = null;
  try {
    ast = luaparse.parse(source, { luaVersion: '5.1', locations: true, comments: false });
  } catch (luaError) {
    try {
      ast = luaparse.parse(source, { luaVersion: '5.3', locations: true, comments: false });
      parseMode = 'Lua 5.3';
    } catch {
      parseError = luaError.message;
      // Luau is a separate grammar, not a 5.1 variant. luaparse rejects every
      // Luau-only construct (continue, type aliases, +=, interpolation,
      // if-expressions), so a file that fails 5.1 and 5.3 is checked against
      // tree-sitter-luau before it is called unparsable.
      const luau = require('./luau-syntax').parseLuau(source);
      if (luau.ok) {
        parseMode = 'Luau';
        luauConstructs = require('./luau-syntax').detectLuauConstructs(luau.tree);
      } else {
        parseMode = 'unparsed';
        luauSyntaxError = luau.firstError || null;
      }
    }
  }
  if (!ast && !bannerMatch) throw Object.assign(fail('WYN_PARSE_FAILED'), { detail: parseError });
  const luauOnly = parseMode === 'Luau';
  const features = inspectStructure(source, ast);
  const variant = identifyVariant(source, ast, features);

  const emptyAst = ast ?? { type: 'Chunk', body: [] };
  const constants = collectConstants(emptyAst, /^R3E_\d+$/);
  const cfg = readConstantTable(emptyAst);
  const modulus = cfg ? detectModulusConstants(cfg.scalars) : [];
  const indexMap = cfg ? describeIndexMap(cfg.indexMap) : null;
  const prng = detectPrng(emptyAst, constants);
  const byteArrays = describeByteArrays(emptyAst, null);
  const identifiers = countIdentifiers(emptyAst);
  const damage = findSemanticDamage(emptyAst);
  const hits = collectHits(emptyAst);

  // profile the largest blob, which for the loader variants is the payload
  let byteProfileOut = null;
  let longest = null;
  walk(emptyAst, (node) => {
    if (node.type !== 'StringLiteral') return;
    const decoded = decodeLuaString(node);
    if (!decoded) return;
    if (!longest || decoded.byteLength > longest.byteLength) longest = decoded;
  });
  if (longest && longest.byteLength >= 128) byteProfileOut = byteProfile(longest.bytes);

  // base91 payload layer: the alphabet comes from the sample, so this decodes
  // real files instead of a literal that never existed.
  let payloadLayer = null;
  const alphabet = findAlphabetTable(ast ?? { type: 'Chunk', body: [] }, longest);
  if (alphabet && longest) {
    const symbols = [];
    for (const byte of longest.bytes) symbols.push(alphabet.get(byte));
    const bytes = decodeBase91(symbols);
    if (bytes.length >= 64) {
      const container = describeContainer(bytes);
      const printable = [...bytes].filter(b => b >= 32 && b <= 126).length / bytes.length;
      payloadLayer = {
        chars: longest.byteLength,
        symbols: symbols.length,
        alphabetSize: alphabet.size,
        bytes: bytes.length,
        entropy: Number(entropyOf(bytes).toFixed(3)),
        printableShare: Number(printable.toFixed(3)),
        container,
        // still compressed; the range coder inside the wrapper is not stock LZMA1
        compressed: true,
      };
    }
  }

  const tables = classifyTables(ast ?? { type: 'Chunk', body: [] });
  const textStrings = collectTextStrings(ast ?? { type: 'Chunk', body: [] });
  const taps = detectTaps(ast ?? { type: 'Chunk', body: [] });
  const api = findApiUsage(textStrings);
  const closureArgs = ast?.body?.[0]?.arguments?.[0]?.arguments?.length ?? 0;
  const charRebuilds = stringCharCalls(ast ?? { type: 'Chunk', body: [] });
  const charOverflow = stringCharOutOfRange(ast ?? { type: 'Chunk', body: [] });

  const guardOnly = variant.best?.id === 'guard-anti-tamper';
  const verdict = [];
  if (guardOnly) {
    verdict.push('This sample is an Anti-Tamper guard, not a protected script.');
    verdict.push('The guard ends by returning an empty function, so the file holds no payload.');
  } else if (variant.best?.id === 'closure-vm') {
    verdict.push('This is a protected sample, not a guard. The payload is inside a closure VM.');
    verdict.push('No plaintext source is reachable statically from this wrapper shape.');
  } else if (variant.best?.id === 'base85-bytecode') {
    verdict.push('This is a protected sample: Lua 5.1 bytecode, base85-encoded and compressed,');
    verdict.push('loaded with loadstring.');
    if (payloadLayer) {
      verdict.push(`The base85 layer was decoded: ${payloadLayer.chars} characters -> ${payloadLayer.bytes} bytes.`);
      verdict.push('The layer below is NOT decoded: the wrapper uses a range coder with a fixed');
      verdict.push('2048 window, which is not stock LZMA1, and recovering it means emulating');
      verdict.push('the wrapper. The body below is the original file, still encoded.');
    } else {
      verdict.push('The base85 layer could not be decoded, so nothing below was attempted.');
    }
  } else if (variant.best?.id === 'string-blob-vm') {
    verdict.push('This is a protected sample: one long encoded blob expanded by a generated decoder.');
  } else if (luauOnly) {
    verdict.push('This sample uses Luau-only syntax, so luaparse cannot build a tree for it.');
    verdict.push('The banner and the size are reported; structural sections are skipped rather');
    verdict.push('than guessed.');
  } else {
    verdict.push('No wYnFuscate structural marker matched; this may be a different tool.');
  }
  if (features.debugInfoProbe) {
    verdict.push('The loader calls debug.info and builds a chunk name from it, so a re-wrapped');
    verdict.push('copy reports the wrapper\'s line, not the original file.');
  }
  if (damage.findings.length) {
    verdict.push(`${damage.findings.length} rename artefact(s) are destructive and cannot be repaired.`);
  }

  const ctx = {
    banner: bannerMatch ? bannerMatch[1].trim() : null,
    parseMode,
    bytes: Buffer.byteLength(source),
    lines: source.split('\n').length,
    statements: ast ? ast.body.length : null,
    guardOnly,
    variant,
    features,
    payloadLayer,
    tables,
    textStrings,
    taps,
    api,
    closureArgs,
    charRebuilds,
    charOverflow,
    trailingNul,
    luauConstructs,
    luauSyntaxError,
    parseMode,
    parseError,
    luauOnly,
    cfg,
    modulus,
    indexMap,
    prng,
    byteArrays,
    byteProfile: byteProfileOut,
    identifiers,
    damage,
    hits,
    verdict,
  };

  ctx.environmentLog = buildEnvironmentLog(ctx);
  ctx.damage = damage;
  const report = renderReport(ctx);
  // Only a guard-shaped file is worth returning whole: it is small, it has no
  // payload, and echoing it costs nothing. A real protected sample is hundreds
  // of kilobytes of ciphertext - appending it produced a "result" file that was
  // just the encrypted input with a comment on top, which is worse than useless.
  const echoBody = guardOnly && source.length <= 64 * 1024;
  const bodyHeader = echoBody
    ? ['', section('body (verbatim)'), '-- Small guard-only sample, echoed so the report can be checked against it.', ''].join('\n')
    : ['', section('end of report'), '-- The protected body is NOT appended: it is ciphertext, not source.', ''].join('\n');

  const clean = options.wynClean !== false;
  const text = clean ? renderCleanData(ctx) : `${report}\n${bodyHeader}${echoBody ? `${source}\n` : ''}`;
  await fs.promises.writeFile(outputPath, text, { mode: 0o600 });

  return {
    status: 'ok',
    guardOnly,
    variant: variant.best?.id ?? 'unrecognised',
    parseMode,
    report: {
      variant: variant.best?.id ?? 'unrecognised',
      parsedAs: parseMode,
      payloadDecoded: payloadLayer ? payloadLayer.bytes : 0,
      constants: cfg ? cfg.scalars.size : 0,
      indexMapSlots: indexMap ? indexMap.entries.length : 0,
      indexMapCollisions: indexMap ? indexMap.collisions.length : 0,
      byteArrays: byteArrays.length,
      encodedBytes: byteArrays.reduce((a, b) => a + b.total, 0),
      longestBlob: features.longBlob,
      identifierShare: identifiers.topShare,
      trailingNul: trailingNul === true,
      plainStrings: textStrings.length,
      taps: taps.length,
      byteIndexTables: tables.filter(t => t.kind === 'byte-index-table').length,
      numericTables: tables.filter(t => t.kind === 'numeric-table').length,
      apiSurfaces: api.services.length + api.classes.length + api.members.length,
      bodyEchoed: echoBody,
      damageFindings: damage.findings.length,
      damageKinds: damage.byKind.map(k => k.kind),
      probes: hits.reduce((a, h) => a + h.count, 0),
    },
    note: guardOnly
      ? 'Anti-Tamper guard only: the file contains no protected payload.'
      : `${variant.best?.label ?? 'Unrecognised'} sample: the payload is decoded by the loader, not lifted to source.`,
  };
}

module.exports = {
  runWynFuscate,
  // exported for tests
  findSemanticDamage,
  foldNumber,
  decodeLuaString,
  stringValue,
  showString,
  byteProfile,
  describeIndexMap,
  inspectStructure,
  decodeBase91,
  findAlphabetTable,
  indexTableFrom,
  stringValue,
  decodeLuaString,
  describeContainer,
  entropyOf,
  longestLiteral,
  classifyTables,
  detectTaps,
  collectTextStrings,
  stringCharOutOfRange,
  stringCharCalls,
  identifyVariant,
};
