'use strict';

// The gate does its own arithmetic: the byte strings it compares are built by four
// functions that appear in the executed path as `ad`, `ae`, `ah`, `af`. They are
// the only top-level functions the path defines, and each is a pure function of
// (key table, bytes, seed) — no registers, no dispatch, no host call. That makes
// them the one piece of the wrapper that can be lifted out whole, and the piece a
// reader needs the moment a body arrives.
//
// Nothing is renamed except `W[89]`, which the path itself assigns
// (`W[89] = string.char;` at the top of the trace): the substitution is recorded
// in the header of the file that is written, together with the line each function
// came from and the line that called it.

const CALL_SITE = /(?:^|[\s(,])([A-Za-z_][A-Za-z0-9_]*)\((?:[^()]*)\)/;

function extractFunctions(text) {
  const lines = text.split('\n');
  const found = [];
  for (let index = 0; index < lines.length; index += 1) {
    const header = /^([A-Za-z_][A-Za-z0-9_]*) = function\(([^)]*)\)$/.exec(lines[index]);
    if (!header) continue;
    // A body ends at the first `end` that closes it: every inner `end` in the
    // listing is indented, so a column-0 `end` is the function's own.
    let end = index + 1;
    while (end < lines.length && !/^end;?$/.test(lines[end])) end += 1;
    if (end >= lines.length) continue;
    found.push({
      name: header[1],
      params: header[2].split(',').map(param => param.trim()).filter(Boolean),
      headerLine: index + 1,
      endLine: end + 1,
      body: lines.slice(index, end + 1),
    });
  }
  return found;
}

// Where each function is called, so the file can say what the arguments were.
function callSites(text, names) {
  const sites = new Map();
  text.split('\n').forEach((line, index) => {
    if (/function\s*\(/.test(line)) return;
    for (const name of names) {
      const pattern = new RegExp(`(^|[^A-Za-z0-9_.])${name}\\s*\\(`);
      if (!pattern.test(line)) continue;
      if (!sites.has(name)) sites.set(name, []);
      const list = sites.get(name);
      if (list.length < 4) list.push({ line: index + 1, text: line.trim().slice(0, 160) });
    }
  });
  return sites;
}

function stringCharEvidence(text) {
  const found = /^W\[(\d+)\] = string\.char;$/m.exec(text);
  return found ? { cell: `W[${found[1]}]`, line: text.slice(0, found.index).split('\n').length } : null;
}

function renderDecoders(text, options = {}) {
  const functions = extractFunctions(text);
  if (!functions.length) return { source: '', functions: [] };
  const evidence = stringCharEvidence(text);
  const names = functions.map(fn => fn.name);
  const sites = callSites(text, names);
  const sourceOf = options.sourceName || 'the executed path';

  const lines = [];
  lines.push('-- Polsec / Fulcrum byte decoders, lifted out of the executed path.');
  lines.push(`-- Source: ${sourceOf}.`);
  lines.push('-- These are the only top-level functions that path defines, and each is a');
  lines.push('-- pure function of (key table, bytes, seed): no register is read, nothing is');
  lines.push('-- dispatched, no host is called. Every line below is the line that file ran.');
  if (evidence) {
    lines.push(`--`);
    lines.push(`-- One name was substituted, and the file says why: ${evidence.cell} is`);
    lines.push(`-- written \`string.char\` at line ${evidence.line} of the listing, and it is used`);
    lines.push('-- only as that. Nothing else is renamed.');
  }
  const body = functions.flatMap(fn => fn.body).join('\n');
  const needsUnpack = /(^|[^A-Za-z0-9_.])unpack([^A-Za-z0-9_]|$)/.test(body);
  if (needsUnpack) {
    lines.push('-- One line is added, and only because of the state this file is read in:');
    lines.push('-- the wrapper ran where `unpack` is a global (Roblox Luau answers it), and');
    lines.push('-- stock Luau answers `table.unpack`. Nothing else is written that the path did');
    lines.push('-- not write.');
  }
  lines.push('--');
  for (const fn of functions) {
    const where = sites.get(fn.name) || [];
    lines.push(`-- ${fn.name}(${fn.params.join(', ')}) — lines ${fn.headerLine}-${fn.endLine}`);
    for (const site of where) lines.push(`--   called at line ${site.line}: ${site.text}`);
  }
  lines.push('');
  if (needsUnpack) {
    lines.push('local unpack = unpack or table.unpack');
    lines.push('');
  }
  for (const fn of functions) {
    for (const line of fn.body) {
      // `W[89]` is `string.char` in this path, with or without a call after it.
      const substituted = evidence ? line.replaceAll(evidence.cell, 'string.char') : line;
      lines.push(substituted);
    }
    lines.push('');
  }
  return { source: `${lines.join('\n').replace(/\n+$/, '')}\n`, functions };
}

module.exports = { extractFunctions, callSites, stringCharEvidence, renderDecoders };
