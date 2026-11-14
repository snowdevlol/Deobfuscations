'use strict';

const luaparse = require('luaparse');
const { renameLuauRegisters } = require('./luau-semantic-renamer');
const TEMP_NAME = /^(?:L\d+_\d+|_[pvkti]\d+(?:_\d+)?)$/;
const REGISTER_TEMP_NAME = /^_[pvkti]\d+(?:_\d+)?$/;
const PARAMETER_TEMP_NAME = /^_p\d+(?:_\d+)?$/;
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
const SERVICES = new Set(['Players', 'Workspace', 'Lighting', 'ReplicatedFirst', 'ReplicatedStorage', 'ServerScriptService', 'ServerStorage', 'StarterGui', 'StarterPack', 'StarterPlayer', 'Teams', 'SoundService', 'TextService', 'TweenService', 'UserInputService', 'ContextActionService', 'RunService', 'HttpService', 'MarketplaceService', 'CollectionService', 'TeleportService', 'GuiService', 'CoreGui', 'CorePackages', 'Players', 'InsertService', 'PathfindingService', 'PhysicsService', 'PolicyService', 'ProximityPromptService', 'StarterPlayer', 'Stats', 'TestService', 'VirtualInputManager', 'VirtualUser', 'Workspace']);
const INSTANCE_CLASSES = new Set(['Folder', 'Model', 'Part', 'MeshPart', 'WedgePart', 'Attachment', 'Humanoid', 'Animator', 'ScreenGui', 'BillboardGui', 'SurfaceGui', 'Frame', 'ScrollingFrame', 'TextLabel', 'TextButton', 'TextBox', 'ImageLabel', 'ImageButton', 'LocalScript', 'Script', 'ModuleScript', 'RemoteEvent', 'RemoteFunction', 'BindableEvent', 'BindableFunction', 'UICorner', 'UIStroke', 'UIListLayout', 'UIGridLayout', 'BodyVelocity', 'BodyGyro', 'Highlight', 'Tool']);
const SEMANTIC_MEMBERS = new Set(['LocalPlayer', 'PlayerGui', 'Backpack', 'Character', 'Humanoid', 'HumanoidRootPart', 'CurrentCamera', 'UserId', 'Name', 'Parent', 'Value', 'Text', 'Enabled', 'Visible', 'Position', 'Size', 'Player', 'Team', 'TeamColor', 'Health', 'MaxHealth', 'WalkSpeed', 'JumpPower', 'CFrame', 'PrimaryPart', 'Mouse', 'CharacterAdded', 'CharacterRemoving', 'Chatted', 'OnClientEvent', 'OnServerEvent', 'GetChildren', 'GetDescendants', 'FindFirstChild', 'WaitForChild', 'GetService', 'HttpGet', 'InvokeServer', 'FireServer', 'FireClient', 'FireAllClients']);

function makeScope(parent = null) {
  return { parent, bindings: new Map() };
}

function resolve(scope, name) {
  for (let current = scope; current; current = current.parent) {
    if (current.bindings.has(name)) return current.bindings.get(name);
  }
  return null;
}

function createBinding(name, node, kind, renameable, orderedBindings) {
  const binding = { name, node, kind, renameable, references: [node], writes: [], properties: new Set(), semanticName: null };
  orderedBindings.push(binding);
  return binding;
}

function stringIdentifier(node) {
  if (!node || node.type !== 'StringLiteral' || typeof node.raw !== 'string') return null;
  const match = node.raw.match(/^['"]([A-Za-z_][A-Za-z0-9_]*)['"]$/);
  return match ? match[1] : null;
}

function memberName(node) {
  return node?.type === 'MemberExpression' && node.identifier?.type === 'Identifier' ? node.identifier.name : null;
}

function callMethod(node) {
  if (node?.type !== 'CallExpression' || node.base?.type !== 'MemberExpression') return null;
  return memberName(node.base);
}

function callArgumentString(node) {
  if (node?.type !== 'CallExpression') return null;
  for (const argument of node.arguments || []) {
    const name = stringIdentifier(argument);
    if (name) return name;
  }
  return null;
}

function rootIdentifier(node) {
  let current = node;
  while (current?.type === 'MemberExpression') current = current.base;
  return current?.type === 'Identifier' ? current : null;
}

function collectAllIdentifierNames(ast) {
  const names = new Set();
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (node.type === 'Identifier') { names.add(node.name); return; }
    if (node.type === 'MemberExpression') {
      visit(node.base);
      if (node.indexer === '[') visit(node.identifier);
      return;
    }
    if (node.type === 'TableKeyString') { visit(node.value); return; }
    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens'].includes(key)) continue;
      visit(value);
    }
  }
  visit(ast);
  return names;
}

function renameRegistersSemantically(source) {
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true }); }
  catch { return renameLuauRegisters(source); }

  const rootScope = makeScope();
  const orderedBindings = [];
  const referenceBindings = new WeakMap();

  function addLocal(scope, identifier, kind = 'local', renameable = false) {
    const binding = createBinding(identifier.name, identifier, kind, renameable, orderedBindings);
    scope.bindings.set(identifier.name, binding);
    return binding;
  }

  function bindParameter(scope, parameter) {
    if (parameter?.type === 'Identifier') addLocal(scope, parameter, 'parameter', PARAMETER_TEMP_NAME.test(parameter.name));
  }

  function analyzeFunction(node, parentScope) {
    const scope = makeScope(parentScope);
    for (const parameter of node.parameters || []) bindParameter(scope, parameter);
    analyzeBlock(node.body || [], scope);
  }

  function visitTarget(node, scope) {
    if (!node) return null;
    if (node.type === 'Identifier') {
      const binding = resolve(scope, node.name);
      if (binding) {
        binding.references.push(node);
        referenceBindings.set(node, binding);
      }
      return binding;
    }
    if (node.type === 'MemberExpression') {
      visitExpression(node.base, scope);
      if (node.indexer === '[') visitExpression(node.identifier, scope);
      return null;
    }
    visitExpression(node, scope);
    return null;
  }

  function visitExpression(node, scope) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item) => visitExpression(item, scope)); return; }
    if (node.type === 'Identifier') {
      const binding = resolve(scope, node.name);
      if (binding) {
        binding.references.push(node);
        referenceBindings.set(node, binding);
      }
      return;
    }
    if (node.type === 'MemberExpression') {
      const root = rootIdentifier(node.base);
      const binding = root ? resolve(scope, root.name) : null;
      const prop = memberName(node);
      if (binding && prop) binding.properties.add(prop);
      visitExpression(node.base, scope);
      if (node.indexer === '[') visitExpression(node.identifier, scope);
      return;
    }
    if (node.type === 'TableKeyString') {
      visitExpression(node.value, scope);
      return;
    }
    if (node.type === 'FunctionDeclaration') {
      analyzeFunction(node, scope);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (['range', 'loc', 'comments', 'tokens', 'identifier', 'parameters'].includes(key)) continue;
      visitExpression(value, scope);
    }
  }

  function addWrite(binding, expression, resultIndex = 0) {
    if (binding) binding.writes.push({ expression, resultIndex });
  }

  function visitAssignment(statement, scope) {
    const targets = statement.variables.map((target) => visitTarget(target, scope));
    visitExpression(statement.init, scope);
    const multiResult = statement.init.length === 1 && statement.init[0]?.type === 'CallExpression' && targets.length > 1;
    for (let index = 0; index < targets.length; index++) {
      const expression = multiResult ? statement.init[0] : statement.init[index] || null;
      const resultIndex = multiResult ? index : 0;
      addWrite(targets[index], expression, resultIndex);
    }
  }

  function analyzeNestedBlock(statements, parentScope) {
    analyzeBlock(statements || [], makeScope(parentScope));
  }

  function analyzeBlock(statements, scope) {
    for (const statement of statements) {
      switch (statement.type) {
        case 'LocalStatement': {
          visitExpression(statement.init, scope);
          const bindings = statement.variables.map((identifier) => identifier.type === 'Identifier'
            ? addLocal(scope, identifier, 'local', TEMP_NAME.test(identifier.name)) : null);
          const multiResult = statement.init.length === 1 && statement.init[0]?.type === 'CallExpression' && bindings.length > 1;
          if (statement.init.length) {
            for (let index = 0; index < bindings.length; index++) {
              const expression = multiResult ? statement.init[0] : statement.init[index] || null;
              addWrite(bindings[index], expression, multiResult ? index : 0);
            }
          }
          break;
        }
        case 'LocalFunctionStatement': {
          const binding = addLocal(scope, statement.identifier, 'local-function', false);
          addWrite(binding, { type: 'FunctionExpression' });
          analyzeFunction(statement, scope);
          break;
        }
        case 'AssignmentStatement': visitAssignment(statement, scope); break;
        case 'FunctionDeclaration': {
          if (statement.identifier?.type === 'Identifier') {
            const binding = visitTarget(statement.identifier, scope);
            addWrite(binding, { type: 'FunctionExpression' });
          } else if (statement.identifier) visitTarget(statement.identifier, scope);
          analyzeFunction(statement, scope);
          break;
        }
        case 'IfStatement':
          for (const clause of statement.clauses) {
            if (clause.condition) visitExpression(clause.condition, scope);
            analyzeNestedBlock(clause.body, scope);
          }
          break;
        case 'WhileStatement':
          visitExpression(statement.condition, scope);
          analyzeNestedBlock(statement.body, scope);
          break;
        case 'RepeatStatement': {
          const loopScope = makeScope(scope);
          analyzeBlock(statement.body, loopScope);
          visitExpression(statement.condition, loopScope);
          break;
        }
        case 'ForNumericStatement': {
          visitExpression([statement.start, statement.end, statement.step], scope);
          const loopScope = makeScope(scope);
          if (statement.variable?.type === 'Identifier') addLocal(loopScope, statement.variable, 'loop', REGISTER_TEMP_NAME.test(statement.variable.name));
          analyzeBlock(statement.body, loopScope);
          break;
        }
        case 'ForGenericStatement': {
          visitExpression(statement.iterators, scope);
          const loopScope = makeScope(scope);
          for (const variable of statement.variables || []) if (variable.type === 'Identifier') addLocal(loopScope, variable, 'loop', REGISTER_TEMP_NAME.test(variable.name));
          analyzeBlock(statement.body, loopScope);
          break;
        }
        case 'DoStatement': analyzeNestedBlock(statement.body, scope); break;
        case 'ReturnStatement': visitExpression(statement.arguments, scope); break;
        case 'CallStatement': visitExpression(statement.expression, scope); break;
        default: visitExpression(statement, scope); break;
      }
    }
  }

  analyzeBlock(ast.body, rootScope);

  function inferSemanticName(binding, active = new Set()) {
    if (binding.semanticName) return binding.semanticName;
    if (active.has(binding)) return null;
    active.add(binding);
    const properties = binding.properties;
    if (binding.kind === 'parameter') {
      if (properties.has('Value') || properties.has('Multi') || properties.has('Mode')) return 'Option';
      if (properties.has('AddRightGroupbox') || properties.has('AddLeftGroupbox')) return 'Groupbox';
      return 'Argument';
    }
    if (properties.has('Finished') && properties.has('Closed') && properties.has('New')) return 'lib';
    if (binding.writes.length !== 1) return null;
    const { expression, resultIndex } = binding.writes[0];
    if (!expression) return null;
    if (expression.type === 'FunctionExpression' || expression.type === 'FunctionDeclaration') return 'Callback';
    if (expression.type === 'Identifier') {
      const sourceBinding = referenceBindings.get(expression);
      if (sourceBinding && sourceBinding !== binding) {
        const inferred = inferSemanticName(sourceBinding, active);
        if (inferred) return inferred;
      }
      const globals = { game: 'Game', workspace: 'Workspace', script: 'Script', UserName: 'UserName', PlayerData: 'PlayerData', Players: 'Players', HttpService: 'HttpService' };
      return globals[expression.name] || null;
    }
    if (expression.type === 'MemberExpression') {
      const property = memberName(expression);
      if (property && SEMANTIC_MEMBERS.has(property)) {
        if (property === 'FindFirstChild' || property === 'WaitForChild') return null;
        return property;
      }
      return null;
    }
    if (expression.type === 'TableConstructorExpression') {
      const keys = new Set((expression.fields || []).map((field) => field.type === 'TableKeyString' ? field.key.name : null));
      return keys.has('UserId') && (keys.has('Character') || keys.has('Name')) ? 'PlayerData' : 'Data';
    }
    if (expression.type === 'UnaryExpression' && expression.operator === 'not') return 'Success';
    if (expression.type === 'BinaryExpression' && ['==', '~=', '<', '<=', '>', '>=', 'and', 'or'].includes(expression.operator)) return 'Success';
    if (expression.type !== 'CallExpression') return null;

    const method = callMethod(expression);
    const literal = callArgumentString(expression);
    if (method === 'GetService' && literal && SERVICES.has(literal)) return literal;
    if (method === 'new' && expression.base.base?.type === 'Identifier' && expression.base.base.name === 'Instance'
      && literal && INSTANCE_CLASSES.has(literal)) return literal;
    if (['FindFirstChild', 'WaitForChild'].includes(method) && literal && SEMANTIC_MEMBERS.has(literal)) return literal;
    if (method === 'GetChildren') return 'Children';
    if (method === 'GetDescendants') return 'Descendants';
    if (method === 'GetPlayerFromCharacter') return 'Player';
    if (method === 'HttpGet') return 'Response';
    if (method === 'GetService') return null;
    if (expression.base.type === 'Identifier' && expression.base.name === 'pcall') return resultIndex === 0 ? 'Success' : (resultIndex === 1 ? 'Result' : `Result${resultIndex}`);
    if (expression.base.type === 'Identifier' && expression.base.name === 'loadstring') return 'LoadedFunction';
    if (expression.base.type === 'Identifier' && expression.base.name === 'require') return 'Module';
    return 'Result';
  }

  const usedNames = collectAllIdentifierNames(ast);
  const edits = [];
  let variableIndex = 1;
  function uniqueName(proposed) {
    let base = IDENTIFIER.test(proposed) && !RESERVED.has(proposed) ? proposed : `Variable${variableIndex++}`;
    let candidate = base;
    let suffix = 2;
    while (usedNames.has(candidate) || RESERVED.has(candidate)) candidate = `${base}${suffix++}`;
    usedNames.add(candidate);
    return candidate;
  }

  for (const binding of orderedBindings) {
    if (!binding.renameable) continue;
    const inferred = inferSemanticName(binding);
    const chosen = uniqueName(inferred || `Variable${variableIndex++}`);
    for (const reference of binding.references) {
      edits.push({ start: reference.range[0], end: reference.range[1], replacement: chosen });
    }
  }

  if (!edits.length) return source;
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) result = `${result.slice(0, edit.start)}${edit.replacement}${result.slice(edit.end)}`;
  try { luaparse.parse(result, { luaVersion: '5.1' }); return result; }
  catch { return source; }
}

module.exports = { renameRegistersSemantically };
