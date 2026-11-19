'use strict';
// Bounded source-level Luau dispatcher lifting. It never executes input.
// Only independently proven, acyclic numeric states are unfolded; all other
// code is kept verbatim. In particular, runtime conditions are not evaluated.
const path = require('node:path');
let Parser, Luau;
try { Parser = require('tree-sitter'); Luau = require('tree-sitter-luau'); }
catch {
  const root = path.resolve(__dirname, '../../../DiscordBot/node_modules');
  Parser = require(path.join(root, 'tree-sitter')); Luau = require(path.join(root, 'tree-sitter-luau'));
}
const parser = new Parser(); parser.setLanguage(Luau);
class Unsupported extends Error {}

function children(node) { return node ? node.namedChildren : []; }
function refs(node, name) {
  const todo = [node];
  while (todo.length) {
    const n = todo.pop();
    if (n.type === 'identifier' && n.text === name) return true;
    todo.push(...children(n));
  }
  return false;
}
function has(node, types) {
  const todo = [node];
  while (todo.length) { const n = todo.pop(); if (types.has(n.type)) return true; todo.push(...children(n)); }
  return false;
}
function integer(n) {
  if (!Number.isSafeInteger(n) || Math.abs(n) > 2 ** 31) throw new Unsupported();
  return n;
}
function numeric(node, name, value) {
  if (!node) throw new Unsupported();
  if (node.type === 'number' && /^\d+$/.test(node.text)) return integer(Number(node.text));
  if (node.type === 'identifier' && node.text === name) return value;
  if (node.type === 'parenthesized_expression' && children(node).length === 1) return numeric(children(node)[0], name, value);
  if (node.type === 'unary_expression' && node.children[0].text === '-') {
    const operand = numeric(node.childForFieldName('operand'), name, value);
    if (typeof operand !== 'number') throw new Unsupported();
    return integer(-operand);
  }
  if (node.type !== 'binary_expression') throw new Unsupported();
  const a = numeric(node.childForFieldName('left'), name, value), b = numeric(node.childForFieldName('right'), name, value);
  if (typeof a !== 'number' || typeof b !== 'number') throw new Unsupported();
  const op = node.children.find(x => !x.isNamed)?.text;
  if (op === '+') return integer(a + b);
  if (op === '-') return integer(a - b);
  if (op === '*') return integer(a * b);
  if (op === '%' && b > 0) return integer(((a % b) + b) % b);
  if (op === '<') return a < b;
  if (op === '<=') return a <= b;
  if (op === '>') return a > b;
  if (op === '>=') return a >= b;
  if (op === '==') return a === b;
  if (op === '~=') return a !== b;
  throw new Unsupported();
}
function assignment(node) {
  if (!node || !['assignment_statement', 'update_statement'].includes(node.type)) return null;
  const list = node.namedChildren.find(n => n.type === 'variable_list');
  const values = node.namedChildren.find(n => n.type === 'expression_list');
  if (children(list).length !== 1 || children(values).length !== 1 || children(list)[0].type !== 'identifier') return null;
  return { name: children(list)[0].text, value: children(values)[0], op: node.children.find(n => !n.isNamed)?.text };
}
function select(node, name, value) {
  const clauses = [node, ...children(node).filter(n => n.type === 'elseif_statement')];
  for (const clause of clauses) {
    const result = numeric(clause.childForFieldName('condition'), name, value);
    if (typeof result !== 'boolean') throw new Unsupported();
    if (result) return clause.childForFieldName('consequence');
  }
  const otherwise = children(node).find(n => n.type === 'else_statement');
  if (!otherwise) throw new Unsupported();
  return otherwise.childForFieldName('body');
}
function targets(expr, name) {
  if (expr.type === 'number') return [numeric(expr, name, 0)];
  if (expr.type !== 'if_expression') throw new Unsupported();
  const cond = expr.childForFieldName('condition');
  const yes = expr.childForFieldName('consequence');
  const alt = children(expr).find(n => n.type === 'else_clause');
  if (!cond || refs(cond, name) || !yes || !alt || children(expr).some(n => n.type === 'elseif_clause')) throw new Unsupported();
  const no = alt.childForFieldName('consequence') || children(alt)[0];
  if (refs(yes, name) || refs(no, name)) throw new Unsupported();
  const a = numeric(yes, name, 0), b = numeric(no, name, 0);
  if (typeof a !== 'number' || typeof b !== 'number') throw new Unsupported();
  return [a, b];
}
function lift(loop, initial, name) {
  if (loop.childForFieldName('condition')?.type !== 'true' || loop.text.includes('--')) throw new Unsupported();
  const body = children(loop.childForFieldName('body'));
  let remap = null, dispatch;
  if (body.length === 1) [dispatch] = body;
  else if (body.length === 2) [remap, dispatch] = body;
  else throw new Unsupported();
  if (dispatch?.type !== 'if_statement') throw new Unsupported();
  const remapWrite = remap && assignment(remap);
  if (remap && (!remapWrite || remapWrite.name !== name || !['=', '+=', '-='].includes(remapWrite.op))) throw new Unsupported();
  let steps = 0, total = 0;
  function trace(state, visited, depth) {
    if (++steps > 256 || depth > 48 || visited.has(state)) throw new Unsupported();
    const nextVisited = new Set(visited); nextVisited.add(state);
    let mapped = state;
    if (remapWrite) {
      const r = numeric(remapWrite.value, name, state);
      if (typeof r !== 'number') throw new Unsupported();
      mapped = remapWrite.op === '+=' ? integer(state + r) : remapWrite.op === '-=' ? integer(state - r) : r;
    }
    let block = select(dispatch, name, mapped);
    while (block && children(block).length === 1 && children(block)[0].type === 'if_statement') {
      block = select(children(block)[0], name, mapped);
    }
    const seq = children(block);
    if (!seq.length) throw new Unsupported();
    let tail = seq.at(-1), action = tail.type;
    if (action === 'continue_statement') { seq.pop(); tail = seq.at(-1); action = tail?.type; }
    let transition = assignment(tail);
    if (transition?.name !== name) transition = null;
    if (transition && transition.op !== '=') throw new Unsupported();
    if (!transition && !['break_statement', 'return_statement'].includes(action)) throw new Unsupported();
    const statements = transition ? seq : seq.slice(0, -1);
    for (const statement of statements) {
      if (transition && statement.id === tail.id) continue;
      if (refs(statement, name) || has(statement, new Set(['break_statement', 'continue_statement']))) throw new Unsupported();
    }
    if (action === 'return_statement' && refs(tail, name)) throw new Unsupported();
    const raw = statements.map(x => x.text);
    if (action === 'return_statement') raw.push(tail.text);
    let rest = '';
    if (transition) {
      const options = targets(transition.value, name);
      const a = trace(options[0], nextVisited, depth + 1);
      if (options.length === 1 || options[0] === options[1]) rest = a;
      else {
        const b = trace(options[1], nextVisited, depth + 1);
        rest = `if ${name} == ${options[0]} then\n${a}\nelse\n${b}\nend`;
      }
    }
    const text = `do\n${remap ? remap.text + '\n' : ''}do\n${raw.join('\n')}\nend\n${rest}\nend`;
    total += text.length;
    if (total > 100000) throw new Unsupported();
    return text;
  }
  return trace(initial, new Set(), 0);
}
function localName(node) {
  if (node?.type !== 'variable_declaration') return null;
  const declaration = children(node)[0];
  const a = assignment(declaration);
  if (!a || !/^Arena\d+$/.test(a.name)) return null;
  return a;
}
function transform(source) {
  let count = 0;
  // Re-parse after each batch, so nested edits never overlap stale positions.
  for (let pass = 0; pass < 8; pass++) {
    const root = parser.parse(source).rootNode;
    if (root.hasError) throw new Error('invalid Luau input');
    const loops = [], all = [root], occurrences = new Map();
    while (all.length) {
      const node = all.pop();
      if (node.type === 'while_statement') loops.push(node);
      if (node.type === 'identifier' && /^Arena\d+$/.test(node.text)) {
        const list = occurrences.get(node.text) || []; list.push(node); occurrences.set(node.text, list);
      }
      all.push(...children(node));
    }
    const edits = [];
    for (const loop of loops) {
      const siblings = children(loop.parent), at = siblings.findIndex(n => n.id === loop.id);
      if (at < 1) continue;
      let local = localName(siblings[at - 1]), init = local, declaration = siblings[at - 1], assigned = null;
      if (!local && at >= 2) {
        assigned = siblings[at - 1]; init = assignment(assigned); declaration = siblings[at - 2]; local = localName(declaration);
        if (!local || !init || init.name !== local.name || init.op !== '=' || local.value.type !== 'nil') continue;
      }
      if (!local || !init || init.op !== '=') continue;
      try {
        const initial = numeric(init.value, local.name, 0);
        if (typeof initial !== 'number') continue;
        const spans = [loop, declaration, ...(assigned ? [assigned] : [])];
        if ((occurrences.get(local.name) || []).some(n => !spans.some(x => n.startIndex >= x.startIndex && n.endIndex <= x.endIndex))) continue;
        const text = lift(loop, initial, local.name);
        if (edits.some(e => loop.startIndex < e.end && e.start < loop.endIndex)) continue;
        edits.push({ start: loop.startIndex, end: loop.endIndex, text });
      } catch (error) { if (!(error instanceof Unsupported)) throw error; }
    }
    if (!edits.length) break;
    for (const e of edits.sort((a, b) => b.start - a.start)) source = source.slice(0, e.start) + e.text + source.slice(e.end);
    count += edits.length;
    if (Buffer.byteLength(source) > 8 * 1024 * 1024) throw new Error('output limit');
  }
  if (parser.parse(source).rootNode.hasError) throw new Error('invalid transformed output');
  return { source, loops: count };
}
function sameTokens(a, b) {
  const leftRoot = parser.parse(a).rootNode, rightRoot = parser.parse(b).rootNode;
  if (leftRoot.hasError || rightRoot.hasError) return false;
  function* leaves(root) {
    const stack = [root];
    while (stack.length) {
      const n = stack.pop();
      if (!n.childCount) yield [n.type, n.text];
      else for (let i = n.childCount - 1; i >= 0; i--) stack.push(n.child(i));
    }
  }
  const left = leaves(leftRoot), right = leaves(rightRoot);
  for (;;) {
    const x = left.next(), y = right.next();
    if (x.done || y.done) return x.done === y.done;
    if (x.value[0] !== y.value[0] || x.value[1] !== y.value[1]) return false;
  }
}
function formatConservatively(source, indentSize = 2) {
  if (!Number.isInteger(indentSize) || indentSize < 1 || indentSize > 8) throw new Error('invalid indent');
  const fs = require('node:fs'), { spawnSync } = require('node:child_process');
  const candidates = [process.env.STYLUA_EXECUTABLE, path.resolve(__dirname, '../node_modules/.bin/stylua'),
    path.resolve(__dirname, '../../../DiscordBot/node_modules/.bin/stylua'), '/app/node_modules/.bin/stylua'].filter(Boolean);
  const stylua = candidates.find(fs.existsSync);
  if (!stylua) return source;
  const formatted = spawnSync(stylua, ['--verify', '--syntax', 'Luau', '--indent-type', 'Spaces', '--indent-width', String(indentSize), '--line-endings', 'Unix', '--call-parentheses', 'Input', '--collapse-simple-statement', 'Never', '-'],
    { input: source, encoding: 'utf8', timeout: 20000, maxBuffer: 16 * 1024 * 1024 });
  if (formatted.status !== 0 || !formatted.stdout || !sameTokens(source, formatted.stdout)) return source;
  return source.endsWith('\n') ? formatted.stdout : formatted.stdout.replace(/\n$/, '');
}
module.exports = { transform, sameTokens, formatConservatively };
