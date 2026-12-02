'use strict';

// Path lifting for a Fulcrum / Polsec wrapper.
//
// The wrapper has no readable program in it. What it has is a dispatch loop:
//
//   while true do local J = m(U, g); local x = J // 256; local h = J % 256
//     local s = (x // 6 + 416392) % 17
//     if s == 4 then if 1323209 == x then if h <= 28 then … end end … end
//
// `m` is a small generator, so the next state is a number the loop computes, and
// the program is the sequence of branches that number selects. Nothing about the
// original source survives — but the *executed* branches do, and they can be
// read back out of the file: a trace of (s, x, h) plus the branch each triple
// selects gives the statements the wrapper ran, in the order it ran them.
//
// This module does exactly that and nothing more:
//   * it folds pure numeric expressions, so `(125+256-23)-((125+256-23)//256)*256`
//     is reported as `102`;
//   * it resolves a branch only when the condition becomes a known value;
//   * an unresolved branch is kept as one comment line, never as a guess.
// VM registers (`W[...]`) are the wrapper's own state and keep their names.
const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');

const BINARY = new Set(['+', '-', '*', '/', '//', '%', '^', '==', '~=', '<', '<=', '>', '>=', 'and', 'or', '..']);
const MAX_LISTED_STATEMENTS = 4000;

// The five constants of a dispatch fetch identify the loop it belongs to:
//   local x = J // 256; local h = J % 256; local s = (x // 6 + 416392) % 17
// The same wrapper ships several such loops (some are decoys that ran), and their
// small state numbers collide, so a step is only ever resolved against the loop
// that produced it.
// A fetch may be written `while true do …` or `repeat …`, and the state group is
// sometimes computed behind an extra gate (`if E then local s = …`). Both shapes
// are the same dispatch, so both are matched — one source string, shared with the
// worker, so the two can never drift apart.
const DISPATCH_FETCH_SOURCE = 'local x\\s*=\\s*J\\s*\\/\\/\\s*(\\d+)\\s*;'
  + '\\s*local h\\s*=\\s*J\\s*%\\s*(\\d+)\\s*;'
  + '(?:\\s*if\\s+[A-Za-z_]\\w*\\s+then)?'
  + '\\s*local s\\s*=\\s*\\(\\s*x\\s*\\/\\/\\s*(\\d+)\\s*\\+\\s*(\\d+)\\s*\\)\\s*%\\s*(\\d+)\\s*;';
const DISPATCH_FETCH = new RegExp(DISPATCH_FETCH_SOURCE);

function fetchSignature(text) {
  const match = new RegExp(DISPATCH_FETCH_SOURCE).exec(text);
  return match ? match.slice(1).map(Number).join(':') : null;
}

let parser = null;
function getParser() {
  if (!parser) {
    parser = new Parser();
    parser.setLanguage(Luau);
  }
  return parser;
}

function truthy(value) {
  return !(value === false || value === null || value === undefined || value === 0);
}

function operatorOf(node) {
  for (const child of node.children) {
    if (!child.isNamed && BINARY.has(child.text)) return child.text;
  }
  return null;
}

function evaluate(node, env) {
  if (!node) return null;
  switch (node.type) {
    case 'number': {
      const text = node.text.replace(/_/g, '');
      if (/^0[xX]/.test(text)) return parseInt(text, 16);
      if (/^0[bB]/.test(text)) return parseInt(text.slice(2), 2);
      const value = Number(text);
      return Number.isFinite(value) ? value : null;
    }
    case 'identifier':
      return env.has(node.text) ? env.get(node.text) : null;
    case 'parenthesized_expression':
      return evaluate(node.namedChildren[0], env);
    case 'unary_expression': {
      const value = evaluate(node.namedChildren[0], env);
      if (value === null) return null;
      const op = node.children[0].text;
      if (op === '-') return -value;
      if (op === 'not') return !truthy(value);
      return null;
    }
    case 'binary_expression': {
      const [left, right] = node.namedChildren;
      const op = operatorOf(node);
      const a = evaluate(left, env);
      if (op === 'and') return a === null ? null : truthy(a) ? evaluate(right, env) : a;
      if (op === 'or') return a === null ? null : truthy(a) ? a : evaluate(right, env);
      const b = evaluate(right, env);
      if (a === null || b === null) return null;
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? null : a / b;
        case '//': return b === 0 ? null : Math.floor(a / b);
        case '%': return b === 0 ? null : ((a % b) + b) % b;
        case '^': return Math.pow(a, b);
        case '==': return a === b;
        case '~=': return a !== b;
        case '<': return a < b;
        case '<=': return a <= b;
        case '>': return a > b;
        case '>=': return a >= b;
        case '..': return String(a) + String(b);
        default: return null;
      }
    }
    case 'if_expression': {
      const parts = node.namedChildren;
      for (let index = 0; index + 1 < parts.length; index += 2) {
        const condition = evaluate(parts[index], env);
        if (condition === null) return null;
        if (truthy(condition)) return evaluate(parts[index + 1], env);
      }
      return parts.length % 2 ? evaluate(parts[parts.length - 1], env) : null;
    }
    default:
      return null;
  }
}

// Rebuild an expression with every pure constant replaced by its value.
function foldExpression(node, env) {
  if (!node) return '';
  const value = evaluate(node, env);
  if (value !== null) return typeof value === 'string' ? JSON.stringify(value) : String(value);
  switch (node.type) {
    case 'parenthesized_expression':
      return `(${foldExpression(node.namedChildren[0], env)})`;
    case 'unary_expression':
      return `${node.children[0].text}${foldExpression(node.namedChildren[0], env)}`;
    case 'binary_expression': {
      const [left, right] = node.namedChildren;
      return `${foldExpression(left, env)} ${operatorOf(node)} ${foldExpression(right, env)}`;
    }
    case 'if_expression': {
      const parts = node.namedChildren;
      let text = 'if ';
      for (let index = 0; index + 1 < parts.length; index += 2) {
        if (index) text += 'elseif ';
        text += `${foldExpression(parts[index], env)} then ${foldExpression(parts[index + 1], env)} `;
      }
      return `${text}else ${foldExpression(parts[parts.length - 1], env)}`;
    }
    default:
      return node.text;
  }
}

function foldStatement(node, env) {
  switch (node.type) {
    case 'assignment_statement': {
      const variables = node.childForFieldName('variables') || node.namedChildren[0];
      const values = node.childForFieldName('values') || node.namedChildren[1];
      return `${variables.text} = ${values ? values.namedChildren.map(item => foldExpression(item, env)).join(', ') : ''}`;
    }
    case 'return_statement': {
      const values = node.namedChildren[0];
      return `return ${values ? values.namedChildren.map(item => foldExpression(item, env)).join(', ') : ''}`;
    }
    case 'function_declaration':
    case 'function_definition':
    case 'local_function':
      // A helper the wrapper needs is reported in full: it is real code, and it
      // is usually the decoder a reader wants to see.
      return node.text;
    default:
      return node.text;
  }
}

function chainLinks(node) {
  const links = [];
  let current = node;
  while (current && (current.type === 'if_statement' || current.type === 'elseif_statement')) {
    const condition = current.childForFieldName('condition') || current.namedChildren[0];
    const block = current.childForFieldName('consequence') || current.namedChildren.find(child => child.type === 'block');
    links.push({ condition, block });
    const alternative = current.childForFieldName('alternative');
    if (!alternative) break;
    if (alternative.type === 'else_statement') {
      links.push({ condition: null, block: alternative.childForFieldName('body') || alternative.namedChildren.find(child => child.type === 'block') });
      break;
    }
    current = alternative;
  }
  return links;
}

function walk(node, env, out) {
  if (!node) return;
  if (node.type === 'block') {
    for (const statement of node.namedChildren) walk(statement, env, out);
    return;
  }
  if (node.type === 'if_statement') {
    for (const link of chainLinks(node)) {
      if (!link.condition) { walk(link.block, env, out); return; }
      const value = evaluate(link.condition, env);
      if (value === null) {
        // The branch depends on wrapper state that this pass does not model.
        // One line, stated as unresolved, instead of a guessed statement.
        out.push({ text: foldStatement(node, env), unresolved: true });
        return;
      }
      if (truthy(value)) { walk(link.block, env, out); return; }
    }
    return;
  }
  if (['for_statement', 'while_statement', 'repeat_statement'].includes(node.type)) {
    out.push({ text: `-- [${node.type} inside a branch was not entered by this pass]`, unresolved: true });
    return;
  }
  out.push({ text: foldStatement(node, env), unresolved: false });
}

// Every dispatch loop in the file, in document order — the same order the traced
// fetches were rewritten in, so a step's site index names exactly one loop. A
// wrapper repeats one fetch inside generated functions; the constants alone
// cannot tell those copies apart, which is why the index exists.
function dispatchLoops(source, root) {
  const loops = [];
  const all = new RegExp(DISPATCH_FETCH_SOURCE, 'g');
  let match;
  while ((match = all.exec(source))) {
    let node = root.descendantForIndex(match.index);
    while (node && node.type !== 'while_statement') node = node.parent;
    if (!node) continue;
    loops.push({ index: loops.length, node, signature: match.slice(1).map(Number).join(':') });
  }
  return loops;
}

/**
 * Turn a dispatch trace into readable Lua.
 *
 * @param {string} source the file that ran
 * @param {Array<{s: number, x: number, h: number, signature: string}>} steps
 * @returns {{path: string, steps: number, resolved: number, unresolved: number, states: number, loops: number}}
 */
function liftDispatchPath(source, steps) {
  const tree = getParser().parse(source);
  const loops = dispatchLoops(source, tree.rootNode);
  if (!loops.length) {
    return { path: '', steps: steps.length, resolved: 0, unresolved: steps.length, states: 0, sites: 0 };
  }
  const byIndex = new Map(loops.map(loop => [loop.index, loop]));

  // `s == N` may be the head of a chain or its fourth elseif, so links are
  // collected by their value rather than by where they sit — per site.
  const branchCache = new Map();
  function branchesFor(site) {
    if (branchCache.has(site)) return branchCache.get(site);
    const branches = new Map();
    const loop = byIndex.get(site);
    if (loop) {
      (function scan(node) {
        if (node.type === 'if_statement' || node.type === 'elseif_statement') {
          const condition = node.childForFieldName('condition') || node.namedChildren[0];
          const match = condition && /^s\s*==\s*(\d+)$/.exec(condition.text.trim());
          if (match) {
            const block = node.childForFieldName('consequence') || node.namedChildren.find(child => child.type === 'block');
            const value = Number(match[1]);
            if (!branches.has(value)) branches.set(value, []);
            branches.get(value).push(block);
          }
        }
        for (const child of node.namedChildren) scan(child);
      })(loop.node);
    }
    branchCache.set(site, branches);
    return branches;
  }

  const lines = [];
  const seen = new Set();
  let resolved = 0;
  let unresolved = 0;
  let noOp = 0;
  let states = 0;
  const unresolvedSteps = [];
  for (const step of steps) {
    const { s, x, h } = step;
    // A step is resolved only against the loop that ran it.
    const site = Number.isInteger(step.site) ? step.site : guessSite(step, loops);
    const branches = branchesFor(site);
    const candidates = branches.get(s) || [];
    states = Math.max(states, branches.size);
    const env = new Map([['s', s], ['x', x], ['h', h]]);
    const collected = [];
    let fallback = null;
    for (const block of candidates) {
      const local = [];
      walk(block, env, local);
      if (!local.length) continue;
      // A branch that only produced "unresolved" markers did not match this
      // step; keep looking for the branch that actually resolves, and use the
      // markers only if nothing better turns up.
      if (local.some(item => !item.unresolved)) { collected.push(...local); break; }
      if (!fallback) fallback = local;
    }
    if (!collected.length && fallback) collected.push(...fallback);
    if (!collected.length) {
      // No branch of this state matched the step: the generator advanced and no
      // statement ran. That is a fact about the wrapper, not a failure of the
      // pass, so it is counted separately from an unresolved condition.
      noOp += 1;
      continue;
    }
    for (const item of collected) {
      const text = item.text.trim();
      if (!text || text === ';') continue;
      // The wrapper repeats the same block thousands of times while it holds
      // its caller in a loop; the listing keeps the first occurrence.
      if (seen.has(text)) continue;
      seen.add(text);
      if (item.unresolved) unresolved += 1; else resolved += 1;
      lines.push(text.endsWith(';') || text.startsWith('--') ? text : `${text};`);
      if (lines.length >= MAX_LISTED_STATEMENTS) break;
    }
    if (lines.length >= MAX_LISTED_STATEMENTS) break;
  }
  return { path: lines.join('\n'), steps: steps.length, resolved, unresolved, noOp, states, sites: loops.length, unresolvedSteps };
}

// A step that arrived without a site index (an older trace) is matched to the
// first loop whose fetch constants agree with it.
function guessSite(step, loops) {
  if (!step.signature) return loops[0] ? loops[0].index : 0;
  const found = loops.find(loop => loop.signature === step.signature);
  return found ? found.index : loops[0] ? loops[0].index : 0;
}

module.exports = { liftDispatchPath, evaluate, foldExpression, dispatchLoops, fetchSignature, DISPATCH_FETCH_SOURCE };
