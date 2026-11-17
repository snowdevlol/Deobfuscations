'use strict';

// Recognize one exact, self-contained arithmetic bitwise XOR algorithm. This
// proves the result only for integer operands in [0, 255], not for arbitrary
// Lua numbers. The matcher uses the AST and rejects additional statements,
// shadowing and side effects. No submitted code is ever executed.
function isByteXorFunction(fn) {
  if (isRegisterByteXorFunction(fn)) return true;
  if (fn?.type !== 'FunctionDeclaration' || fn.parameters?.length !== 2 || fn.body?.length !== 3) return false;
  const [left, right] = fn.parameters;
  if (left.type !== 'Identifier' || right.type !== 'Identifier') return false;
  const [init, loop, ret] = fn.body;
  if (init.type !== 'LocalStatement' || init.variables.length !== 2 || init.init.length !== 2) return false;
  const [result, weight] = init.variables;
  const id = (node, name) => node?.type === 'Identifier' && node.name === name;
  const num = (node, value) => node?.type === 'NumericLiteral' && node.value === value;
  const op = (node, operator) => node?.type === 'BinaryExpression' && node.operator === operator;
  if (result.type !== 'Identifier' || weight.type !== 'Identifier' || !num(init.init[0], 0) || !num(init.init[1], 1)) return false;
  if (ret.type !== 'ReturnStatement' || ret.arguments.length !== 1 || !id(ret.arguments[0], result.name)) return false;
  if (loop.type === 'WhileStatement') {
    const cond = loop.condition;
    const positive = (n, operand) => (op(n, '>') && id(n.left, operand) && num(n.right, 0))
      || (op(n, '<') && num(n.left, 0) && id(n.right, operand));
    if (cond?.type !== 'LogicalExpression' || cond.operator !== 'or'
      || !positive(cond.left, left.name) || !positive(cond.right, right.name)) return false;
  } else if (loop.type === 'ForNumericStatement') {
    if (loop.variable?.type !== 'Identifier' || !num(loop.start, 1) || !num(loop.end, 8)
      || (loop.step && !num(loop.step, 1))) return false;
  } else return false;
  if (loop.body.length !== 3) return false;
  const [parts, conditional, advance] = loop.body;
  if (parts.type !== 'LocalStatement' || parts.variables.length !== 2 || parts.init.length !== 2) return false;
  const [x, y] = parts.variables;
  if (x.type !== 'Identifier' || y.type !== 'Identifier') return false;
  const names = [left.name, right.name, result.name, weight.name, x.name, y.name];
  if (loop.type === 'ForNumericStatement') names.push(loop.variable.name);
  if (new Set(names).size !== names.length) return false;
  if (!op(parts.init[0], '%') || !id(parts.init[0].left, left.name) || !num(parts.init[0].right, 2)
    || !op(parts.init[1], '%') || !id(parts.init[1].left, right.name) || !num(parts.init[1].right, 2)) return false;
  if (conditional.type !== 'IfStatement' || conditional.clauses.length !== 1) return false;
  const clause = conditional.clauses[0], condition = clause.condition;
  if (clause.type !== 'IfClause' || !op(condition, '~=') || !id(condition.left, x.name) || !id(condition.right, y.name)
    || clause.body.length !== 1) return false;
  const add = clause.body[0];
  if (add.type !== 'AssignmentStatement' || add.variables.length !== 1 || add.init.length !== 1
    || !id(add.variables[0], result.name) || !op(add.init[0], '+')
    || !id(add.init[0].left, result.name) || !id(add.init[0].right, weight.name)) return false;
  if (advance.type !== 'AssignmentStatement' || advance.variables.length !== 3 || advance.init.length !== 3
    || !id(advance.variables[0], left.name) || !id(advance.variables[1], right.name) || !id(advance.variables[2], weight.name)) return false;
  const halved = (node, operand, bit) => op(node, '/') && num(node.right, 2)
    && op(node.left, '-') && id(node.left.left, operand) && id(node.left.right, bit);
  return halved(advance.init[0], left.name, x.name) && halved(advance.init[1], right.name, y.name)
    && op(advance.init[2], '*') && id(advance.init[2].left, weight.name) && num(advance.init[2].right, 2);
}
// Equivalent register-style algorithm: process both inputs until one reaches
// zero, then process the remaining operand. Every instruction is matched;
// unknown writes, branches and captured/global values are rejected.
function isRegisterByteXorFunction(fn) {
  if (fn?.type !== 'FunctionDeclaration' || fn.parameters?.length !== 2 || fn.body?.length !== 7) return false;
  const [left, right] = fn.parameters;
  if (left.type !== 'Identifier' || right.type !== 'Identifier') return false;
  const [locals, initWeight, initResult, firstLoop, choose, secondLoop, ret] = fn.body;
  if (locals.type !== 'LocalStatement' || locals.init.length || locals.variables.some(v => v.type !== 'Identifier')) return false;
  const declared = new Set(locals.variables.map(v => v.name));
  if (declared.size !== locals.variables.length || declared.has(left.name) || declared.has(right.name) || left.name === right.name) return false;
  const id = (n, name) => n?.type === 'Identifier' && n.name === name;
  const num = (n, value) => n?.type === 'NumericLiteral' && n.value === value;
  const op = (n, value) => n?.type === 'BinaryExpression' && n.operator === value;
  const assign = n => n?.type === 'AssignmentStatement' && n.variables.length === 1 && n.init.length === 1
    && n.variables[0].type === 'Identifier' ? [n.variables[0].name, n.init[0]] : null;
  const w = assign(initWeight), r = assign(initResult);
  if (!w || !r || !num(w[1], 1) || !num(r[1], 0) || w[0] === r[0] || !declared.has(w[0]) || !declared.has(r[0])) return false;
  if (ret.type !== 'ReturnStatement' || ret.arguments.length !== 1 || !id(ret.arguments[0], r[0])) return false;
  const positive = (n, name) => (op(n, '<') && num(n.left, 0) && id(n.right, name))
    || (op(n, '>') && id(n.left, name) && num(n.right, 0));
  const condition = firstLoop.condition;
  if (firstLoop.type !== 'WhileStatement' || condition?.type !== 'LogicalExpression' || condition.operator !== 'and'
    || !positive(condition.left, left.name) || !positive(condition.right, right.name) || firstLoop.body.length !== 10) return false;
  const body = firstLoop.body, x = assign(body[0]), y = assign(body[1]), q = assign(body[3]), t = assign(body[5]);
  if (!x || !y || !q || !t || ![x[0], y[0], q[0], t[0]].every(name => declared.has(name))
    || new Set([w[0], r[0], x[0], y[0], q[0], t[0]]).size !== 6) return false;
  const rem = (n, name) => op(n, '%') && id(n.left, name) && num(n.right, 2);
  const subtract = (n, a, b) => op(n, '-') && id(n.left, a) && id(n.right, b);
  const binaryAssign = (n, name, operator, a, b, constant = false) => {
    const item = assign(n);
    return item && item[0] === name && op(item[1], operator) && id(item[1].left, a)
      && (constant ? num(item[1].right, b) : id(item[1].right, b));
  };
  const move = (n, name, from) => { const item = assign(n); return item && item[0] === name && id(item[1], from); };
  const branch = (n, test, statement) => n?.type === 'IfStatement' && n.clauses.length === 1
    && n.clauses[0].type === 'IfClause' && test(n.clauses[0].condition)
    && n.clauses[0].body.length === 1 && statement(n.clauses[0].body[0]);
  const addWeight = n => binaryAssign(n, r[0], '+', r[0], w[0]);
  if (!rem(x[1], left.name) || !rem(y[1], right.name)
    || !branch(body[2], c => op(c, '~=') && id(c.left, x[0]) && id(c.right, y[0]), addWeight)
    || !subtract(q[1], left.name, x[0]) || !binaryAssign(body[4], q[0], '/', q[0], 2, true)
    || !subtract(t[1], right.name, y[0]) || !binaryAssign(body[6], t[0], '/', t[0], 2, true)
    || !binaryAssign(body[7], w[0], '*', w[0], 2, true)
    || !move(body[8], right.name, t[0]) || !move(body[9], left.name, q[0])) return false;
  if (!branch(choose, c => op(c, '>') && id(c.left, right.name) && id(c.right, left.name), n => move(n, left.name, right.name))) return false;
  if (secondLoop.type !== 'WhileStatement' || !positive(secondLoop.condition, left.name) || secondLoop.body.length !== 6) return false;
  const tail = secondLoop.body, x2 = assign(tail[0]), y2 = assign(tail[2]);
  return !!(x2 && y2 && x2[0] === x[0] && y2[0] === y[0] && rem(x2[1], left.name)
    && branch(tail[1], c => positive(c, x[0]), addWeight)
    && subtract(y2[1], left.name, x[0]) && binaryAssign(tail[3], y[0], '/', y[0], 2, true)
    && binaryAssign(tail[4], w[0], '*', w[0], 2, true) && move(tail[5], left.name, y[0]));
}
module.exports = { isByteXorFunction };
