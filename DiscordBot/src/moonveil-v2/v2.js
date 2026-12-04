'use strict';
// MoonVeil 2.x constants pass.
//
// 2.x is a different machine from the 1.4.x builds `.mnv` dumps: the chunk is a
// single `return ({ ... }):H(...)` whose table holds the machine (decoders, the
// dispatcher, the generated handler bodies) and whose every operand is fetched
// through a lazy cache: `a.i[-22952] or a:j(23282, 56511, -22952)`. The cached
// value is produced by a decoder that is a pure function of its literal
// arguments — `bit32.bxor(b, K1) - bit32.bxor(c, K2)` and friends — so the
// operand can be read without running the program at all.
//
// This module does exactly that: scan the chunk (lexically, because 2.0.15 and
// later hand the decoders `0b…` operands that a Lua 5.1 parser rejects), find
// every cache-or-decode site, ask the file's own decoder for each site's value
// under `luau`, and rewrite the sites as literals. Nothing else changes, so the
// result is the same program: the same dispatch, the same generated bodies,
// with readable numbers instead of decoder calls. It is not a decompiler, and
// the reply says so; what it does guarantee is that what ships still runs.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const luaparse = require('luaparse');
const { runMoonveilProcess } = require('../moonveil-sandbox');
const sandbox = require('./luau-sandbox');

const VERSION_RE = /MoonVeil\s+(2\.[0-9][0-9a-z.\-]*)/i;
const MAX_SITES = 8000;
const DEFAULT_TIMEOUT_MS = 120000;
const MAX_PROBE_OUTPUT = 8 * 1024 * 1024;

const fail = (code, message) => Object.assign(new Error(message || code), { code });

// A chunk that has been through a cleaner loses the banner comment, so the
// family cannot be read from a comment that is no longer there. The machine's
// shape still is: every 2.x build hands over one table literal it immediately
// calls (`return({ … }):H(…)`), while 1.4.x is a prologue followed by a VM
// table. Head and tail are checked together so a fragment of one build cannot
// be taken for the other.
const SHAPE_HEAD = /^\s*(?:--[^\n]*\n\s*)*return\s*\(?\s*\{/;
const SHAPE_TAIL = /\}\s*\)?\s*:\s*[A-Za-z_]\w*\s*\(/;

/** Whether the source is shaped like a 2.x chunk, banner or no banner. */
function looksLike2x(source) {
  const text = String(source ?? '');
  if (!SHAPE_HEAD.test(text)) return false;
  return SHAPE_TAIL.test(text.slice(-4096));
}

/** The 2.x banner version, or null when the chunk does not claim to be 2.x. */
function versionOf(source) {
  const text = String(source ?? '');
  const hit = VERSION_RE.exec(text.slice(0, 4096));
  if (hit) return hit[1];
  // Unbannered: the shape is the evidence, and `2.x` is all it can honestly say
  // without inventing a build number the chunk never carried.
  return looksLike2x(text) ? '2.x' : null;
}

// A Luau number, which is more than a Lua 5.1 one: `0x1f`, `0b1011`, `1_000`,
// and the usual decimal and exponent forms. Written once and used everywhere a
// literal may appear, because 2.0.15 and later hand the decoders binary
// operands (`a:c(0b11100, …)`).
const NUM = String.raw`-?(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9]+)?)`;
const SITE_RE = new RegExp(
  String.raw`(?<![\w.])a\.([A-Za-z_]\w*)\[\s*(${NUM})\s*\]\s*or\s*a:([A-Za-z_]\w*)\(\s*(${NUM})\s*,\s*(${NUM})\s*,\s*(${NUM})\s*\)`,
  'g',
);

/** The value of a Luau numeric literal, or null when it is not one. */
function luaNumber(text) {
  const raw = String(text).replace(/_/g, '');
  const negative = raw.startsWith('-');
  const body = negative ? raw.slice(1) : raw;
  const value = Number(body);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

/**
 * The source with every string and comment blanked out, offsets preserved.
 *
 * The chunks carry an 80 KiB packed payload inside one string literal, so a
 * regex over the raw text would happily match inside it. Blanking keeps the
 * offsets so a match can be spliced into the original, and keeps the shapes
 * that matter (code) intact.
 */
function sanitize(source) {
  const out = Array.from(source);
  let i = 0;
  const blank = from => { for (let j = from; j < i; j += 1) if (out[j] !== '\n') out[j] = ' '; };
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '-' && next === '-') {
      const from = i;
      const long = /^\[(=*)\[/.exec(source.slice(i + 2, i + 200));
      if (long) {
        const close = `]${long[1]}]`;
        const end = source.indexOf(close, i + 2 + long[0].length);
        i = end === -1 ? source.length : end + close.length;
      } else {
        const end = source.indexOf('\n', i);
        i = end === -1 ? source.length : end;
      }
      blank(from);
      continue;
    }
    if (ch === '"' || ch === "'") {
      const from = i;
      i += 1;
      while (i < source.length) {
        if (source[i] === '\\') { i += 2; continue; }
        if (source[i] === ch) { i += 1; break; }
        i += 1;
      }
      blank(from);
      continue;
    }
    if (ch === '[') {
      const long = /^\[(=*)\[/.exec(source.slice(i, i + 200));
      if (long) {
        const from = i;
        const close = `]${long[1]}]`;
        const end = source.indexOf(close, i + long[0].length);
        i = end === -1 ? source.length : end + close.length;
        blank(from);
        continue;
      }
    }
    i += 1;
  }
  return out.join('');
}

/**
 * The machine table of `return ({ ... }):H(...)`.
 *
 * The pass needs the table alone — not the `:H(...)` call that runs the
 * program — so the decoders can be asked for operands without the payload
 * being executed. The cut is found on the blanked source, so a payload string
 * that happens to contain `:H(` cannot move it.
 */
function machineTableText(source) {
  const code = sanitize(source);
  const open = code.indexOf('return');
  if (open === -1) return null;
  const start = code.indexOf('(', open);
  if (start === -1) return null;
  // The table is the expression the chunk returns, so it ends at the paren that
  // closes the one the return opens. The call after it is `:H(...)` in 2.0.5 but
  // `:F(...)`, `:P(...)` and `:T(...)` in later builds, so the name is not the
  // thing to look for.
  let depth = 0;
  let end = -1;
  for (let i = start; i < code.length; i += 1) {
    const ch = code[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) { end = i; break; }
    }
  }
  if (end === -1) return null;
  return { text: source.slice(start, end + 1), code };
}

/** Every `a.<cache>[k] or a:<decoder>(x, y, k)` site, in source order. */
function collectDecodeSites(source) {
  const located = machineTableText(source);
  if (!located) {
    throw Object.assign(fail('MNV_V2_UNSUPPORTED', 'This 2.x chunk is not in the shape the constants pass reads.'),
      { detail: 'no machine table' });
  }
  const sites = [];
  const seen = new Set();
  SITE_RE.lastIndex = 0;
  let match;
  while ((match = SITE_RE.exec(located.code)) !== null) {
    const [whole, cache, cacheKeyText, decoder, xText, yText, keyText] = match;
    const key = luaNumber(keyText);
    const cacheKey = luaNumber(cacheKeyText);
    // The cache key and the decoder key are the same operand; a pair where
    // they differ is some other construct and is left alone.
    if (key === null || cacheKey === null || key !== cacheKey) continue;
    const x = luaNumber(xText);
    const y = luaNumber(yText);
    if (x === null || y === null) continue;
    const start = match.index;
    const end = start + whole.length;
    if (seen.has(start)) continue;
    seen.add(start);
    sites.push({ start, end, cache, decoder, args: [x, y, key] });
  }
  return { table: located.text, sites, total: sites.length };
}

/** Hex so a decoded string survives the trip back through a text channel. */
function probeSource(tableText, sites) {
  const lines = [
    // The generated probe calls into a table that came from a member's file, so
    // it runs behind `luau-sandbox` like every other chunk here: no `require`,
    // `debug`, `io`, `dofile` or `os.execute` before the first line of it.
    sandbox.preamble().trimEnd(),
    'local realFormat, realGsub, realByte, realConcat, realTostring, realType, realPcall, realPrint',
    '  = string.format, string.gsub, string.byte, table.concat, tostring, type, pcall, print',
    'local machine = (' + tableText + ')',
    'local out = {}',
    'local function hex(value)',
    '  return (realGsub(value, ".", function(c) return realFormat("%02x", realByte(c)) end))',
    'end',
    'local function report(id, decoder, x, y, key)',
    '  local fn = machine[decoder]',
    '  if realType(fn) ~= "function" then out[#out + 1] = id .. "\\tM" return end',
    '  local ok, value = realPcall(fn, machine, x, y, key)',
    '  if not ok then out[#out + 1] = id .. "\\tE\\t" .. hex(realTostring(value):sub(1, 120)) return end',
    '  local kind = realType(value)',
    '  if kind == "number" then out[#out + 1] = id .. "\\tN\\t" .. realFormat("%.17g", value)',
    '  elseif kind == "string" then out[#out + 1] = id .. "\\tS\\t" .. hex(value)',
    '  elseif kind == "boolean" then out[#out + 1] = id .. "\\tB\\t" .. realTostring(value)',
    '  elseif kind == "nil" then out[#out + 1] = id .. "\\tnil"',
    '  else out[#out + 1] = id .. "\\tX\\t" .. kind end',
    'end',
  ];
  sites.forEach((site, index) => {
    const args = site.args.map(arg => (Object.is(arg, -0) ? '-0' : String(arg)));
    lines.push(`report(${index}, ${JSON.stringify(site.decoder)}, ${args.join(', ')})`);
  });
  lines.push('realPrint(realConcat(out, "\\n"))');
  return lines.join('\n') + '\n';
}

function parseProbeOutput(text, sites) {
  const values = new Map();
  for (const line of String(text ?? '').split('\n')) {
    if (!line.trim()) continue;
    const [id, kind, payload] = line.split('\t');
    const index = Number(id);
    if (!Number.isInteger(index) || index < 0 || index >= sites.length) continue;
    if (kind === 'N') {
      const value = Number(payload);
      if (Number.isFinite(value)) values.set(index, { kind, literal: payload.trim() || String(value) });
    } else if (kind === 'S') {
      values.set(index, { kind, literal: luaString(Buffer.from(String(payload || ''), 'hex').toString('latin1')) });
    } else if (kind === 'B') {
      values.set(index, { kind, literal: String(payload).trim() === 'true' ? 'true' : 'false' });
    } else if (kind === 'nil') {
      values.set(index, { kind, literal: 'nil' });
    }
  }
  return values;
}

/**
 * A Lua literal for a decoded string. Everything outside printable ASCII is
 * escaped by decimal value, so no encoding assumption survives the round trip.
 */
function luaString(value) {
  let out = '';
  for (const byte of Buffer.from(value, 'latin1')) {
    if (byte === 0x22) out += '\\"';
    else if (byte === 0x5c) out += '\\\\';
    else if (byte === 0x0a) out += '\\n';
    else if (byte === 0x0d) out += '\\r';
    else if (byte === 0x09) out += '\\t';
    else if (byte >= 0x20 && byte <= 0x7e) out += String.fromCharCode(byte);
    else out += '\\' + String(byte).padStart(3, '0');
  }
  return '"' + out + '"';
}

/**
 * Splice the decoded operands into the chunk. Each site is replaced by the
 * value its expression already evaluates to, so the program is unchanged —
 * `(951)` in a comparison is the same number `a.D[3015] or a:F(…)` returned.
 */
function inlineConstants(source, sites, values) {
  const parts = [];
  let cursor = 0;
  let inlined = 0;
  sites.forEach((site, index) => {
    if (site.start < cursor) return;
    const value = values.get(index);
    parts.push(source.slice(cursor, site.start));
    if (value) {
      // Parenthesised only when a neighbouring token could glue onto it:
      // `951elseif` is a malformed number, and `nilor` is not a keyword.
      const before = source[site.start - 1] || '';
      const after = source[site.end] || '';
      const glue = /[0-9A-Za-z_.]/.test(before) || /[0-9A-Za-z_]/.test(after);
      parts.push(glue ? `(${value.literal})` : value.literal);
      inlined += 1;
    } else parts.push(source.slice(site.start, site.end));
    cursor = site.end;
  });
  parts.push(source.slice(cursor));
  return { code: parts.join(''), inlined };
}

function assertParses(source) {
  try {
    luaparse.parse(source, { luaVersion: '5.1', comments: false, scope: false });
  } catch (error) {
    throw Object.assign(fail('MNV_V2_UNSUPPORTED', 'The rewritten 2.x chunk no longer parses.'),
      { detail: String(error?.message || '').split('\n')[0].slice(0, 160) });
  }
}

/**
 * The whole pass: decode the operands that can be read, splice them in, and
 * say how much of the chunk that covered. `luau` must be an executable path;
 * `runProcess` is injectable so the pass can be tested without a process.
 *
 * A chunk with no lazy operands is not a failure — 2.0.12 and 2.0.26 carry
 * their numbers already — so it comes back as `layoutOnly`, which is the
 * caller's cue that the only thing to offer is the chunk laid out.
 */
async function deobfuscate2(source, options = {}) {
  const version = versionOf(source);
  if (!version) throw fail('MNV_V2_UNSUPPORTED', 'This file is not a MoonVeil 2.x chunk.');
  const { table, sites } = collectDecodeSites(source);
  if (sites.length > MAX_SITES) {
    throw Object.assign(fail('MNV_V2_UNSUPPORTED', 'This 2.x chunk has more decoder sites than the pass reads.'),
      { detail: version, sites: sites.length });
  }
  if (!sites.length) {
    return { code: source, version, sites: 0, inlined: 0, decoders: [], complete: true, layoutOnly: true };
  }

  const luau = String(options.luau || '').trim();
  if (!luau) throw fail('MNV_RUNTIME_UNAVAILABLE', 'The MoonVeil 2.x pass needs a `luau` interpreter on PATH.');

  const workDir = await fs.promises.mkdtemp(path.join(options.tmpDir || os.tmpdir(), 'moonveil-2x-'));
  let stdout = '';
  try {
    await fs.promises.chmod(workDir, 0o700);
    const probePath = path.join(workDir, 'probe.lua');
    await fs.promises.writeFile(probePath, probeSource(table, sites), { encoding: 'utf8', mode: 0o600 });
    const timeoutMs = Math.min(Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
    const result = await (options.runProcess || runMoonveilProcess)(luau, [probePath], {
      cwd: workDir, jobDir: workDir, readOnlyPaths: path.isAbsolute(luau) ? [luau] : [],
      timeoutMs,
      maxOutputBytes: Math.min(Number(options.maxOutputBytes) || MAX_PROBE_OUTPUT, MAX_PROBE_OUTPUT),
      // The probe reads operands; it has no reason to see the network, the
      // clock or the file system, and the interpreter is a child process with
      // its own budget either way.
      env: { PATH: [path.dirname(luau), '/usr/bin', '/bin'].join(path.delimiter), HOME: workDir, TMPDIR: workDir, LANG: 'C.UTF-8' },
      cleanupProcessGroup: true,
    });
    stdout = String(result?.stdout || '');
  } finally {
    await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }

  const values = parseProbeOutput(stdout, sites);
  const { code, inlined } = inlineConstants(source, sites, values);
  return {
    code,
    version,
    sites: sites.length,
    inlined,
    decoders: [...new Set(sites.map(site => site.decoder))].sort(),
    // Untouched sites keep working, but a chunk where the pass could not read
    // one of them is a chunk it does not understand; the caller refuses those
    // rather than shipping a rewrite that only looks complete.
    complete: inlined === sites.length,
    layoutOnly: false,
  };
}

/**
 * The program as a token sequence, with the two edits a formatter is allowed to
 * make ignored: whitespace, comments, and a trailing comma before `)`, `]` or
 * `}`. Everything else has to match, and that matters for one token in
 * particular — stylua drops a `;` that is the only thing keeping `f(...)` and
 * `f(...)()` apart, which silently turns two statements into a call.
 */
function tokens(source) {
  return tokensWithPositions(source).map(item => item.token);
}

function semanticSignature(source) {
  const list = tokens(source);
  const kept = [];
  for (let i = 0; i < list.length; i += 1) {
    const token = list[i];
    const next = list[i + 1];
    if (token === ',' && (next === ')' || next === ']' || next === '}')) continue;
    kept.push(token);
  }
  return kept.join('\u0000');
}

const NO_SPACE_BEFORE = new Set([',', ';', ')', ']', '}', '.', ':', '(', '[', '...', '..']);
const NO_SPACE_AFTER = new Set(['(', '[', '{', '.', ':', '#']);
// Longest first: `<` and `=` are two tokens, `<=` is one.
const OPERATORS = ['...', '..=', '..', '==', '~=', '<=', '>=', '//', '::', '->', '+=', '-=', '*=', '/=', '%=', '^=',
  '+', '-', '*', '/', '%', '^', '#', '&', '|', '~', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', ';', ':', '.'];
const UNARY_CONTEXT = new Set(['(', '[', '{', ',', '=', '+', '-', '*', '/', '%', '^', '..', '<', '<=', '>', '>=',
  '==', '~=', 'and', 'or', 'not', 'return', 'then', 'do', 'else', 'elseif']);

/**
 * The chunk laid out for reading, with nothing but whitespace added.
 *
 * Formatting a 2.x chunk with a real formatter is what broke one once: stylua
 * drops a `;` that is the only thing keeping `f(...)` and `f(...)()` apart, and
 * it rewrites `if (x) then` to `if x then`. The first is invisible in a diff and
 * changes the program. This emitter only ever inserts whitespace between
 * tokens, so the token sequence — the program — is unchanged by construction,
 * and `layoutKeepsProgram` is there for the caller to prove it.
 */
function layout(source) {
  const list = tokensWithPositions(source);
  const lines = [];
  let line = '';
  let indent = 0;
  let depth = 0;
  const flush = () => {
    if (line.trim()) lines.push('  '.repeat(Math.max(0, indent)) + line.trim());
    line = '';
  };
  for (let i = 0; i < list.length; i += 1) {
    const token = list[i].token;
    const previous = list[i - 1]?.token ?? '';
    const beforePrevious = list[i - 2]?.token ?? '';
    // A closing keyword ends the line it is on and belongs to the block it
    // closes, so both the break and the dedent happen before it is written.
    if (token === 'end' || token === 'until' || token === 'else' || token === 'elseif') {
      flush();
      depth -= 1;
    }
    const unary = (token === '+' || token === '-') && (i === 0 || UNARY_CONTEXT.has(previous));
    const compact = NO_SPACE_BEFORE.has(token) || NO_SPACE_AFTER.has(previous) || unary
      || (previous === '+' || previous === '-') && (i < 2 || UNARY_CONTEXT.has(beforePrevious));
    if (line && !compact) line += ' ';
    if (!line) indent = depth;
    line += token;
    // Where a line may end is the whole safety of this, and only block
    // boundaries qualify: after `then`, `do`, `else`, `repeat` and `;`, before
    // `end`, `until`, `else`, `elseif`. A break inside an expression looks
    // harmless and is not — Luau reads `f(x)` followed by a newline and `(y)`
    // as a call in one context and as two statements in another, warns instead
    // of erroring, and the program quietly does something else. Layout here is
    // structural, not cosmetic: long expressions stay on their line.
    if (token === 'then' || token === 'do' || token === 'else' || token === 'repeat') {
      flush();
      depth += 1;
    } else if (token === ';') {
      flush();
    } else if (token === 'function') {
      // The body of a function starts on the same line as its header, so its
      // block opens here rather than at a `then`/`do`.
      depth += 1;
    }
  }
  flush();
  return lines.join('\n') + '\n';
}

/**
 * Drop the index table's decoy from the declarations too.
 *
 * After `collapseBoxes` nothing reads `X[1]` (the recorded index) or `X[2]`
 * (the self-pointer) any more, so the two statements that install them —
 * `X = {[1] = 3, [3] = X}` and `X[2] = X` — carry nothing but the payload.
 * They become one: `X = {[3] = X}`. A name that is still read at those keys
 * anywhere else in the chunk is left untouched, because the name is a local and
 * this pass does not do scope analysis; the caller proves the result anyway.
 */
function simplifyBoxes(source) {
  const text = String(source ?? '');
  const tokens = tokensWithPositions(text).map(item => item.token);
  const shape = boxShape(tokens);
  if (!shape) return text;

  const declarations = [];
  for (let i = 0; i + 20 < tokens.length; i += 1) {
    if (tokens[i + 4] === undefined) continue;
    if (boxKey(tokens[i + 4]) !== Number(shape.key)) continue;
    if (boxKey(tokens[i + 7]) !== Number(shape.value)) continue;
    if (boxKey(tokens[i + 17]) !== Number(shape.self)) continue;
    const name = tokens[i];
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) continue;
    if (tokens[i + 1] !== '=' || tokens[i + 2] !== '{') continue;
    if (tokens[i + 13] !== name || tokens[i + 15] !== name || tokens[i + 20] !== name) continue;
    declarations.push({ start: i, end: i + 21, name });
    i += 20;
  }
  if (!declarations.length) return text;

  const inside = new Set();
  for (const declaration of declarations) {
    for (let i = declaration.start; i < declaration.end; i += 1) inside.add(i);
  }
  const dirty = new Set();
  for (let i = 0; i + 2 < tokens.length; i += 1) {
    if (inside.has(i)) continue;
    if (tokens[i + 1] !== '[' || tokens[i + 3] !== ']') continue;
    const key = boxKey(tokens[i + 2]);
    if (key !== Number(shape.key) && key !== Number(shape.self)) continue;
    dirty.add(tokens[i]);
  }

  const out = [];
  let cursor = 0;
  let changed = 0;
  for (const declaration of declarations) {
    if (dirty.has(declaration.name)) continue;
    out.push(...tokens.slice(cursor, declaration.start));
    out.push(declaration.name, '=', '{', '[', shape.value, ']', '=', declaration.name, '}');
    cursor = declaration.end;
    changed += 1;
  }
  if (!changed) return text;
  out.push(...tokens.slice(cursor));
  return renderTokens(out);
}

/**
 * The shape 2.x uses to hide one value behind an index table.
 *
 * Older builds write `d = {[1] = 3, [3] = d} d[2] = d` and then read it as
 * `c[2][c[1]]`: the box points at itself under one key, carries the index it
 * wants under another, and holds the payload under that index. Newer ones swap
 * the keys around (`{[3] = 2, [2] = d} d[1] = d`, read `c[1][c[3]]`). Neither
 * spelling means anything to a reader, and both are the same shape, so the
 * shape is read out of the chunk itself instead of being hard-coded per
 * version. Reading `E[self][E[key]]` is then exactly `E[value]`, and that is
 * what this does; the declarations stay, because they are what the shape was
 * read from, and a chunk with two different shapes is left alone.
 */
function collapseBoxes(source) {
  const text = String(source ?? '');
  const tokens = tokensWithPositions(text).map(item => item.token);
  const shape = boxShape(tokens);
  if (!shape) return text;
  const out = [];
  let changed = 0;
  let i = 0;
  while (i < tokens.length) {
    const end = matchBoxRead(tokens, i, shape);
    if (end) {
      out.push('[', shape.value, ']');
      i = end;
      changed += 1;
      continue;
    }
    out.push(tokens[i]);
    i += 1;
  }
  if (!changed) return text;
  return renderTokens(out);
}

/** The numeric value of a literal key, so `0b11` and `3` compare equal. */
function boxKey(token) {
  const match = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*)$/.exec(String(token ?? ''));
  if (!match) return null;
  const raw = match[1].replace(/_/g, '');
  const value = /^0[xX]/.test(raw) ? parseInt(raw.slice(2), 16)
    : /^0[bB]/.test(raw) ? parseInt(raw.slice(2), 2)
      : parseInt(raw, 10);
  return Number.isFinite(value) ? value : null;
}

/** Every box declaration has to agree, or there is no one rule to apply. */
function boxShape(tokens) {
  const shapes = new Set();
  const template = ['=', '{', '[', null, ']', '=', null, ',', '[', null, ']', '=', null, '}', null, '[', null, ']', '=', null];
  for (let i = 0; i + template.length < tokens.length; i += 1) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(tokens[i])) continue;
    const name = tokens[i];
    let ok = true;
    for (let k = 0; k < template.length && ok; k += 1) {
      const want = template[k];
      const got = tokens[i + 1 + k];
      if (want === null) {
        // name, value, name, name, name in order: the slots are checked below.
        continue;
      }
      if (got !== want) ok = false;
    }
    if (!ok) continue;
    // slots: 4 key, 7 value, 12 name, 14 name, 16 key, 18 name
    if (tokens[i + 13] !== name || tokens[i + 15] !== name || tokens[i + 20] !== name) continue;
    const key = boxKey(tokens[i + 4]);
    const value = boxKey(tokens[i + 7]);
    const self = boxKey(tokens[i + 17]);
    if (key === null || value === null || self === null) continue;
    shapes.add(`${key}|${value}|${self}`);
  }
  if (shapes.size !== 1) return null;
  const [key, value, self] = [...shapes][0].split('|');
  return { key, value, self };
}

/** Where the expression ending at `endIndex` starts, or -1 if it is not one. */
function expressionStart(tokens, endIndex) {
  let i = endIndex;
  while (i >= 0) {
    if (tokens[i] === ']') {
      let depth = 0;
      let open = -1;
      for (let k = i; k >= 0; k -= 1) {
        if (tokens[k] === ']') depth += 1;
        else if (tokens[k] === '[') {
          depth -= 1;
          if (depth === 0) { open = k; break; }
        }
      }
      if (open < 1) return -1;
      i = open - 1;
      if (tokens[i - 1] === '.') { i -= 2; continue; }
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(tokens[i] ?? '')) return i;
      if (tokens[i] === ')' || tokens[i] === ']') continue;
      return -1;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(tokens[i] ?? '')) return i;
    return -1;
  }
  return -1;
}

/** `E[self][E[key]]` starting at `start`: one past the match, or 0. */
function matchBoxRead(tokens, start, shape) {
  if (tokens[start] !== '[') return 0;
  if (boxKey(tokens[start + 1]) !== Number(shape.self)) return 0;
  if (tokens[start + 2] !== ']' || tokens[start + 3] !== '[') return 0;
  const from = expressionStart(tokens, start - 1);
  if (from < 0) return 0;
  const receiver = tokens.slice(from, start);
  let i = start + 4;
  for (let k = 0; k < receiver.length; k += 1) {
    if (tokens[i + k] !== receiver[k]) return 0;
  }
  i += receiver.length;
  if (tokens[i] !== '[' || boxKey(tokens[i + 1]) !== Number(shape.key)) return 0;
  if (tokens[i + 2] !== ']' || tokens[i + 3] !== ']') return 0;
  return i + 4;
}

/**
 * Drop the parentheses the operand rewrite had to add.
 *
 * A decoded operand is written back as `(value)` only because the original text
 * had no space to put it in (`b =(4534)` would otherwise read `b =4534repeat`).
 * Once the chunk is being re-emitted with real spacing, that parenthesis is
 * noise — but only where it is genuinely a group and not a call. `f(5)` is a
 * call, `x = (5)` is a group, so the token on either side decides.
 */
const GROUP_BEFORE = new Set(['=', '(', '[', '{', ',', '+', '-', '*', '/', '%', '^', '..', '<', '<=',
  '>', '>=', '==', '~=', 'and', 'or', 'not', '#', 'then', 'do', 'else', 'return', 'until', ';',
  'if', 'while', 'repeat', 'local', 'end']);
const GROUP_AFTER = new Set([',', ')', ']', '}', ';', '+', '-', '*', '/', '%', '^', '..', '<', '<=',
  '>', '>=', '==', '~=', 'and', 'or', 'then', 'do', 'else', 'end', 'until', 'repeat', 'if', 'while',
  'return', 'local']);

function stripGroupedNumbers(source) {
  const text = String(source ?? '');
  const tokens = tokensWithPositions(text).map(item => item.token);
  const out = [];
  let changed = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const isGroup = tokens[i] === '(' && boxKey(tokens[i + 1]) !== null && tokens[i + 2] === ')';
    if (isGroup) {
      const before = out[out.length - 1] ?? '';
      const after = tokens[i + 3] ?? '';
      // `x - (-5)` would re-emit as `x--5`, which is a comment.
      const signed = before === '-' || before === '+';
      if (GROUP_BEFORE.has(before) && GROUP_AFTER.has(after) && !signed) {
        out.push(tokens[i + 1]);
        i += 2;
        changed += 1;
        continue;
      }
    }
    out.push(tokens[i]);
  }
  if (!changed) return text;
  return renderTokens(out);
}

/**
 * Turn the dispatch tree into a chain a reader can follow.
 *
 * Every 2.x handler body is one `while true do` around a binary search over the
 * state variable: `if b <= 30448 then if b <= ... else ... end` nested fifteen
 * levels deep, each leaf assigning the next state. The search is over integers
 * and its leaves partition the state space, so the same program can be written
 * as `if b <= 15268 then ... elseif b <= 15597 then ...`, one leaf per line. The
 * conditions are pure comparisons against literals (after the operand pass they
 * are literals), so reordering them cannot change what the program does; the
 * caller still runs both before believing it.
 *
 * Anything that is not exactly that shape is left alone: a condition that is
 * not `var <op> number`, a leaf set that is not a partition, two variables.
 */
function flattenDispatch(source) {
  const text = String(source ?? '');
  let tree;
  try {
    tree = luauParser().parse(text);
  } catch {
    return text;
  }
  if (!tree || tree.rootNode.hasError) return text;

  const patches = [];
  const visit = node => {
    if (node.type === 'while_statement' || node.type === 'repeat_statement') {
      const isTrueWhile = node.type === 'while_statement' && node.children.some(c => c.type === 'true');
      const until = node.children.find(c => c.type === 'until');
      const isFalseRepeat = node.type === 'repeat_statement' && until
        && node.children[node.children.indexOf(until) + 1]?.type === 'false';
      if (isTrueWhile || isFalseRepeat) {
        const block = node.children.find(c => c.type === 'block');
        const statements = block?.namedChildren ?? [];
        if (statements.length === 1 && statements[0].type === 'if_statement') {
          const flat = flattenIfTree(text, statements[0]);
          if (flat) patches.push({ from: statements[0].startIndex, to: statements[0].endIndex, with: flat });
        }
      }
    }
    for (const child of node.children) visit(child);
  };
  visit(tree.rootNode);
  if (!patches.length) return text;
  let out = text;
  for (const patch of patches.sort((a, b) => b.from - a.from)) {
    out = out.slice(0, patch.from) + patch.with + out.slice(patch.to);
  }
  return out;
}

/** The condition of a dispatch branch, or null when it is not `var op number`. */
function dispatchCondition(node) {
  const binary = node.children?.find(c => c.type === 'binary_expression');
  if (!binary || binary.children.length !== 3) return null;
  const left = binary.children[0];
  const operator = binary.children[1];
  const right = binary.children[2];
  if (left.type !== 'identifier') return null;
  const value = boxKey(right.text);
  if (value === null) return null;
  if (!['<', '<=', '>', '>='].includes(operator.type)) return null;
  return { name: left.text, op: operator.type, value };
}

/** The intervals under `node`, each with the block that runs for it. */
function collectDispatchLeaves(node, range, leaves, state) {
  const children = node.children;
  const branches = [];
  const first = dispatchCondition(node);
  const thenBlock = children.slice(children.findIndex(c => c.type === 'then') + 1).find(c => c.type === 'block');
  branches.push({ condition: first, block: thenBlock });
  for (const child of children) {
    if (child.type === 'elseif_statement') {
      branches.push({
        condition: dispatchCondition(child),
        block: child.children.find(c => c.type === 'block'),
      });
    } else if (child.type === 'else_statement') {
      branches.push({ condition: null, block: child.children.find(c => c.type === 'block') });
    }
  }
  let rest = range;
  for (const branch of branches) {
    if (!branch.condition) {
      collectDispatchLeaf(branch.block, rest, leaves, state);
      continue;
    }
    const { name, op, value } = branch.condition;
    if (state.name === null) state.name = name;
    else if (state.name !== name) state.ok = false;
    const taken = intersect(rest, op, value, true);
    collectDispatchLeaf(branch.block, taken, leaves, state);
    rest = intersect(rest, op, value, false);
    if (op === '==' || op === '~=') state.ok = false;
  }
}

function collectDispatchLeaf(block, range, leaves, state) {
  const statements = block?.namedChildren ?? [];
  if (statements.length === 1 && statements[0].type === 'if_statement') {
    collectDispatchLeaves(statements[0], range, leaves, state);
    return;
  }
  leaves.push({ range, text: block ? block.text : '' });
}

function intersect([low, high], op, value, positive) {
  switch (op) {
    case '<': return positive ? [low, Math.min(high, value - 1)] : [Math.max(low, value), high];
    case '<=': return positive ? [low, Math.min(high, value)] : [Math.max(low, value + 1), high];
    case '>': return positive ? [Math.max(low, value + 1), high] : [low, Math.min(high, value)];
    case '>=': return positive ? [Math.max(low, value), high] : [low, Math.min(high, value - 1)];
    default: return [low, high];
  }
}

/** The flat chain for one dispatch tree, or null when the tree is not one. */
function flattenIfTree(text, root) {
  const leaves = [];
  const state = { name: null, ok: true };
  collectDispatchLeaves(root, [-Infinity, Infinity], leaves, state);
  if (!state.ok || state.name === null || leaves.length < 4) return null;
  // A trace of a state would jump out of the chain and run whatever came after
  // the tree, which is what the tree's own nesting already did; only a
  // partition can be written as a chain of `<=` tests.
  const ordered = [...leaves].sort((a, b) => a.range[0] - b.range[0]);
  if (ordered[0].range[0] !== -Infinity) return null;
  if (ordered[ordered.length - 1].range[1] !== Infinity) return null;
  for (let i = 1; i < ordered.length; i += 1) {
    if (ordered[i].range[0] !== ordered[i - 1].range[1] + 1) return null;
  }
  // An empty branch has nothing to say and would end the chain early.
  if (ordered.some(leaf => !leaf.text.trim())) return null;

  const name = state.name;
  const lines = [];
  ordered.forEach((leaf, index) => {
    const [low, high] = leaf.range;
    const body = leaf.text.trim();
    // The intervals are contiguous and are tested in order, so the upper bound
    // alone decides each one: everything below it has already been taken.
    const test = index === 0
      ? (high === Infinity ? 'true' : `${name} < ${high + 1}`)
      : index === ordered.length - 1
        ? `${name} >= ${low}`
        : `${name} < ${high + 1}`;
    lines.push(`${index === 0 ? 'if' : 'elseif'} ${test} then ${body}`);
  });
  return lines.join(' ') + ' end';
}


/**
 * Write the branch the machine encodes as `cond and A or B`.
 *
 * `x = cond and 417 or 918` is how every 2.x handler chooses its next state,
 * and a reader has to know that `A` is a number — always truthy — for the idiom
 * to mean what it looks like. Spelled out it is `if cond then x = 417 else x =
 * 918 end`, which says the same thing to anyone. Only the literal shape is
 * touched: one target, one expression, both outcomes numeric literals.
 */
function expandBranches(source) {
  const text = String(source ?? '');
  let tree;
  try {
    tree = luauParser().parse(text);
  } catch {
    return text;
  }
  if (!tree || tree.rootNode.hasError) return text;

  const patches = [];
  const visit = node => {
    if (node.type === 'assignment_statement') {
      const rewritten = branchRewrites(text, node);
      if (rewritten) patches.push(rewritten);
    }
    for (const child of node.children) visit(child);
  };
  visit(tree.rootNode);
  if (!patches.length) return text;
  let out = text;
  for (const patch of patches.sort((a, b) => b.from - a.from)) {
    out = out.slice(0, patch.from) + patch.with + out.slice(patch.to);
  }
  return out;
}

/** A numeric literal, with the parentheses the rewrite may have added around it. */
function numericText(text) {
  let body = String(text ?? '').trim();
  while (body.startsWith('(') && body.endsWith(')')) body = body.slice(1, -1).trim();
  return boxKey(body) === null ? null : body;
}

/** One `target = cond and A or B` as an `if`, or null when it is not that. */
function branchRewrites(text, node) {
  const [variables, equals, expressions] = node.children;
  if (!variables || !equals || equals.type !== '=' || !expressions) return null;
  if (variables.namedChildren.length !== 1) return null;
  if (expressions.namedChildren.length !== 1) return null;
  const target = variables.namedChildren[0];
  if (target.type !== 'identifier') return null;
  const outer = expressions.namedChildren[0];
  if (outer.type !== 'binary_expression') return null;
  const [left, operator, right] = outer.children;
  if (!left || operator?.type !== 'or' || !right) return null;
  if (!numericText(right.text)) return null;
  if (left.type !== 'binary_expression') return null;
  const [condition, andOperator, then] = left.children;
  if (!condition || andOperator?.type !== 'and' || !then) return null;
  if (!numericText(then.text)) return null;
  const name = target.text;
  return {
    from: node.startIndex,
    to: node.endIndex,
    with: `if ${condition.text} then ${name} = ${then.text} else ${name} = ${right.text} end`,
  };
}


/**
 * One statement per line, using a real Luau parse tree.
 *
 * `layout` above may only break at block boundaries, which leaves the body of
 * every block on one long line. The statement boundaries it cannot see are the
 * ones a parser can: a `block` node's children are whole statements, and a
 * `;`-separated run inside a block is several of them. Nothing is ever broken
 * inside an expression, because nothing outside a `block` is marked.
 *
 * Returns null when the chunk does not parse, so the caller keeps the token
 * layout instead of guessing.
 */
function structureLayout(source) {
  const text = String(source ?? '');
  let tree;
  try {
    tree = luauParser().parse(text);
  } catch {
    return null;
  }
  if (!tree || tree.rootNode.hasError) return null;

  const breaks = new Map();
  const mark = (offset, depth) => {
    if (!breaks.has(offset)) breaks.set(offset, Math.max(0, depth));
  };
  const walkBlock = (block, depth) => {
    for (const statement of block.namedChildren) {
      mark(statement.startIndex, depth);
      walkNode(statement, depth);
    }
  };
  const walkNode = (node, depth) => {
    for (const child of node.children) {
      switch (child.type) {
        case 'block':
          walkBlock(child, depth + 1);
          break;
        case 'elseif_statement':
        case 'else_statement':
          // `elseif`/`else` sit at the level of their `if`, and their own body
          // is one level deeper.
          mark(child.startIndex, depth);
          walkNode(child, depth);
          break;
        case 'end':
        case 'until':
          mark(child.startIndex, depth);
          break;
        default:
          walkNode(child, depth);
      }
    }
  };
  for (const statement of tree.rootNode.namedChildren) {
    mark(statement.startIndex, 0);
    walkNode(statement, 0);
  }

  return emitTokens(text, offsetOfToken => breaks.get(offsetOfToken));
}

/** The Luau grammar, loaded once. */
let parserCache = null;
function luauParser() {
  if (parserCache) return parserCache;
  const Parser = require('tree-sitter');
  const Luau = require('tree-sitter-luau');
  parserCache = new Parser();
  parserCache.setLanguage(Luau);
  return parserCache;
}

/**
 * Re-emit a token sequence with the spacing this file already uses, breaking
 * the line wherever `depthAt(index)` returns a depth for that token.
 */
function renderTokens(tokens, depthAt = () => undefined) {
  const lines = [];
  let line = '';
  let indent = 0;
  const flush = () => {
    if (line.trim()) lines.push('  '.repeat(Math.max(0, indent)) + line.trim());
    line = '';
  };
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const previous = tokens[i - 1] ?? '';
    const beforePrevious = tokens[i - 2] ?? '';
    const depth = depthAt(i);
    if (depth !== undefined) {
      flush();
      indent = depth;
    }
    const unary = (token === '+' || token === '-') && (i === 0 || UNARY_CONTEXT.has(previous));
    const compact = NO_SPACE_BEFORE.has(token) || NO_SPACE_AFTER.has(previous) || unary
      || (previous === '+' || previous === '-') && (i < 2 || UNARY_CONTEXT.has(beforePrevious));
    if (line && !compact) line += ' ';
    line += token;
  }
  flush();
  return lines.join('\n') + '\n';
}

/** The tokens of `source` laid out using a depth per token index. */
function emitTokens(source, depthAt) {
  const list = tokensWithPositions(source);
  const tokens = list.map(item => item.token);
  const byToken = new Map(list.map((item, index) => [item.start ?? index, index]));
  return renderTokens(tokens, index => depthAt(list[index]?.start ?? index));
}

function tokensWithPositions(source) {
  const text = String(source ?? '');
  const out = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      const from = i;
      i += 1;
      while (i < text.length) {
        if (text[i] === '\\') { i += 2; continue; }
        const done = text[i] === ch;
        i += 1;
        if (done) break;
      }
      out.push({ token: text.slice(from, i), start: from, end: i, kind: 'string' });
      continue;
    }
    if (ch === '-' && text[i + 1] === '-') {
      const long = /^\[(=*)\[/.exec(text.slice(i + 2, i + 202));
      if (long) {
        const close = `]${long[1]}]`;
        const end = text.indexOf(close, i + 2 + long[0].length);
        i = end === -1 ? text.length : end + close.length;
      } else {
        const end = text.indexOf('\n', i);
        i = end === -1 ? text.length : end;
      }
      continue;
    }
    if (ch === '[') {
      const long = /^\[(=*)\[/.exec(text.slice(i, i + 200));
      if (long) {
        const from = i;
        const close = `]${long[1]}]`;
        const end = text.indexOf(close, i + long[0].length);
        i = end === -1 ? text.length : end + close.length;
        out.push({ token: text.slice(from, i), start: from, end: i, kind: 'string' });
        continue;
      }
    }
    if (/\s/.test(ch)) { i += 1; continue; }
    // Numbers before names: `1e-5` is one token, and reading the `-` as an
    // operator would rewrite it as `1e - 5`.
    const word = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*(?:\.[0-9_]*)?(?:[eE][+-]?[0-9]+)?|[A-Za-z_][\w]*)/.exec(text.slice(i));
    const operator = word ? null : OPERATORS.find(candidate => text.startsWith(candidate, i));
    const token = word ? word[0] : (operator || ch);
    out.push({ token, start: i, end: i + token.length, kind: 'code' });
    i += token.length;
  }
  return out;
}

/** True when `laidOut` is `original` with whitespace added and nothing else. */
function layoutKeepsProgram(original, laidOut) {
  return semanticSignature(original) === semanticSignature(laidOut);
}

/** Prove the rewrite still parses, for hosts without a Luau formatter. */
function assertParses(source) {
  try {
    luaparse.parse(source, { luaVersion: '5.1', comments: false, scope: false });
  } catch (error) {
    throw Object.assign(fail('MNV_V2_UNSUPPORTED', 'The rewritten 2.x chunk no longer parses.'),
      { detail: String(error?.message || '').split('\n')[0].slice(0, 160) });
  }
}

module.exports = {
  versionOf,
  looksLike2x,
  sanitize,
  machineTableText,
  collectDecodeSites,
  probeSource,
  parseProbeOutput,
  inlineConstants,
  luaString,
  luaNumber,
  deobfuscate2,
  assertParses,
  tokens,
  tokensWithPositions,
  semanticSignature,
  layout,
  structureLayout,
  collapseBoxes,
  simplifyBoxes,
  flattenDispatch,
  expandBranches,
  stripGroupedNumbers,
  layoutKeepsProgram,
  luauParser,
  VERSION_RE,
};
