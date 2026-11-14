'use strict';

const luaparse = require('luaparse');

function isLiteral(node) {
  return node && ['NumericLiteral', 'StringLiteral', 'BooleanLiteral', 'NilLiteral'].includes(node.type);
}

function literalValue(node) {
  if (node.type === 'NilLiteral') return null;
  return node.value;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return null;
  return Object.is(value, -0) ? '0' : String(value);
}

function foldedExpression(node, source) {
  if (node.type === 'UnaryExpression') {
    if (node.operator === 'not' && node.argument.type === 'BooleanLiteral') return String(!node.argument.value);
    if (node.operator === '-' && node.argument.type === 'NumericLiteral') return formatNumber(-node.argument.value);
    if (node.operator === '#' && node.argument.type === 'StringLiteral') {
      return String(Buffer.byteLength(node.argument.value, 'utf8'));
    }
  }

  if (node.type !== 'BinaryExpression') return null;
  const { left, right, operator } = node;

  if (operator === 'and' || operator === 'or') {
    if (left.type !== 'BooleanLiteral') return null;
    const takeRight = operator === 'and' ? left.value : !left.value;
    return takeRight ? source.slice(...right.range) : String(left.value);
  }

  if (left.type === 'NumericLiteral' && right.type === 'NumericLiteral') {
    const a = left.value;
    const b = right.value;
    let value;
    switch (operator) {
      case '+': value = a + b; break;
      case '-': value = a - b; break;
      case '*': value = a * b; break;
      case '/': if (b === 0) return null; value = a / b; break;
      case '%': if (b === 0) return null; value = a - Math.floor(a / b) * b; break;
      case '^': value = a ** b; break;
      case '==': return String(a === b);
      case '~=': return String(a !== b);
      case '<': return String(a < b);
      case '<=': return String(a <= b);
      case '>': return String(a > b);
      case '>=': return String(a >= b);
      default: return null;
    }
    return formatNumber(value);
  }

  if (isLiteral(left) && isLiteral(right) && (operator === '==' || operator === '~=')) {
    const equal = left.type === right.type && literalValue(left) === literalValue(right);
    return String(operator === '==' ? equal : !equal);
  }
  return null;
}

function localAssignment(statement, locals) {
  if (statement.type !== 'AssignmentStatement' || statement.variables.length !== 1 || statement.init.length !== 1) return null;
  const variable = statement.variables[0];
  const value = statement.init[0];
  if (variable.type !== 'Identifier' || !locals.has(variable.name) || !isLiteral(value)) return null;
  return { name: variable.name, valueType: value.type, value: literalValue(value) };
}

function terminatesBlock(statement) {
  if (statement.type === 'ReturnStatement' || statement.type === 'BreakStatement') return true;
  if (statement.type === 'DoStatement' && statement.body.length) {
    return terminatesBlock(statement.body[statement.body.length - 1]);
  }
  return false;
}

function simplifyPass(source) {
  let ast;
  try {
    ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true });
  } catch {
    return { source, changes: 0 };
  }

  const edits = [];
  const addEdit = (node, replacement = '') => {
    if (Array.isArray(node.range) && node.range[1] >= node.range[0]) {
      edits.push({ start: node.range[0], end: node.range[1], replacement });
    }
  };

  function walkBlock(statements, inheritedLocals = new Set()) {
    if (!Array.isArray(statements)) return;
    const locals = new Set(inheritedLocals);
    for (const statement of statements) {
      if (statement.type === 'LocalStatement') {
        for (const variable of statement.variables) if (variable.type === 'Identifier') locals.add(variable.name);
      } else if (statement.type === 'LocalFunctionStatement') {
        locals.add(statement.identifier.name);
      }
    }

    let terminalIndex = -1;
    for (let i = 0; i < statements.length; i++) {
      if (terminatesBlock(statements[i])) {
        terminalIndex = i;
        break;
      }
    }
    const liveStatements = terminalIndex < 0 ? statements : statements.slice(0, terminalIndex + 1);
    if (terminalIndex >= 0 && terminalIndex + 1 < statements.length) {
      const deadRange = [statements[terminalIndex + 1].range[0], statements.at(-1).range[1]];
      if (!source.slice(...deadRange).includes('--')) addEdit({ range: deadRange });
    }

    for (let i = 0; i + 1 < liveStatements.length; i++) {
      const current = localAssignment(liveStatements[i], locals);
      const next = localAssignment(liveStatements[i + 1], locals);
      if (current && next && current.name === next.name && current.valueType === next.valueType && current.value === next.value) {
        addEdit(liveStatements[i + 1]);
      }
    }

    for (const statement of liveStatements) walkNode(statement, locals);
  }

  function walkNode(node, locals) {
    if (!node || typeof node !== 'object') return;

    if (node.type === 'FunctionDeclaration' || node.type === 'LocalFunctionStatement') {
      walkBlock(node.body, locals);
    } else if (node.type === 'IfStatement') {
      for (const clause of node.clauses) {
        walkNode(clause.condition, locals);
        walkBlock(clause.body, locals);
      }
      if (node.elseBody) walkBlock(node.elseBody, locals);
    } else if (['WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement', 'DoStatement'].includes(node.type)) {
      walkBlock(node.body, locals);
    }

    if (['UnaryExpression', 'BinaryExpression'].includes(node.type)) {
      const replacement = foldedExpression(node, source);
      if (replacement !== null && !source.slice(...node.range).includes('--')) {
        addEdit(node, replacement);
        return;
      }
    }

    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens', 'body', 'clauses', 'elseBody'].includes(key)) continue;
      if (Array.isArray(value)) {
        for (const child of value) walkNode(child, locals);
      } else if (value && typeof value === 'object') {
        walkNode(value, locals);
      }
    }
  }

  walkBlock(ast.body);
  if (!edits.length) return { source, changes: 0 };

  const selected = [];
  for (const edit of edits.sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (selected.some((existing) => edit.start < existing.end && edit.end > existing.start)) continue;
    selected.push(edit);
  }
  let result = source;
  for (const edit of selected.sort((a, b) => b.start - a.start)) {
    result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
  }
  try {
    luaparse.parse(result, { luaVersion: '5.1' });
    return { source: result, changes: selected.length };
  } catch {
    return { source, changes: 0 };
  }
}

function simplifyLua(source) {
  let current = source;
  let changes = 0;
  for (let pass = 0; pass < 8; pass++) {
    const result = simplifyPass(current);
    if (!result.changes || result.source === current) break;
    current = result.source;
    changes += result.changes;
  }
  return { source: current, changes };
}

module.exports = { simplifyLua };
