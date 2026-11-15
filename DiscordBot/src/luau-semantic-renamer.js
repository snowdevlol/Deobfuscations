'use strict';

const Parser = require('tree-sitter');
const Luau = require('tree-sitter-luau');

// LuaObfuscator commonly emits plain v1/v2/... locals in Luau output.
const TEMP_NAME = /^(?:L\d+_\d+|v\d+|_[pvkti]\d+(?:_\d+)?)$/;
const PARAMETER_TEMP_NAME = /^(?:v\d+|_p\d+(?:_\d+)?)$/;
const DECOMPILER_LOCAL_NAME = /^(?:callback\d*|variable\d*|tbl\d*)$/;
const DECOMPILER_PARAMETER_NAME = /^argument\d*$/;
const RESERVED = new Set([
  'and', 'break', 'continue', 'do', 'else', 'elseif', 'end', 'export', 'false', 'for', 'function',
  'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'type', 'until',
  'while',
]);
const TYPE_NODES = new Set([
  'type_definition', 'type_alias', 'type_annotation', 'type_parameter', 'type_parameters', 'type_pack',
  'type_pack_expansion', 'type_arguments', 'type_assertion', 'type_cast', 'generic_type', 'union_type',
  'intersection_type', 'optional_type', 'object_type', 'array_type', 'function_type', 'tuple_type',
  'singleton_type', 'builtin_type', 'type_reference', 'typeof_type',
]);

const parser = new Parser();
parser.setLanguage(Luau);

function makeScope(parent = null) {
  return { parent, bindings: new Map() };
}

function resolve(scope, name) {
  for (let current = scope; current; current = current.parent) {
    if (current.bindings.has(name)) return current.bindings.get(name);
  }
  return null;
}

function namedChildren(node) {
  const result = [];
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    if (child.isNamed) result.push({ node: child, field: node.fieldNameForChild(i) });
  }
  return result;
}

function isTypeNode(node) {
  return TYPE_NODES.has(node.type) || node.type.endsWith('_type') || node.type.startsWith('type_');
}

function fieldChildren(node, name) {
  return namedChildren(node).filter((child) => child.field === name).map((child) => child.node);
}

function inferName(initializer, includeDecompilerNames = false) {
  if (!initializer) return null;
  const text = initializer.text;
  if (includeDecompilerNames && (/\bmath\s*\.\s*clamp\s*\(/.test(text)
    || (/\bmath\s*\.\s*max\s*\(/.test(text) && /\bmath\s*\.\s*min\s*\(/.test(text)))) return 'Clamp';
  if (includeDecompilerNames && /\bGenerateGUID\s*\(/.test(text)) return 'GenerateId';
  const service = text.match(/\bGetService\s*\(\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\1\s*\)/);
  if (service) return service[2];
  const instance = text.match(/\bInstance\s*\.\s*new\s*\(\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\1\s*\)/);
  if (instance) return instance[2];
  const child = text.match(/\b(?:WaitForChild|FindFirstChild)\s*\(\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\1\s*\)/);
  if (child) return child[2];
  const semantic = text.match(/\.(LocalPlayer|PlayerGui|Backpack|Character|HumanoidRootPart|Humanoid|CurrentCamera|UserId|Name|Position|CFrame)\b/);
  if (semantic) return semantic[1];
  return null;
}

function renameLuauRegisters(source, options = {}) {
  if (typeof source !== 'string' || !source.trim()) return source;
  const includeDecompilerNames = options.includeDecompilerNames === true;
  let tree;
  try { tree = parser.parse(source); } catch { return source; }
  const root = tree.rootNode;
  if (!root || root.hasError) return source;

  const ordered = [];
  const allNames = new Set();
  function collectNames(startNode) {
    const stack = [startNode];
    while (stack.length) {
      const node = stack.pop();
      if (node.type === 'identifier') allNames.add(node.text);
      for (const child of namedChildren(node)) stack.push(child.node);
    }
  }
  collectNames(root);

  function declare(scope, identifier, initializer = null, kind = 'local') {
    if (!identifier || identifier.type !== 'identifier') return null;
    const binding = {
      name: identifier.text,
      declaration: identifier,
      renameable: TEMP_NAME.test(identifier.text)
        || (includeDecompilerNames && DECOMPILER_LOCAL_NAME.test(identifier.text)),
      kind,
      references: [identifier],
      suggestion: kind === 'parameter' ? 'Argument' : inferName(initializer, includeDecompilerNames),
    };
    scope.bindings.set(binding.name, binding);
    ordered.push(binding);
    return binding;
  }

  function addReference(identifier, scope) {
    if (!identifier || identifier.type !== 'identifier') return;
    const binding = resolve(scope, identifier.text);
    if (binding) binding.references.push(identifier);
  }

  function visitTarget(node, scope) {
    if (!node || isTypeNode(node)) return;
    if (node.type === 'identifier') { addReference(node, scope); return; }
    if (node.type === 'dot_index_expression') {
      const table = fieldChildren(node, 'table')[0];
      if (table) visitExpression(table, scope);
      return;
    }
    if (node.type === 'method_index_expression') {
      const table = fieldChildren(node, 'table')[0];
      if (table) visitExpression(table, scope);
      return;
    }
    for (const child of namedChildren(node)) visitExpression(child.node, scope);
  }

  function visitExpression(node, scope) {
    if (!node || isTypeNode(node) || node.type === 'comment') return;
    if (node.type === 'identifier') { addReference(node, scope); return; }
    if (node.type === 'dot_index_expression') {
      const table = fieldChildren(node, 'table')[0];
      if (table) visitExpression(table, scope);
      return;
    }
    if (node.type === 'method_index_expression') {
      const table = fieldChildren(node, 'table')[0];
      if (table) visitExpression(table, scope);
      return;
    }
    if (node.type === 'field') {
      for (const value of fieldChildren(node, 'value')) visitExpression(value, scope);
      return;
    }
    if (node.type === 'function_definition' || node.type === 'function_expression' || node.type === 'anonymous_function') {
      analyzeFunction(node, scope);
      return;
    }
    if (node.type === 'block') { analyzeBlock(node, makeScope(scope)); return; }
    for (const child of namedChildren(node)) visitExpression(child.node, scope);
  }

  function visitConditionParts(node, scope) {
    for (const child of namedChildren(node)) {
      if (child.node.type === 'block') analyzeBlock(child.node, makeScope(scope));
      else if (!isTypeNode(child.node)) visitConditionPartsOrExpression(child.node, scope);
    }
  }

  function visitConditionPartsOrExpression(node, scope) {
    if (node.type === 'block') { analyzeBlock(node, makeScope(scope)); return; }
    if (['if_statement', 'elseif_clause', 'else_clause'].includes(node.type)) { visitConditionParts(node, scope); return; }
    visitExpression(node, scope);
  }

  function variableNames(variableList) {
    return namedChildren(variableList)
      .filter((child) => child.field === 'name' && child.node.type === 'identifier')
      .map((child) => child.node);
  }

  function analyzeVariableDeclaration(node, scope) {
    const assignment = namedChildren(node).map((child) => child.node).find((child) => child.type === 'assignment_statement');
    if (!assignment) {
      const variableList = namedChildren(node).map((child) => child.node).find((child) => child.type === 'variable_list');
      for (const identifier of variableList ? variableNames(variableList) : []) declare(scope, identifier);
      return;
    }
    const parts = namedChildren(assignment).map((child) => child.node);
    const variableList = parts.find((child) => child.type === 'variable_list');
    const expressionList = parts.find((child) => child.type === 'expression_list');
    const initializers = expressionList ? namedChildren(expressionList).map((child) => child.node).filter((child) => child.type !== 'comment') : [];
    for (const initializer of initializers) visitExpression(initializer, scope);
    const identifiers = variableList ? variableNames(variableList) : [];
    for (let i = 0; i < identifiers.length; i++) declare(scope, identifiers[i], initializers[i] || initializers[0] || null);
  }

  function analyzeFunction(node, parentScope) {
    const scope = makeScope(parentScope);
    const parameters = fieldChildren(node, 'parameters')[0];
    if (parameters) {
      for (const parameter of namedChildren(parameters).map((child) => child.node)) {
        if (parameter.type !== 'parameter') continue;
        const identifier = namedChildren(parameter).map((child) => child.node).find((child) => child.type === 'identifier');
        if (identifier) declare(scope, identifier, null, 'parameter').renameable = PARAMETER_TEMP_NAME.test(identifier.text)
          || (includeDecompilerNames && DECOMPILER_PARAMETER_NAME.test(identifier.text));
      }
    }
    const body = fieldChildren(node, 'body')[0] || namedChildren(node).map((child) => child.node).find((child) => child.type === 'block');
    if (body) analyzeBlock(body, scope);
  }

  function analyzeLocalFunction(node, scope) {
    const identifier = fieldChildren(node, 'name')[0];
    if (identifier?.type === 'identifier') declare(scope, identifier, null, 'local-function');
    analyzeFunction(node, scope);
  }

  function analyzeLoop(node, scope) {
    const loopScope = makeScope(scope);
    const body = fieldChildren(node, 'body')[0] || namedChildren(node).map((child) => child.node).find((child) => child.type === 'block');
    for (const child of namedChildren(node)) {
      if (child.node === body || isTypeNode(child.node)) continue;
      if (child.node.type === 'for_numeric_clause') {
        const identifier = fieldChildren(child.node, 'name')[0];
        if (identifier) declare(loopScope, identifier, null, 'loop');
        for (const part of namedChildren(child.node)) {
          if (part.node !== identifier) visitExpression(part.node, scope);
        }
        continue;
      }
      if (child.node.type === 'for_generic_clause') {
        for (const part of namedChildren(child.node)) {
          if (part.node.type === 'variable_list') {
            for (const identifier of variableNames(part.node)) declare(loopScope, identifier, null, 'loop');
          } else visitExpression(part.node, scope);
        }
        continue;
      }
      if (child.node.type === 'variable_list') {
        for (const identifier of variableNames(child.node)) declare(loopScope, identifier, null, 'loop');
      } else visitExpression(child.node, scope);
    }
    if (body) analyzeBlock(body, loopScope);
  }

  function analyzeBlock(block, scope) {
    for (const { node } of namedChildren(block)) {
      switch (node.type) {
        case 'comment':
        case 'type_definition':
          break;
        case 'variable_declaration':
          analyzeVariableDeclaration(node, scope);
          break;
        case 'assignment_statement':
        case 'update_statement': {
          const parts = namedChildren(node).map((child) => child.node);
          const targets = parts.find((child) => child.type === 'variable_list');
          const values = parts.find((child) => child.type === 'expression_list');
          if (targets) for (const target of namedChildren(targets)) visitTarget(target.node, scope);
          if (values) for (const value of namedChildren(values)) visitExpression(value.node, scope);
          break;
        }
        case 'function_declaration': {
          const isLocal = Array.from({ length: node.childCount }, (_, index) => node.child(index))
            .some((child) => !child.isNamed && child.text === 'local');
          if (isLocal) {
            analyzeLocalFunction(node, scope);
            break;
          }
          const name = fieldChildren(node, 'name')[0];
          if (name) visitTarget(name, scope);
          analyzeFunction(node, scope);
          break;
        }
        case 'if_statement':
        case 'while_statement':
          visitConditionParts(node, scope);
          break;
        case 'repeat_statement': {
          const loopScope = makeScope(scope);
          const children = namedChildren(node).map((child) => child.node);
          const body = children.find((child) => child.type === 'block');
          if (body) analyzeBlock(body, loopScope);
          for (const child of children) if (child !== body) visitExpression(child, loopScope);
          break;
        }
        case 'numeric_for_statement':
        case 'generic_for_statement':
        case 'for_statement':
          analyzeLoop(node, scope);
          break;
        case 'do_statement': {
          const body = namedChildren(node).map((child) => child.node).find((child) => child.type === 'block');
          if (body) analyzeBlock(body, makeScope(scope));
          break;
        }
        default:
          visitExpression(node, scope);
      }
    }
  }

  try { analyzeBlock(root, makeScope()); }
  catch { return source; }

  let index = 1;
  const edits = [];
  function uniqueName(proposed) {
    let base = proposed && /^[A-Za-z_][A-Za-z0-9_]*$/.test(proposed) && !RESERVED.has(proposed)
      ? proposed : `Variable${index++}`;
    let candidate = base;
    let suffix = 2;
    while (allNames.has(candidate) || RESERVED.has(candidate)) candidate = `${base}${suffix++}`;
    allNames.add(candidate);
    return candidate;
  }

  for (const binding of ordered) {
    if (!binding.renameable) continue;
    const replacement = uniqueName(binding.suggestion || `Variable${index++}`);
    for (const reference of binding.references) {
      edits.push({ start: reference.startIndex, end: reference.endIndex, replacement });
    }
  }
  if (!edits.length) return source;

  const input = Buffer.from(source, 'utf8');
  const pieces = [];
  let cursor = 0;
  for (const edit of edits.sort((a, b) => a.start - b.start)) {
    if (edit.start < cursor || edit.end < edit.start) return source;
    pieces.push(input.subarray(cursor, edit.start), Buffer.from(edit.replacement, 'utf8'));
    cursor = edit.end;
  }
  pieces.push(input.subarray(cursor));
  const candidate = Buffer.concat(pieces).toString('utf8');
  try {
    const checked = parser.parse(candidate);
    if (checked.rootNode.hasError) return source;
    return candidate;
  } catch {
    return source;
  }
}

module.exports = { renameLuauRegisters };
