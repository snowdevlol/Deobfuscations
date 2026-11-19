'use strict';
// Static, syntax-aware scan. Never infer encryption from high entropy, text
// shape, or a familiar function name. Only fold adjacent literal strings.
let Parser, Luau;
try { Parser = require('tree-sitter'); Luau = require('tree-sitter-luau'); }
catch {
  const path = require('node:path'), modules = path.resolve(__dirname, '../DiscordBot/node_modules');
  Parser = require(path.join(modules, 'tree-sitter')); Luau = require(path.join(modules, 'tree-sitter-luau'));
}
const parser = new Parser(); parser.setLanguage(Luau);
const MAX_NODES = 300000;
function literal(n) {
  if (!n || n.type !== 'string') return null;
  const t = n.text, q = t[0];
  if ((q !== '"' && q !== "'") || t[t.length - 1] !== q) return null;
  const raw = t.slice(1, -1); let value = '', escapes = 0;
  for (let i = 0; i < raw.length; i++) {
    let ch = raw[i];
    if (ch === '\\') {
      const next = raw[++i];
      if (next === 'x' && /^[0-9a-fA-F]{2}$/.test(raw.slice(i + 1, i + 3))) {
        ch = String.fromCharCode(parseInt(raw.slice(i + 1, i + 3), 16)); i += 2; escapes++;
      } else if (/^[0-9]$/.test(next || '')) {
        let digits = next;
        while (digits.length < 3 && /^[0-9]$/.test(raw[i + 1] || '')) digits += raw[++i];
        ch = String.fromCharCode(Number(digits)); escapes++;
      } else if (next === '\\' || next === '"' || next === "'") ch = next;
      else return null;
    }
    if (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126) return null;
    value += ch;
  }
  return { value, escapes };
}
function concat(n, depth = 0) {
  if (depth > 64) return null;
  const l = literal(n); if (l !== null) return l;
  if (!n || n.type !== 'binary_expression' || n.children.find(c => !c.isNamed)?.text !== '..') return null;
  const a = concat(n.childForFieldName('left'), depth + 1), b = concat(n.childForFieldName('right'), depth + 1);
  return a === null || b === null || a.value.length + b.value.length > 65536 ? null : { value: a.value + b.value, escapes: a.escapes + b.escapes };
}
function scan(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 8 * 1024 * 1024) throw new Error('input limit');
  const tree = parser.parse(source), root = tree.rootNode;
  if (root.hasError) return { source, report: { status: 'unsupported-syntax', strings: 0, concatFolded: 0, encrypted: 'unknown' } };
  const stack = [{ node: root, covered: false }], edits = []; let nodes = 0, strings = 0, escapeDecoded = 0;
  while (stack.length) {
    const { node: n, covered } = stack.pop(); if (++nodes > MAX_NODES) return { source, report: { status: 'node-limit', strings, concatFolded: 0, escapeDecoded: 0, encrypted: 'unknown' } };
    if (n.type === 'string') {
      strings++;
      if (!covered) {
        const item = literal(n);
        if (item && item.escapes) {
          edits.push({ start: n.startIndex, end: n.endIndex, text: JSON.stringify(item.value) });
          escapeDecoded += item.escapes;
          continue;
        }
      }
    }
    if (!covered && n.type === 'binary_expression' && n.children.find(c => !c.isNamed)?.text === '..' && !n.text.includes('--')) {
      const value = concat(n);
      if (value !== null) { edits.push({ start: n.startIndex, end: n.endIndex, text: JSON.stringify(value.value), kind: 'concat' }); escapeDecoded += value.escapes; stack.push(...n.namedChildren.map(node => ({ node, covered: true }))); continue; }
    }
    stack.push(...n.namedChildren.map(node => ({ node, covered })));
  }
  if (!edits.length) return { source, report: { status: 'scanned', strings, concatFolded: 0, escapeDecoded: 0, encrypted: 'unknown' } };
  let out = source;
  for (const e of edits.sort((a,b) => b.start - a.start)) out = out.slice(0,e.start) + e.text + out.slice(e.end);
  if (parser.parse(out).rootNode.hasError) return { source, report: { status: 'reparse-failed', strings, concatFolded: 0, escapeDecoded: 0, encrypted: 'unknown' } };
  return { source: out, report: { status: 'scanned', strings, concatFolded: edits.filter(e => e.kind === 'concat').length, escapeDecoded, encrypted: 'unknown' } };
}
module.exports = { scan };
