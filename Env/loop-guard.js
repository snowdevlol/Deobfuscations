'use strict';
// Bounded, best-effort loop instrumentation for the Luau logger.
//
// A target that never yields (the common anti-tamper guard is a `while true`
// that prints, or retries forever) is only stopped by the host's wall clock,
// and a run killed that way loses every observation it made. Injecting one
// short guard call at the top of each loop body lets the simulated
// runtime stop the target itself and report a bounded trace instead.
//
// This is a text/AST transform of untrusted input, so it is deliberately
// conservative:
//   * the tree must parse without errors; otherwise nothing is changed.
//   * only the start of a loop body (a statement position) is touched, never an
//     expression or a string literal, and edits are applied back to front.
//   * the number of inserted calls is capped; loops beyond the cap are counted
//     but not instrumented, and that is reported to the caller.
// It is not a sandbox and does not prove that every loop terminates.
const path = require('node:path');
const crypto = require('node:crypto');
const SEARCH = [__dirname, process.cwd(), path.resolve(__dirname, '../DiscordBot'), '/app'];
const MAX_LOOPS = 256;
const GUARD_GLOBAL = '__step_budget';
const LOOP_NODES = new Set(['while_statement', 'repeat_statement', 'for_statement']);


// Finds the first body keyword (`do`, or the `repeat` keyword itself) after the
// loop header, skipping quoted strings and comments. Used only for loops whose
// body is empty and therefore has no statement to insert before.
function bodyKeywordOffset(source, from, repeatStyle) {
  let i = from;
  const findRepeat = () => {
    while (i < source.length && /\s/.test(source[i])) i++;
    return i;
  };
  if (repeatStyle) {
    const at = findRepeat();
    return source.startsWith('repeat', at) ? at + 'repeat'.length : -1;
  }
  while (i < source.length) {
    const ch = source[i];
    if (ch === '-' && source[i + 1] === '-') {
      const long = /^--\[(=*)\[/.exec(source.slice(i));
      if (long) {
        const close = ']' + long[1] + ']';
        const end = source.indexOf(close, i + long[0].length);
        i = end === -1 ? source.length : end + close.length;
      } else {
        const end = source.indexOf('\n', i);
        i = end === -1 ? source.length : end + 1;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      i++;
      while (i < source.length && source[i] !== ch) { if (source[i] === '\\') i++; i++; }
      i++;
      continue;
    }
    if (ch === '[') {
      const long = /^\[(=*)\[/.exec(source.slice(i));
      if (long) {
        const close = ']' + long[1] + ']';
        const end = source.indexOf(close, i + long[0].length);
        i = end === -1 ? source.length : end + close.length;
        continue;
      }
    }
    if (source.startsWith('do', i) && !/[A-Za-z0-9_]/.test(source[i + 2] || ' ') && !/[A-Za-z0-9_]/.test(source[i - 1] || ' ')) {
      return i + 2;
    }
    i++;
  }
  return -1;
}

function guardLocalName(source) {
  const digest = crypto.createHash('sha1').update(source).digest('hex');
  for (let length = 4; length <= digest.length; length++) {
    const name = '_g' + digest.slice(0, length);
    if (!new RegExp('(^|[^A-Za-z0-9_])' + name + '($|[^A-Za-z0-9_])').test(source)) return name;
  }
  return '_g' + digest;
}

function prologueFor(name) {
  return 'local ' + name + ' = ' + GUARD_GLOBAL + ' or function() end; ' + GUARD_GLOBAL + ' = nil;';
}

function alreadyInstrumented(source) {
  const body = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const match = /^local (_g[0-9a-f]{4,}) = __step_budget(?: or function\(\) end)?; __step_budget = nil;/.exec(body);
  if (!match) return null;
  const sites = [];
  const needle = match[1] + '(';
  let at = body.indexOf(needle);
  while (at !== -1) {
    const close = body.indexOf(')', at + needle.length);
    const digits = body.slice(at + needle.length, close);
    if (/^[0-9]+$/.test(digits)) sites.push({id: Number(digits), at});
    at = body.indexOf(needle, at + needle.length);
  }
  return {source, instrumented: true, alreadyInstrumented: true, sites,
    loops: sites.length, skipped: 0, reason: 'already-instrumented', guard: match[1]};
}

function collectWithTreeSitter(source, limits = {}, call) {
  const Parser = require(require.resolve('tree-sitter', { paths: SEARCH }));
  const grammar = require(require.resolve('tree-sitter-luau', { paths: SEARCH }));
  const parser = new Parser();
  parser.setLanguage(grammar);
  const tree = parser.parse(source);
  try {
    if (tree.rootNode.hasError) return null;
    const positions = [];
    const maxNodes = limits.maxNodes || 250000;
    const maxLoops = limits.maxLoops || MAX_LOOPS;
    let loops = 0, skipped = 0, visited = 0;
    const stack = [tree.rootNode];
    while (stack.length) {
      const node = stack.pop();
      if (++visited > maxNodes) return null;
      if (LOOP_NODES.has(node.type)) {
        loops += 1;
        const block = node.childForFieldName('body') ||
          node.namedChildren.find((child) => child.type === 'block');
        // An empty body has no statement to precede; insert right after the
        // block opener instead so `while true do end` is still bounded.
        if (block) {
          if (positions.length >= maxLoops) skipped += 1;
          else positions.push({ at: block.startIndex, text: ' ' + call + '(' + (positions.length + 1) + '); ' });
        } else {
          const at = bodyKeywordOffset(source, node.startIndex, node.type === 'repeat_statement');
          if (positions.length >= maxLoops) skipped += 1;
          else if (at < 0) skipped += 1;
          else positions.push({ at, text: ' ' + call + '(' + (positions.length + 1) + '); ' });
        }
      }
      const children = node.namedChildren;
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return { positions, loops, skipped };
  } finally {
    if (typeof tree.delete === 'function') tree.delete();
  }
}

function collectWithLuaparse(source, call) {
  const luaparse = require(require.resolve('luaparse', { paths: SEARCH }));
  const ast = luaparse.parse(source, { ranges: true, luaVersion: '5.1', comments: false, scope: false });
  const positions = [];
  let loops = 0, skipped = 0, visited = 0;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || ++visited > 250000) return;
    if (Array.isArray(node)) { for (const item of node) walk(item); return; }
    if (typeof node.type !== 'string') return;
    if (node.type === 'WhileStatement' || node.type === 'RepeatStatement' ||
        node.type === 'ForNumericStatement' || node.type === 'ForGenericStatement') {
      loops += 1;
      const body = node.body;
      if (positions.length >= MAX_LOOPS) skipped += 1;
      else if (Array.isArray(body) && body.length && body[0] && body[0].range) {
        positions.push({ at: body[0].range[0], text: ' ' + call + '(' + (positions.length + 1) + '); ' });
      }
      else {
        // Empty body: place the guard directly after the `do`/`repeat` keyword.
        const text = source.slice(node.range[0], node.range[1]);
        const marker = node.type === 'RepeatStatement' ? /^repeat\b/ : /\bdo\b/;
        const match = marker.exec(text);
        if (match) positions.push({ at: node.range[0] + match.index + match[0].length, text: ' ' + call + '(' + (positions.length + 1) + '); ' });
        else skipped += 1;
      }
    }
    for (const key of Object.keys(node)) {
      if (key === 'range' || key === 'loc') continue;
      const value = node[key];
      if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  return { positions, loops, skipped };
}

/**
 * @param {string} source Lua/Luau target source.
 * @returns {{source: string, instrumented: boolean, loops: number, skipped: number, reason?: string}}
 */
function instrumentLoops(source, options = {}) {
  if (typeof source !== 'string' || source.length === 0) {
    return { source, instrumented: false, loops: 0, skipped: 0, reason: 'empty' };
  }
  const existing = alreadyInstrumented(source);
  if (existing) return existing;
  let collected = null;
  // A caller that runs the target itself may want every loop bounded, not the
  // first 256: the caps move, the defaults do not.
  const limits = {
    maxNodes: Math.max(0, Number(options.maxNodes) || 0) || 250000,
    maxLoops: Math.max(0, Number(options.maxLoops) || 0) || MAX_LOOPS,
  };
  const guardName = guardLocalName(source);
  try { collected = collectWithTreeSitter(source, limits, guardName); } catch { collected = null; }
  if (!collected) {
    try { collected = collectWithLuaparse(source, guardName); } catch {
      // A target the parsers reject (syntax they do not support) is left
      // byte-identical rather than half-rewritten.
      return { source, instrumented: false, loops: 0, skipped: 0, reason: 'unsupported-syntax' };
    }
  }
  if (!collected.positions.length) {
    return { source, instrumented: false, loops: collected.loops, skipped: collected.skipped,
      reason: collected.loops ? 'no-insertion-point' : 'no-loops' };
  }
  const bom = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  const seen = new Set();
  const edits = [{ at: bom, text: prologueFor(guardName) }].concat(collected.positions)
    .filter((edit) => (seen.has(edit.at) ? false : seen.add(edit.at)))
    .sort((a, b) => b.at - a.at);
  const sites = [];
  for (const edit of edits) {
    if (edit.at === bom && edit.text === prologueFor(guardName)) continue;
    const open = edit.text.indexOf('(');
    sites.push({at: edit.at, id: Number(edit.text.slice(open + 1, edit.text.indexOf(')', open)))});
  }
  sites.sort((a, b) => a.id - b.id);
  let output = source;
  for (const edit of edits) output = output.slice(0, edit.at) + edit.text + output.slice(edit.at);
  return { source: output, instrumented: true, sites, loops: collected.loops, skipped: collected.skipped, guard: guardName };
}

module.exports = { instrumentLoops, MAX_LOOPS };
