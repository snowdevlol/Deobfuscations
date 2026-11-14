'use strict';

const luaparse = require('luaparse');
const TEMP_NAME = /^L\d+_\d+$/;
const LITERAL_TYPES = new Set(['NumericLiteral', 'StringLiteral', 'BooleanLiteral', 'NilLiteral']);

function isLiteral(node) {
  return Boolean(node && LITERAL_TYPES.has(node.type));
}

function pureExpression(node) {
  if (!node) return false;
  if (['Identifier', 'StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral'].includes(node.type)) return true;
  if (node.type === 'MemberExpression') return pureExpression(node.base) && (node.indexer !== '[' || pureExpression(node.identifier));
  if (node.type === 'UnaryExpression') return pureExpression(node.argument);
  if (node.type === 'BinaryExpression') return pureExpression(node.left) && pureExpression(node.right);
  return false;
}

function inlineableExpression(node) {
  return pureExpression(node);
}

function sourceOf(source, node) {
  return source.slice(node.range[0], node.range[1]);
}

function visitReads(node, name, found) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) visitReads(item, name, found);
    return;
  }
  if (node.type === 'Identifier') {
    if (node.name === name) found.push(node);
    return;
  }
  if (node.type === 'AssignmentStatement') {
    for (const target of node.variables) {
      if (target.type === 'MemberExpression') {
        visitReads(target.base, name, found);
        if (target.indexer === '[') visitReads(target.identifier, name, found);
      }
    }
    visitReads(node.init, name, found);
    return;
  }
  if (node.type === 'LocalStatement') {
    visitReads(node.init, name, found);
    return;
  }
  if (node.type === 'MemberExpression' && node.indexer !== '[') {
    visitReads(node.base, name, found);
    return;
  }
  if (node.type === 'FunctionDeclaration' || node.type === 'LocalFunctionStatement') {
    visitReads(node.body, name, found);
    return;
  }
  for (const [key, value] of Object.entries(node)) {
    if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
    visitReads(value, name, found);
  }
}

function referenceInsideNestedFunction(node, reference) {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some((item) => referenceInsideNestedFunction(item, reference));
  if (['FunctionDeclaration', 'LocalFunctionStatement'].includes(node.type)
    && reference.range[0] >= node.range[0] && reference.range[1] <= node.range[1]) return true;
  for (const [key, value] of Object.entries(node)) {
    if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
    if (referenceInsideNestedFunction(value, reference)) return true;
  }
  return false;
}

function writesName(statement, name) {
  if (statement.type === 'AssignmentStatement') {
    return statement.variables.some((target) => target.type === 'Identifier' && target.name === name);
  }
  if (statement.type === 'LocalStatement') {
    return statement.variables.some((target) => target.type === 'Identifier' && target.name === name);
  }
  return statement.type === 'LocalFunctionStatement' && statement.identifier.name === name;
}

function declaredNames(statement) {
  if (statement.type === 'LocalStatement') return statement.variables.filter((item) => item.type === 'Identifier').map((item) => item.name);
  if (statement.type === 'LocalFunctionStatement') return [statement.identifier.name];
  return [];
}

function collectAccesses(node, reads = new Set(), writes = new Set()) {
  if (!node || typeof node !== 'object') return { reads, writes };
  if (Array.isArray(node)) {
    for (const item of node) collectAccesses(item, reads, writes);
    return { reads, writes };
  }
  switch (node.type) {
    case 'Identifier': reads.add(node.name); return { reads, writes };
    case 'MemberExpression':
      collectAccesses(node.base, reads, writes);
      if (node.indexer === '[') collectAccesses(node.identifier, reads, writes);
      return { reads, writes };
    case 'AssignmentStatement':
      for (const target of node.variables) {
        if (target.type === 'Identifier') writes.add(target.name);
        else collectAccesses(target, reads, writes);
      }
      collectAccesses(node.init, reads, writes);
      return { reads, writes };
    case 'LocalStatement': collectAccesses(node.init, reads, writes); return { reads, writes };
    case 'LocalFunctionStatement': collectAccesses(node.body, reads, writes); return { reads, writes };
    case 'FunctionDeclaration':
      if (node.identifier?.type === 'Identifier') writes.add(node.identifier.name);
      else if (node.identifier?.type === 'MemberExpression') collectAccesses(node.identifier, reads, writes);
      collectAccesses(node.body, reads, writes);
      return { reads, writes };
    case 'TableKeyString': collectAccesses(node.value, reads, writes); return { reads, writes };
    case 'ForNumericStatement':
      collectAccesses([node.start, node.end, node.step, node.body], reads, writes); return { reads, writes };
    case 'ForGenericStatement':
      collectAccesses([node.iterators, node.body], reads, writes); return { reads, writes };
    default:
      for (const [key, value] of Object.entries(node)) {
        if (['range', 'loc', 'comments', 'tokens', 'identifier', 'parameters', 'variables'].includes(key)) continue;
        collectAccesses(value, reads, writes);
      }
      return { reads, writes };
  }
}

function removeDeadRegisterAssignmentPass(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return { source, changed: false }; }
  let edit = null;
  function walkBlock(statements) {
    if (!Array.isArray(statements) || edit) return;
    const visibleLocals = new Set();
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (statement.type === 'AssignmentStatement' && statement.variables.length === 1 && statement.init.length === 1
        && statement.variables[0].type === 'Identifier' && TEMP_NAME.test(statement.variables[0].name)
        && visibleLocals.has(statement.variables[0].name) && isLiteral(statement.init[0])) {
        const name = statement.variables[0].name;
        let used = false;
        for (let j = i + 1; j < statements.length; j++) {
          const refs = [];
          visitReads(statements[j], name, refs);
          if (refs.length) { used = true; break; }
          if (writesName(statements[j], name)) break;
        }
        if (!used) { edit = removableLineRange(source, statement); return; }
      }
      if (statement.type === 'FunctionDeclaration' || statement.type === 'LocalFunctionStatement') walkBlock(statement.body);
      else if (statement.type === 'IfStatement') {
        for (const clause of statement.clauses) walkBlock(clause.body);
        if (statement.elseBody) walkBlock(statement.elseBody);
      } else if (['WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement', 'DoStatement'].includes(statement.type)) walkBlock(statement.body);
      for (const name of declaredNames(statement)) visibleLocals.add(name);
      if (edit) return;
    }
  }
  walkBlock(ast.body);
  if (!edit) return { source, changed: false };
  const result = `${source.slice(0, edit.start)}${edit.replacement}${source.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return { source: result, changed: true }; }
  catch { return { source, changed: false }; }
}

function removeUnusedRegisterDeclarationPass(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return { source, changed: false }; }
  const { reads, writes } = collectAccesses(ast);
  let edit = null;
  function walk(node) {
    if (!node || typeof node !== 'object' || edit) return;
    if (Array.isArray(node)) { for (const item of node) walk(item); return; }
    if (node.type === 'LocalStatement' && node.init.length === 0 && !source.slice(node.range[0], node.range[1]).includes('--')) {
      const kept = node.variables.filter((variable) => variable.type !== 'Identifier' || !TEMP_NAME.test(variable.name)
        || reads.has(variable.name) || writes.has(variable.name));
      if (kept.length !== node.variables.length) {
        const lineStart = source.lastIndexOf('\n', node.range[0] - 1) + 1;
        const indent = source.slice(lineStart, node.range[0]).match(/^[\t ]*/)?.[0] || '';
        if (!kept.length) edit = removableLineRange(source, node);
        else edit = { ...removableLineRange(source, node), replacement: `${indent}local ${kept.map((item) => sourceOf(source, item)).join(', ')}\n` };
        return;
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
      walk(value);
    }
  }
  walk(ast);
  if (!edit) return { source, changed: false };
  const result = `${source.slice(0, edit.start)}${edit.replacement}${source.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return { source: result, changed: true }; }
  catch { return { source, changed: false }; }
}

function identifierDependencies(node, names = new Set()) {
  if (!node || typeof node !== 'object') return names;
  if (Array.isArray(node)) {
    for (const item of node) identifierDependencies(item, names);
    return names;
  }
  if (node.type === 'Identifier') {
    names.add(node.name);
    return names;
  }
  if (node.type === 'MemberExpression' && node.indexer !== '[') {
    identifierDependencies(node.base, names);
    return names;
  }
  for (const [key, value] of Object.entries(node)) {
    if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
    identifierDependencies(value, names);
  }
  return names;
}

function pureTempAssignment(statement) {
  return statement.type === 'AssignmentStatement'
    && statement.variables.length === 1
    && statement.variables[0].type === 'Identifier'
    && TEMP_NAME.test(statement.variables[0].name)
    && statement.init.length === 1
    && ['Identifier', 'StringLiteral', 'NumericLiteral', 'BooleanLiteral', 'NilLiteral'].includes(statement.init[0].type);
}

function literalTempAssignment(statement) {
  return pureTempAssignment(statement) && isLiteral(statement.init[0]);
}

function removableLineRange(source, node) {
  let start = node.range[0];
  let end = node.range[1];
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  if (/^[\t ]*$/.test(source.slice(lineStart, start))) start = lineStart;
  const lineEnd = source.indexOf('\n', end);
  if (lineEnd >= 0 && /^[\t ]*(?:\r?\n)?/.test(source.slice(end, lineEnd + 1))) end = lineEnd + 1;
  return { start, end, replacement: '' };
}

function constantBranchPass(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return { source, changed: false }; }
  const edits = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'IfStatement' && node.clauses.length <= 2 && node.clauses[0]?.condition?.type === 'BooleanLiteral'
      && (node.clauses.length === 1 || node.clauses[1].type === 'ElseClause')) {
      const lineStart = source.lastIndexOf('\n', node.range[0] - 1) + 1;
      if (source.slice(lineStart, node.range[1]).includes('--')) {
        for (const clause of node.clauses) visit(clause.body);
        return;
      }
      const takeThen = node.clauses[0].condition.value;
      const elseBody = node.clauses[1]?.type === 'ElseClause' ? node.clauses[1].body : null;
      const body = takeThen ? node.clauses[0].body : (elseBody || []);
      if (!takeThen && !elseBody) {
        edits.push(removableLineRange(source, node));
      } else {
        const indent = source.slice(lineStart, node.range[0]).match(/^[\t ]*/)?.[0] || '';
        const bodyStart = body.length ? source.lastIndexOf('\n', body[0].range[0] - 1) + 1 : node.range[1];
        const bodyEnd = body.length ? body.at(-1).range[1] : bodyStart;
        const content = body.length ? source.slice(bodyStart, bodyEnd).replace(/\s+$/, '') : '';
        const replacement = `${indent}do\n${content}${content ? '\n' : ''}${indent}end`;
        edits.push({ start: lineStart, end: node.range[1], replacement });
      }
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
      visit(value);
    }
  }
  visit(ast);
  if (!edits.length) return { source, changed: false };
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return { source: result, changed: true }; }
  catch { return { source, changed: false }; }
}

function methodCallPass(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return { source, changed: false }; }
  const edits = [];
  function callsWithBase(node, name, result = []) {
    if (!node || typeof node !== 'object') return result;
    if (Array.isArray(node)) { node.forEach((item) => callsWithBase(item, name, result)); return result; }
    if (node.type === 'CallExpression' && node.base.type === 'Identifier' && node.base.name === name) result.push(node);
    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
      callsWithBase(value, name, result);
    }
    return result;
  }
  function walkBlock(statements) {
    if (!Array.isArray(statements)) return;
    const visible = new Set();
    const localsBefore = statements.map((statement) => {
      const prior = new Set(visible);
      for (const name of declaredNames(statement)) visible.add(name);
      return prior;
    });
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (statement.type !== 'AssignmentStatement' || statement.variables.length !== 1 || statement.init.length !== 1) continue;
      const target = statement.variables[0];
      const value = statement.init[0];
      if (target.type !== 'Identifier' || !TEMP_NAME.test(target.name) || !localsBefore[i].has(target.name)
        || value.type !== 'MemberExpression' || value.indexer !== '.' || value.base.type !== 'Identifier'
        || !localsBefore[i].has(value.base.name)) continue;
      for (let j = i + 1; j < statements.length; j++) {
        const later = statements[j];
        const calls = callsWithBase(later, target.name);
        if (calls.length === 1) {
          const call = calls[0];
          const reads = [];
          visitReads(later, target.name, reads);
          if (reads.length !== 1 || reads[0] !== call.base || referenceInsideNestedFunction(later, call.base)) break;
          const receiver = call.arguments[0];
          if (receiver?.type === 'Identifier' && !localsBefore[i].has(receiver.name)) break;
          const receiverIsBase = receiver?.type === 'Identifier' && receiver.name === value.base.name && target.name !== receiver.name;
          const receiverCopy = receiver?.type === 'Identifier'
            ? statements.slice(0, i).findLastIndex((prior) => prior.type === 'AssignmentStatement'
              && prior.variables.length === 1 && prior.variables[0].type === 'Identifier'
              && prior.variables[0].name === receiver.name && prior.init.length === 1
              && prior.init[0].type === 'Identifier' && prior.init[0].name === value.base.name)
            : -1;
          const receiverStable = receiverIsBase
            ? statements.slice(i + 1, j).every((prior) => !writesName(prior, receiver.name))
            : receiverCopy >= 0
            && statements.slice(receiverCopy + 1, i).every((prior) => !writesName(prior, receiver.name))
            && statements.slice(i + 1, j).every((prior) => !writesName(prior, receiver.name));
          const baseStableBeforeRead = receiverIsBase || (receiverCopy >= 0
            && statements.slice(receiverCopy + 1, i).every((prior) => !writesName(prior, value.base.name)));
          if (receiver?.type === 'Identifier' && call.arguments.length >= 1 && receiverStable && baseStableBeforeRead) {
            const args = call.arguments.slice(1).map((argument) => sourceOf(source, argument)).join(', ');
            edits.push({ start: call.range[0], end: call.range[1], replacement: `${sourceOf(source, receiver)}:${value.identifier.name}(${args})` });
            edits.push(removableLineRange(source, statement));
          }
          break;
        }
        if (calls.length > 1 || writesName(later, target.name)) break;
        const reads = [];
        visitReads(later, target.name, reads);
        if (reads.length || !literalTempAssignment(later)) break;
      }
      if (edits.length) return;
    }
    for (const node of statements) walkNested(node);
  }
  function walkNested(node) {
    if (!node || typeof node !== 'object' || edits.length) return;
    if (node.type === 'FunctionDeclaration' || node.type === 'LocalFunctionStatement') walkBlock(node.body);
    else if (node.type === 'IfStatement') {
      for (const clause of node.clauses) walkBlock(clause.body);
      if (node.elseBody) walkBlock(node.elseBody);
    } else if (['WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement', 'DoStatement'].includes(node.type)) walkBlock(node.body);
  }
  walkBlock(ast.body);
  if (!edits.length) return { source, changed: false };
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return { source: result, changed: true }; }
  catch { return { source, changed: false }; }
}

function collapseCallsPass(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return { source, changed: false }; }
  const edits = [];

  function visitBlock(statements) {
    if (!Array.isArray(statements)) return;
    const visible = new Set();
    const localsBefore = statements.map((statement) => {
      const prior = new Set(visible);
      for (const name of declaredNames(statement)) visible.add(name);
      return prior;
    });
    for (let i = 0; i + 1 < statements.length; i++) {
      const first = statements[i];
      const second = statements[i + 1];
      if (first.type === 'AssignmentStatement' && first.variables.length === 1 && first.init.length === 1
        && first.variables[0].type === 'Identifier' && localsBefore[i].has(first.variables[0].name)
        && first.init[0].type === 'CallExpression'
        && second.type === 'CallStatement' && second.expression.type === 'CallExpression'
        && second.expression.base.type === 'Identifier' && second.expression.base.name === first.variables[0].name) {
        const inner = sourceOf(source, first.init[0]);
        const targetReads = [];
        visitReads(second.expression.arguments, first.variables[0].name, targetReads);
        if (targetReads.length) continue;
        const args = second.expression.arguments.map((argument) => sourceOf(source, argument)).join(', ');
        const replacement = `(${inner})(${args})\n`;
        edits.push({ ...removableLineRange(source, first), replacement });
        edits.push(removableLineRange(source, second));
        i++;
        continue;
      }
      if (first.type === 'AssignmentStatement' && first.variables.length === 1 && first.init.length === 1
        && second.type === 'AssignmentStatement' && second.variables.length === 1 && second.init.length === 1
        && first.variables[0].type === 'Identifier' && second.variables[0].type === 'Identifier'
        && localsBefore[i].has(first.variables[0].name)
        && first.variables[0].name === second.variables[0].name
        && second.init[0].type === 'CallExpression' && second.init[0].base.type === 'Identifier'
        && second.init[0].base.name === first.variables[0].name && second.init[0].arguments.length === 0
        && first.init[0].type === 'CallExpression') {
        const replacement = `${sourceOf(source, first.variables[0])} = (${sourceOf(source, first.init[0])})()\n`;
        edits.push({ ...removableLineRange(source, first), replacement });
        edits.push(removableLineRange(source, second));
        i++;
        continue;
      }
      if (first.type !== 'AssignmentStatement' || first.variables.length < 2 || first.init.length !== 1) continue;
      if (first.variables.some((variable) => variable.type !== 'Identifier' || !TEMP_NAME.test(variable.name) || !localsBefore[i].has(variable.name))) continue;
      const produced = first.variables.map((variable) => variable.name);
      const innerCall = first.init[0];
      if (innerCall.type !== 'CallExpression') continue;
      if (second.type !== 'AssignmentStatement' || second.variables.length !== 1 || second.init.length !== 1) continue;
      const outerCall = second.init[0];
      if (outerCall.type !== 'CallExpression' || outerCall.arguments.length !== produced.length) continue;
      if (outerCall.base.type !== 'Identifier' || !localsBefore[i].has(outerCall.base.name) || produced.includes(outerCall.base.name)) continue;
      if (!outerCall.arguments.every((argument, index) => argument.type === 'Identifier' && argument.name === produced[index])) continue;
      let producedValuesUsedLater = false;
      for (const name of produced) {
        for (const later of statements.slice(i + 2)) {
          const reads = [];
          visitReads(later, name, reads);
          if (reads.length) { producedValuesUsedLater = true; break; }
          if (writesName(later, name)) break;
        }
        if (producedValuesUsedLater) break;
      }
      if (producedValuesUsedLater) continue;
      const replacement = `${sourceOf(source, second.variables[0])} = ${sourceOf(source, outerCall.base)}(${sourceOf(source, innerCall)})\n`;
      edits.push({ ...removableLineRange(source, first), replacement });
      edits.push(removableLineRange(source, second));
      i++;
    }
    for (const node of statements) visitNested(node);
  }

  function visitNested(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' || node.type === 'LocalFunctionStatement') visitBlock(node.body);
    else if (node.type === 'IfStatement') {
      for (const clause of node.clauses) visitBlock(clause.body);
      if (node.elseBody) visitBlock(node.elseBody);
    } else if (['WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement', 'DoStatement'].includes(node.type)) visitBlock(node.body);
  }

  visitBlock(ast.body);
  if (!edits.length) return { source, changed: false };
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return { source: result, changed: true }; }
  catch { return { source, changed: false }; }
}

function inlineOnePass(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return { source, changed: false }; }
  const edits = [];

  function processBlock(statements) {
    if (!Array.isArray(statements)) return;
    const visible = new Set();
    const localsBefore = statements.map((statement) => {
      const prior = new Set(visible);
      for (const name of declaredNames(statement)) visible.add(name);
      return prior;
    });
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (!pureTempAssignment(statement) || !localsBefore[i].has(statement.variables[0].name)) continue;
      const name = statement.variables[0].name;
      const rhs = statement.init[0];
      let uses = [];
      let safe = true;

      for (let j = i + 1; j < statements.length; j++) {
        const later = statements[j];
        const reads = [];
        visitReads(later, name, reads);
        uses.push(...reads);
        if (uses.length > 1) break;
        if (reads.some((reference) => referenceInsideNestedFunction(later, reference))) {
          safe = false;
          break;
        }
        const overwrites = writesName(later, name);
        if (!uses.length && !overwrites && !literalTempAssignment(later)) {
          safe = false;
          break;
        }
        if (overwrites) break;
      }

      if (safe && uses.length === 1 && inlineableExpression(rhs)) {
        const dependencies = identifierDependencies(rhs);
        for (let j = i + 1; j < statements.length; j++) {
          const later = statements[j];
          if (uses[0].range[0] >= later.range[0] && uses[0].range[0] <= later.range[1]) break;
          if ([...dependencies].some((dependency) => writesName(later, dependency))) {
            safe = false;
            break;
          }
        }
      }

      if (safe && uses.length === 1 && inlineableExpression(rhs)) {
        const replacement = sourceOf(source, rhs);
        edits.push({ start: uses[0].range[0], end: uses[0].range[1], replacement });
        edits.push(removableLineRange(source, statement));
        return;
      }
    }

    for (const statement of statements) {
      if (edits.length) return;
      processNested(statement);
    }
  }

  function processNested(node) {
    if (!node || typeof node !== 'object' || edits.length) return;
    if (node.type === 'FunctionDeclaration' || node.type === 'LocalFunctionStatement') {
      processBlock(node.body);
      return;
    }
    if (node.type === 'IfStatement') {
      for (const clause of node.clauses) processBlock(clause.body);
      if (node.elseBody) processBlock(node.elseBody);
      return;
    }
    if (['WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement', 'DoStatement'].includes(node.type)) {
      processBlock(node.body);
    }
  }

  processBlock(ast.body);
  if (!edits.length) return { source, changed: false };
  const ordered = edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let result = source;
  let lastStart = Infinity;
  for (const edit of ordered) {
    if (edit.end > lastStart) continue;
    result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
    lastStart = edit.start;
  }
  try { luaparse.parse(result, { luaVersion: '5.1' }); }
  catch { return { source, changed: false }; }
  return { source: result, changed: result !== source };
}

function renameInferredLocals(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return source; }
  const evidence = new Map();
  const declarations = new Map();
  const parameterNames = new Set();
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'FunctionDeclaration') {
      for (const parameter of node.parameters || []) if (parameter.type === 'Identifier') parameterNames.add(parameter.name);
    }
    if (node.type === 'MemberExpression' && node.base.type === 'Identifier' && TEMP_NAME.test(node.base.name)) {
      const prop = node.identifier.name;
      if (['New', 'Finished', 'Closed'].includes(prop)) {
        const set = evidence.get(node.base.name) || new Set();
        set.add(prop);
        evidence.set(node.base.name, set);
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
      walk(value);
    }
  }
  walk(ast);
  function walkBlock(statements, scopeRange) {
    if (!Array.isArray(statements)) return;
    for (const statement of statements) {
      if (statement.type === 'LocalStatement') {
        for (const variable of statement.variables) {
          if (variable.type !== 'Identifier' || !TEMP_NAME.test(variable.name)) continue;
          const entries = declarations.get(variable.name) || [];
          entries.push({ node: variable, scopeRange });
          declarations.set(variable.name, entries);
        }
      }
      if (statement.type === 'FunctionDeclaration' || statement.type === 'LocalFunctionStatement') {
        walkBlock(statement.body, statement.range);
      } else if (statement.type === 'IfStatement') {
        for (const clause of statement.clauses) walkBlock(clause.body, clause.range);
      } else if (['WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement', 'DoStatement'].includes(statement.type)) {
        walkBlock(statement.body, statement.range);
      }
    }
  }
  walkBlock(ast.body, ast.range);
  const renames = new Map();
  let renameNodes = [];
  const candidates = [...evidence].filter(([, props]) => props.has('Finished') && props.has('Closed'));
  if (candidates.length === 1) {
    const [name] = candidates[0];
    const binding = declarations.get(name) || [];
    if (binding.length === 1 && !parameterNames.has(name) && !declarations.has('lib') && !parameterNames.has('lib')) {
      const references = [];
      function collectVariableIdentifiers(node) {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(collectVariableIdentifiers); return; }
        if (node.type === 'Identifier') { references.push(node); return; }
        if (node.type === 'MemberExpression') {
          collectVariableIdentifiers(node.base);
          if (node.indexer === '[') collectVariableIdentifiers(node.identifier);
          return;
        }
        if (node.type === 'TableKeyString') { collectVariableIdentifiers(node.value); return; }
        if (node.type === 'AssignmentStatement') {
          for (const target of node.variables) {
            if (target.type === 'Identifier') references.push(target);
            else collectVariableIdentifiers(target);
          }
          collectVariableIdentifiers(node.init);
          return;
        }
        if (node.type === 'LocalStatement') {
          references.push(...node.variables.filter((item) => item.type === 'Identifier'));
          collectVariableIdentifiers(node.init);
          return;
        }
        if (node.type === 'FunctionDeclaration') {
          if (node.identifier) collectVariableIdentifiers(node.identifier);
          for (const parameter of node.parameters || []) if (parameter.type === 'Identifier') references.push(parameter);
          collectVariableIdentifiers(node.body);
          return;
        }
        if (node.type === 'LocalFunctionStatement') {
          references.push(node.identifier);
          collectVariableIdentifiers(node.body);
          return;
        }
        if (['ForNumericStatement', 'ForGenericStatement'].includes(node.type)) {
          for (const variable of node.variables || [node.variable].filter(Boolean)) if (variable.type === 'Identifier') references.push(variable);
          if (node.start) collectVariableIdentifiers(node.start);
          if (node.end) collectVariableIdentifiers(node.end);
          if (node.step) collectVariableIdentifiers(node.step);
          collectVariableIdentifiers(node.iterators);
          collectVariableIdentifiers(node.body);
          return;
        }
        for (const [key, value] of Object.entries(node)) {
          if (['range', 'loc', 'comments', 'tokens', 'parameters', 'variables'].includes(key)) continue;
          collectVariableIdentifiers(value);
        }
      }
      collectVariableIdentifiers(ast);
      const targetBinding = binding[0];
      const safeScope = references.filter((item) => item.name === name && item !== targetBinding.node)
        .every((item) => item.range[0] >= targetBinding.node.range[1]
          && item.range[0] >= targetBinding.scopeRange[0] && item.range[1] <= targetBinding.scopeRange[1])
        && !references.some((item) => item.name === 'lib');
      if (safeScope) {
        renames.set(name, 'lib');
        renameNodes = references.filter((item) => item.name === name);
      }
    }
  }
  if (!renames.size) return source;
  const edits = renameNodes.map((node) => ({ start: node.range[0], end: node.range[1], replacement: renames.get(node.name) }));
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return result; }
  catch { return source; }
}

function colonCallPass(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return source; }
  const edits = [];
  function walkExpression(node, locals) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item) => walkExpression(item, locals)); return; }
    if (node.type === 'CallExpression'
      && node.base.type === 'MemberExpression'
      && node.base.indexer === '.'
      && node.base.base.type === 'Identifier'
      && locals.has(node.base.base.name)
      && node.arguments[0]?.type === 'Identifier'
      && node.arguments[0].name === node.base.base.name) {
      const args = node.arguments.slice(1).map((argument) => sourceOf(source, argument)).join(', ');
      edits.push({ start: node.range[0], end: node.range[1], replacement: `${sourceOf(source, node.base.base)}:${node.base.identifier.name}(${args})` });
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens', 'body', 'clauses', 'elseBody'].includes(key)) continue;
      walkExpression(value, locals);
    }
  }
  function walkBlock(statements) {
    if (!Array.isArray(statements)) return;
    const locals = new Set();
    for (const statement of statements) {
      walkExpression(statement, locals);
      if (statement.type === 'FunctionDeclaration' || statement.type === 'LocalFunctionStatement') walkBlock(statement.body);
      else if (statement.type === 'IfStatement') {
        for (const clause of statement.clauses) {
          walkExpression(clause.condition, locals);
          walkBlock(clause.body);
        }
      } else if (['WhileStatement', 'RepeatStatement', 'ForNumericStatement', 'ForGenericStatement', 'DoStatement'].includes(statement.type)) {
        walkBlock(statement.body);
      }
      for (const name of declaredNames(statement)) locals.add(name);
    }
  }
  walkBlock(ast.body);
  if (!edits.length) return source;
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return result; }
  catch { return source; }
}

function improveLuaReadability(source) {
  let current = source;
  for (let pass = 0; pass < 24; pass++) {
    const branches = constantBranchPass(current);
    if (branches.changed) {
      current = branches.source;
      continue;
    }
    const methodCall = methodCallPass(current);
    if (methodCall.changed) {
      current = methodCall.source;
      continue;
    }
    const collapsed = collapseCallsPass(current);
    if (collapsed.changed) {
      current = collapsed.source;
      continue;
    }
    const result = inlineOnePass(current);
    if (result.changed) {
      current = result.source;
      continue;
    }
    const deadAssignment = removeDeadRegisterAssignmentPass(current);
    if (deadAssignment.changed) {
      current = deadAssignment.source;
      continue;
    }
    const unusedDeclaration = removeUnusedRegisterDeclarationPass(current);
    if (unusedDeclaration.changed) {
      current = unusedDeclaration.source;
      continue;
    }
    break;
  }
  current = renameInferredLocals(current);
  current = colonCallPass(current);
  return current;
}

function formatLua(source) {
  return `${String(source).replace(/\r\n?/g, '\n').trimEnd()}\n`;
}

module.exports = { formatLua, improveLuaReadability };
