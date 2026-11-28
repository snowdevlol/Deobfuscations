'use strict';
// Luau syntax support.
//
// luaparse 0.3.1 implements Lua 5.1 and 5.3 only. Measured: it rejects every
// Luau-only construct, not just one.
//
//   continue        FAIL      type alias       FAIL
//   compound +=     FAIL      string interp    FAIL
//   if-expression   FAIL
//
// So "add Luau support" cannot mean a patch to luaparse. tree-sitter-luau is
// already a dependency of this repository and parses all five, so the Luau path
// uses that grammar. This module is the adapter: it answers the two questions
// the dumper needs (does this parse, and where did it fail) without pulling a
// second AST vocabulary into the call sites.

const MAX_BYTES = 16 * 1024 * 1024;

let cached = null;

/** Load tree-sitter + the Luau grammar once, or report why it is unavailable. */
function loadGrammar() {
  if (cached) return cached;
  try {
    const Parser = require('tree-sitter');
    const Luau = require('tree-sitter-luau');
    const parser = new Parser();
    parser.setLanguage(Luau);
    cached = { parser, error: null };
  } catch (cause) {
    cached = { parser: null, error: cause.code || 'LUAU_GRAMMAR_UNAVAILABLE' };
  }
  return cached;
}

/**
 * Parse Luau source.
 *
 * @returns {{ ok:boolean, available:boolean, error?:string, firstError?:{line:number,column:number}, tree?:object }}
 */
function parseLuau(source) {
  if (typeof source !== 'string' || !source.length) {
    return { ok: false, available: true, error: 'empty source' };
  }
  if (Buffer.byteLength(source) > MAX_BYTES) {
    return { ok: false, available: true, error: 'source too large' };
  }
  const { parser, error } = loadGrammar();
  if (!parser) return { ok: false, available: false, error };

  let tree;
  try {
    tree = parser.parse(source);
  } catch (cause) {
    return { ok: false, available: true, error: cause.message || 'parse threw' };
  }
  const root = tree.rootNode;
  if (!root.hasError) return { ok: true, available: true, tree };

  // Point at the first ERROR or MISSING node, which is what a caller can act on.
  let first = null;
  const stack = [root];
  while (stack.length && !first) {
    const node = stack.pop();
    if (node.type === 'ERROR' || node.isMissing) {
      first = { line: node.startPosition.row + 1, column: node.startPosition.column + 1, type: node.type };
      break;
    }
    for (let i = node.childCount - 1; i >= 0; i -= 1) stack.push(node.child(i));
  }
  return { ok: false, available: true, error: 'syntax error', firstError: first, tree };
}

/**
 * Constructs that Lua 5.1 cannot express. Used to explain why a file needs the
 * Luau path rather than to guess at it: each entry is only reported when the
 * grammar actually produced the node.
 */
const LUAU_NODE_TYPES = Object.freeze({
  'continue_statement': 'continue',
  'type_definition': 'type alias',
  'type_declaration': 'type declaration',
  'type_assertion': '::type cast',
  // The grammar nests interpolated strings as a string containing
  // `interpolation` children, and it calls `x += 1` an `update_statement`.
  // Both were verified against the grammar, not guessed from the node names.
  'interpolation': 'string interpolation',
  'if_expression': 'if-expression',
  'update_statement': 'compound assignment',
});

/** Which Luau-only constructs appear in this source, by inspecting the tree. */
function detectLuauConstructs(tree) {
  if (!tree) return [];
  const seen = new Set();
  const stack = [tree.rootNode];
  while (stack.length) {
    const node = stack.pop();
    const label = LUAU_NODE_TYPES[node.type];
    if (label) seen.add(label);
    for (let i = 0; i < node.childCount; i += 1) stack.push(node.child(i));
  }
  return [...seen];
}

/** True when Lua 5.1 parsing failed but Luau parsing succeeds. */
function isLuauOnly(source, luaParserError) {
  if (!luaParserError) return false;
  const result = parseLuau(source);
  return result.ok === true;
}

module.exports = {
  parseLuau,
  detectLuauConstructs,
  isLuauOnly,
  loadGrammar,
  LUAU_NODE_TYPES,
};
