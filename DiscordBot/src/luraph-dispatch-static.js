'use strict';
// Research only. Specialize the first opcode decision tree; never execute Lua.
// This is VM code, not application source or proof of runtime equivalence.
const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');
const UNKNOWN = Symbol('unknown');
const MAX_SOURCE = 4 * 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;

function evaluate(node, opcodeName, opcode) {
  if (!node) return UNKNOWN;
  if (node.type === 'parenthesized_expression') return evaluate(node.namedChildren[0], opcodeName, opcode);
  if (node.type === 'identifier') return node.text === opcodeName ? opcode : UNKNOWN;
  if (node.type === 'number') {
    const text = node.text.replaceAll('_', '');
    if (!/^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?)$/.test(text)) return UNKNOWN;
    const value = Number(text);
    return Number.isSafeInteger(value) ? value : UNKNOWN;
  }
  if (node.type === 'unary_expression' && node.firstChild?.type === 'not') {
    const value = evaluate(node.childForFieldName('operand'), opcodeName, opcode);
    return typeof value === 'boolean' ? !value : UNKNOWN;
  }
  if (node.type !== 'binary_expression') return UNKNOWN;
  const a = evaluate(node.childForFieldName('left'), opcodeName, opcode);
  const b = evaluate(node.childForFieldName('right'), opcodeName, opcode);
  if (typeof a !== 'number' || typeof b !== 'number') return UNKNOWN;
  const operator = node.children.find(n => !n.isNamed)?.type;
  switch (operator) {
    case '<': return a < b; case '<=': return a <= b;
    case '>': return a > b; case '>=': return a >= b;
    case '==': return a === b; case '~=': return a !== b;
    default: return UNKNOWN;
  }
}

function specializeIf(node, name, opcode) {
  const branches = [node, ...node.namedChildren.filter(n => n.type === 'elseif_statement')];
  for (const branch of branches) {
    const result = evaluate(branch.childForFieldName('condition'), name, opcode);
    if (result === UNKNOWN) return {code:node.text, decisions:0};
    if (result) return specializeBlock(branch.childForFieldName('consequence'), name, opcode);
  }
  const otherwise = node.namedChildren.find(n => n.type === 'else_statement');
  return otherwise ? specializeBlock(otherwise.childForFieldName('body'), name, opcode)
    : {code:'do end', decisions:1};
}

function specializeBlock(block, name, opcode) {
  if (!block) return {code:'do end', decisions:1};
  // Only walk down a lone nested if: do not propagate assumptions through
  // statements that could mutate or shadow the opcode local.
  const statements = block.namedChildren.filter(n => n.type !== 'empty_statement' && n.type !== 'comment');
  if (statements.length !== 1 || statements[0].type !== 'if_statement')
    return {code:'do ' + block.text + ' end', decisions:1};
  const inner = specializeIf(statements[0], name, opcode);
  return {code:'do ' + inner.code + ' end', decisions:inner.decisions + 1};
}

function locate(source) {
  if (Buffer.byteLength(source) > MAX_SOURCE) throw new Error('VM input too large');
  const parser = new Parser(); parser.setLanguage(Luau);
  const tree = parser.parse(source);
  if (tree.rootNode.hasError) throw new Error('VM syntax invalid');
  const candidates = [];
  function visit(node) {
    const loop = (node.type === 'while_statement' && node.childForFieldName('condition')?.type === 'true') ||
                 (node.type === 'repeat_statement' && node.childForFieldName('condition')?.type === 'false');
    if (loop) {
      const statements = node.childForFieldName('body')?.namedChildren.filter(n => n.type !== 'empty_statement' && n.type !== 'comment') || [];
      const local = statements[0], decision = statements[1];
      // Accept a direct array read, optionally parenthesized, but not a call.
      const match = local?.type === 'variable_declaration' && /^local\s+([A-Za-z_]\w*)\s*=\s*\(?\s*[A-Za-z_]\w*\s*\[\s*[A-Za-z_]\w*\s*\]\s*\)?$/.exec(local.text);
      const condition = decision?.childForFieldName('condition');
      const low = match && evaluate(condition, match[1], 15);
      const high = match && evaluate(condition, match[1], 240);
      // Reader loops also use small tag values (e.g. 0–7). Do not mistake
      // those for the wide opcode dispatcher, as earlier versions did.
      if (match && decision?.type === 'if_statement' && typeof low === 'boolean' && typeof high === 'boolean' && low !== high)
        candidates.push({node:decision, name:match[1]});
    }
    for (const child of node.namedChildren) visit(child);
  }
  visit(tree.rootNode);
  if (candidates.length !== 1) throw new Error('ambiguous or unsupported dispatcher');
  return candidates[0];
}

function specializeDispatcher(source) {
  const {node, name} = locate(source);
  const handlers = [];
  let simplified = 0;
  // Account for the untouched VM and fallback before building branches; an
  // unresolved large branch must not be multiplied 256 times in memory.
  let outputBytes = Buffer.byteLength(source) + 32;
  for (let opcode = 0; opcode < 256; opcode++) {
    const fragment = specializeIf(node, name, opcode);
    if (fragment.decisions > 0) simplified++;
    const branch = (opcode ? 'elseif ' : 'if ') + name + ' == ' + opcode + ' then\n' + fragment.code + '\n';
    outputBytes += Buffer.byteLength(branch);
    if (outputBytes > MAX_OUTPUT) throw new Error('specialized VM exceeds output limit');
    handlers.push(branch);
  }
  // Preserve the original tree for values outside the explicitly modelled range.
  const replacement = handlers.join('') + 'else\n' + node.text + '\nend';
  const output = source.slice(0, node.startIndex) + replacement + source.slice(node.endIndex);
  if (Buffer.byteLength(output) > MAX_OUTPUT) throw new Error('specialized VM exceeds output limit');
  const parser = new Parser(); parser.setLanguage(Luau);
  if (parser.parse(output).rootNode.hasError) throw new Error('specialized VM syntax invalid');
  return {output, simplified};
}

module.exports = {specializeDispatcher};
