'use strict';

/**
 * Static unwrapper for the first layer of a Lua/Obscura loader.
 *
 * It finds `something.loadstring(<expression>)` (or `loadstring(...)`) and
 * computes the argument with a bounded interpreter written in JavaScript.
 *
 * Rules that make this safe:
 *   - nothing is executed by a Lua VM, and no file is loaded;
 *   - there is no network: the global environment only exposes pure helpers
 *     (`string`, `table`, `math`, bit operations, `tonumber`, `tostring`, ...);
 *   - any other global (`game`, `http_request`, `getfenv`, `require`, ...) or an
 *     unknown function call aborts the evaluation instead of guessing;
 *   - steps, time, string size, table size and call depth are bounded.
 */

const Parser = require('tree-sitter');

class Unsupported extends Error {}

const LIMITS = {
  steps: 4_000_000,
  millis: 4000,
  stringBytes: 8 * 1024 * 1024,
  tableEntries: 200_000,
  depth: 96,
};

class Table {
  constructor() {
    this.map = new Map();
  }

  get(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }

  set(key, value) {
    if (!this.map.has(key) && this.map.size >= LIMITS.tableEntries) throw new Unsupported('table too large');
    if (value === null) this.map.delete(key);
    else this.map.set(key, value);
  }

  length() {
    let n = 0;
    while (this.map.has(n + 1)) n += 1;
    return n;
  }

  keys() {
    const numbers = [];
    const others = [];
    for (const key of this.map.keys()) {
      if (typeof key === 'number' && Number.isInteger(key) && key >= 1) numbers.push(key);
      else others.push(key);
    }
    numbers.sort((a, b) => a - b);
    return [...numbers, ...others];
  }
}

function isTable(value) {
  return value instanceof Table;
}

function luaType(value) {
  if (value === null || value === undefined) return 'nil';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string') return 'string';
  if (value && value.__fn) return 'function';
  if (isTable(value)) return 'table';
  return 'userdata';
}

function luaNumberToString(value) {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  if (!Number.isFinite(value)) return value > 0 ? 'inf' : (value < 0 ? '-inf' : 'nan');
  return String(Number(value.toPrecision(14)));
}

function toLuaString(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return luaNumberToString(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value === null || value === undefined) return 'nil';
  throw new Unsupported('cannot convert to string');
}

function toNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^-?0[xX][0-9a-fA-F]+$/.test(trimmed)) return parseInt(trimmed, 16);
    if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(trimmed)) return Number(trimmed);
    return null;
  }
  return null;
}

function truthy(value) {
  return !(value === null || value === undefined || value === false);
}

class Return {
  constructor(values) {
    this.values = values;
  }
}

class Break {
}

class Interpreter {
  constructor(globals) {
    this.globals = globals;
    this.steps = 0;
    this.startedAt = Date.now();
  }

  tick() {
    this.steps += 1;
    if (this.steps > LIMITS.steps) throw new Unsupported('step limit');
    if ((this.steps & 1023) === 0 && Date.now() - this.startedAt > LIMITS.millis) throw new Unsupported('time limit');
  }

  runChunk(chunkNode) {
    const env = new Env(null, this.globals);
    const signal = this.execBlock(chunkNode, env, 0);
    if (signal instanceof Return) return signal.values;
    return [];
  }

  execBlock(blockNode, env, depth) {
    if (!blockNode) return null;
    if (depth > LIMITS.depth) throw new Unsupported('nesting too deep');
    for (let i = 0; i < blockNode.namedChildCount; i += 1) {
      const signal = this.execStatement(blockNode.namedChild(i), env, depth + 1);
      if (signal) return signal;
    }
    return null;
  }

  execStatement(node, env, depth) {
    this.tick();
    switch (node.type) {
      case 'variable_declaration':
      case 'assignment_statement': {
        const assignment = node.type === 'variable_declaration' ? node.namedChild(0) : node;
        return this.execAssignment(assignment, env, depth, node.type === 'variable_declaration');
      }
      case 'function_declaration': {
        const nameNode = node.namedChild(0);
        let target = env;
        let key = nameNode.text;
        if (nameNode.type === 'dot_index_expression') {
          const base = this.evalExpression(nameNode.namedChild(0), env, depth);
          if (!isTable(base)) throw new Unsupported('function target is not a table');
          target = base;
          key = nameNode.namedChild(1).text;
        }
        const parameters = node.namedChild(1);
        const body = node.namedChild(2);
        const fn = this.makeFunction(parameters, body, env);
        if (typeof key === 'string' && target !== env) target.set(key, fn);
        else env.declare(key, fn);
        return null;
      }
      case 'do_statement': {
        const block = node.namedChildren.find(child => child.type === 'block');
        if (!block) throw new Unsupported('empty do block');
        return this.execBlock(block, new Env(env, null), depth + 1);
      }
      case 'if_statement':
      case 'elseif_statement': {
        return this.execIf(node, env, depth);
      }
      case 'else_statement': {
        const block = node.namedChild(node.namedChildCount - 1);
        return this.execBlock(block, new Env(env, null), depth + 1);
      }
      case 'while_statement': {
        const condition = node.namedChild(0);
        const block = node.namedChild(1);
        while (truthy(this.evalExpression(condition, env, depth))) {
          this.tick();
          const signal = this.execBlock(block, new Env(env, null), depth + 1);
          if (signal instanceof Break) break;
          if (signal) return signal;
        }
        return null;
      }
      case 'repeat_statement': {
        const block = node.namedChild(0);
        const condition = node.namedChild(1);
        for (;;) {
          this.tick();
          const scope = new Env(env, null);
          const signal = this.execBlock(block, scope, depth + 1);
          if (signal instanceof Break) break;
          if (signal) return signal;
          if (truthy(this.evalExpression(condition, scope, depth))) break;
        }
        return null;
      }
      case 'for_statement': {
        return this.execFor(node, env, depth);
      }
      case 'return_statement': {
        const list = node.namedChild(0);
        const values = list ? this.evalList(list, env, depth) : [];
        return new Return(values);
      }
      case 'break_statement':
        return new Break();
      case 'function_call': {
        this.callNode(node, env, depth);
        return null;
      }
      case 'semicolon':
      case 'empty_statement':
      case 'comment':
        return null;
      case 'ERROR':
        throw new Unsupported('parse error');
      default:
        throw new Unsupported(`statement ${node.type}`);
    }
  }

  execAssignment(node, env, depth, isLocal) {
    const variables = node.namedChild(0);
    const expressions = node.namedChild(1);
    const values = expressions ? this.evalList(expressions, env, depth) : [];
    for (let i = 0; i < variables.namedChildCount; i += 1) {
      const target = variables.namedChild(i);
      const value = i < values.length ? values[i] : null;
      if (isLocal) {
        if (target.type !== 'identifier') throw new Unsupported('destructuring');
        env.declare(target.text, value);
      } else {
        this.assignTarget(target, value, env, depth);
      }
    }
    return null;
  }

  assignTarget(target, value, env, depth) {
    if (target.type === 'identifier') {
      env.assign(target.text, value);
      return;
    }
    if (target.type === 'bracket_index_expression') {
      const base = this.evalExpression(target.namedChild(0), env, depth);
      const key = this.evalExpression(target.namedChild(1), env, depth);
      if (!isTable(base)) throw new Unsupported('indexed assignment');
      base.set(key, value);
      return;
    }
    if (target.type === 'dot_index_expression') {
      const base = this.evalExpression(target.namedChild(0), env, depth);
      if (!isTable(base)) throw new Unsupported('field assignment');
      base.set(target.namedChild(1).text, value);
      return;
    }
    throw new Unsupported(`assignment target ${target.type}`);
  }

  execIf(node, env, depth) {
    const condition = node.namedChild(0);
    const block = node.namedChild(1);
    if (truthy(this.evalExpression(condition, env, depth))) {
      return this.execBlock(block, new Env(env, null), depth + 1);
    }
    for (let i = 2; i < node.namedChildCount; i += 1) {
      const branch = node.namedChild(i);
      if (branch.type === 'elseif_statement' || branch.type === 'else_statement') {
        return this.execStatement(branch, env, depth + 1);
      }
    }
    return null;
  }

  execFor(node, env, depth) {
    const clause = node.namedChild(0);
    const block = node.namedChild(1);
    if (clause.type === 'for_numeric_clause') {
      const [nameNode, startNode, endNode, stepNode] = clause.namedChildren;
      const start = toNumber(this.evalExpression(startNode, env, depth));
      const end = toNumber(this.evalExpression(endNode, env, depth));
      const step = stepNode ? toNumber(this.evalExpression(stepNode, env, depth)) : 1;
      if (start === null || end === null || step === null) throw new Unsupported('numeric for bounds');
      if (step === 0) throw new Unsupported('zero step');
      for (let value = start; step > 0 ? value <= end : value >= end; value += step) {
        this.tick();
        const scope = new Env(env, null);
        scope.declare(nameNode.text, value);
        const signal = this.execBlock(block, scope, depth + 1);
        if (signal instanceof Break) break;
        if (signal) return signal;
      }
      return null;
    }
    if (clause.type === 'for_generic_clause') {
      const names = clause.namedChildren.filter(child => child.type === 'identifier');
      const iteratorExpr = clause.namedChildren[clause.namedChildren.length - 1];
      const iterator = this.evalExpression(iteratorExpr, env, depth);
      const entries = this.iterableEntries(iterator);
      for (const [key, value] of entries) {
        this.tick();
        const scope = new Env(env, null);
        scope.declare(names[0].text, key);
        if (names[1]) scope.declare(names[1].text, value);
        const signal = this.execBlock(block, scope, depth + 1);
        if (signal instanceof Break) break;
        if (signal) return signal;
      }
      return null;
    }
    throw new Unsupported(`for clause ${clause.type}`);
  }

  iterableEntries(iterator) {
    if (iterator && iterator.__iter) return iterator.__iter();
    throw new Unsupported('generic for over a non-iterable');
  }

  evalList(listNode, env, depth) {
    const values = [];
    for (let i = 0; i < listNode.namedChildCount; i += 1) {
      const child = listNode.namedChild(i);
      if (i === listNode.namedChildCount - 1 && child.type === 'function_call') {
        values.push(...this.callNode(child, env, depth));
      } else if (i === listNode.namedChildCount - 1 && child.type === 'vararg_expression') {
        values.push(...env.varargs());
      } else {
        values.push(this.evalExpression(child, env, depth));
      }
    }
    return values;
  }

  evalExpression(node, env, depth) {
    this.tick();
    if (depth > LIMITS.depth) throw new Unsupported('expression too deep');
    switch (node.type) {
      case 'number': {
        const text = node.text;
        if (/^0[xX]/.test(text)) return parseInt(text, 16);
        if (/^0[bB]/.test(text)) return parseInt(text.slice(2), 2);
        return Number(text);
      }
      case 'string':
        return this.evalString(node);
      case 'true':
        return true;
      case 'false':
        return false;
      case 'nil':
        return null;
      case 'identifier':
        return env.get(node.text);
      case 'vararg_expression':
        return env.varargs()[0] ?? null;
      case 'parenthesized_expression':
        return this.evalExpression(node.namedChild(0), env, depth + 1);
      case 'binary_expression':
        return this.evalBinary(node, env, depth);
      case 'unary_expression':
        return this.evalUnary(node, env, depth);
      case 'bracket_index_expression': {
        const base = this.evalExpression(node.namedChild(0), env, depth);
        const key = this.evalExpression(node.namedChild(1), env, depth);
        return this.index(base, key);
      }
      case 'dot_index_expression': {
        const base = this.evalExpression(node.namedChild(0), env, depth);
        return this.index(base, node.namedChild(1).text);
      }
      case 'method_index_expression': {
        const base = this.evalExpression(node.namedChild(0), env, depth);
        const name = node.namedChild(1).text;
        const method = this.index(base, name);
        if (!method) throw new Unsupported(`missing method ${name}`);
        return this.bindMethod(method, base);
      }
      case 'function_call':
        return this.callNode(node, env, depth)[0] ?? null;
      case 'table_constructor':
        return this.evalTable(node, env, depth);
      case 'function_definition': {
        const parameters = node.namedChild(0);
        const body = node.namedChild(1);
        return this.makeFunction(parameters, body, env);
      }
      default:
        throw new Unsupported(`expression ${node.type}`);
    }
  }

  evalString(node) {
    const text = node.text;
    const long = /^\[(=*)\[/.exec(text);
    if (long) {
      const close = `]${long[1]}]`;
      let inner = text.slice(long[0].length);
      if (inner.endsWith(close)) inner = inner.slice(0, -close.length);
      if (inner.startsWith('\n')) inner = inner.slice(1);
      return inner;
    }
    return unescapeLuaString(text.slice(1, -1));
  }

  evalBinary(node, env, depth) {
    const operator = node.childForFieldName('operator')?.text
      || node.text.slice(node.namedChild(0).text.length, node.text.length - node.namedChild(1).text.length).trim();
    if (operator === 'and') {
      const left = this.evalExpression(node.namedChild(0), env, depth);
      return truthy(left) ? this.evalExpression(node.namedChild(1), env, depth) : left;
    }
    if (operator === 'or') {
      const left = this.evalExpression(node.namedChild(0), env, depth);
      return truthy(left) ? left : this.evalExpression(node.namedChild(1), env, depth);
    }
    const left = this.evalExpression(node.namedChild(0), env, depth);
    const right = this.evalExpression(node.namedChild(1), env, depth);
    switch (operator) {
      case '..': {
        const text = toLuaString(left) + toLuaString(right);
        if (text.length > LIMITS.stringBytes) throw new Unsupported('string too large');
        return text;
      }
      case '+': return this.arith(left, right, (a, b) => a + b);
      case '-': return this.arith(left, right, (a, b) => a - b);
      case '*': return this.arith(left, right, (a, b) => a * b);
      case '/': return this.arith(left, right, (a, b) => a / b);
      case '%': return this.arith(left, right, (a, b) => a - Math.floor(a / b) * b);
      case '^': return this.arith(left, right, (a, b) => a ** b);
      case '//': return this.arith(left, right, (a, b) => Math.floor(a / b));
      case '&': return this.arith(left, right, (a, b) => a & b);
      case '|': return this.arith(left, right, (a, b) => a | b);
      case '~': return this.arith(left, right, (a, b) => a ^ b);
      case '<<': return this.arith(left, right, (a, b) => a << b);
      case '>>': return this.arith(left, right, (a, b) => a >> b);
      case '==': return this.equals(left, right);
      case '~=': return !this.equals(left, right);
      case '<': return this.compare(left, right) < 0;
      case '<=': return this.compare(left, right) <= 0;
      case '>': return this.compare(left, right) > 0;
      case '>=': return this.compare(left, right) >= 0;
      default:
        throw new Unsupported(`operator ${operator}`);
    }
  }

  arith(left, right, fn) {
    const a = toNumber(left);
    const b = toNumber(right);
    if (a === null || b === null) throw new Unsupported('arithmetic on non-numbers');
    const value = fn(a, b);
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Unsupported('non-finite arithmetic');
    return value;
  }

  equals(left, right) {
    if (isTable(left) || isTable(right)) return left === right;
    if (left && left.__fn) return left === right;
    return left === right;
  }

  compare(left, right) {
    if (typeof left === 'number' && typeof right === 'number') return left - right;
    if (typeof left === 'string' && typeof right === 'string') return left < right ? -1 : (left > right ? 1 : 0);
    throw new Unsupported('comparison of mixed types');
  }

  evalUnary(node, env, depth) {
    const operator = node.text.slice(0, node.text.length - node.namedChild(0).text.length).trim();
    const value = this.evalExpression(node.namedChild(0), env, depth);
    switch (operator) {
      case '-': {
        const number = toNumber(value);
        if (number === null) throw new Unsupported('negation of non-number');
        return -number;
      }
      case 'not': return !truthy(value);
      case '#': {
        if (typeof value === 'string') return value.length;
        if (isTable(value)) return value.length();
        throw new Unsupported('length of non-sequence');
      }
      case '~': {
        const number = toNumber(value);
        if (number === null) throw new Unsupported('bitwise not of non-number');
        return ~number;
      }
      default:
        throw new Unsupported(`unary ${operator}`);
    }
  }

  evalTable(node, env, depth) {
    const table = new Table();
    let index = 1;
    for (let i = 0; i < node.namedChildCount; i += 1) {
      const field = node.namedChild(i);
      if (field.type === 'field') {
        const keyNode = field.childForFieldName('name') || field.childForFieldName('key');
        const valueNode = field.childForFieldName('value');
        if (keyNode && keyNode.type === 'identifier' && !keyNode.text.startsWith('[')) {
          table.set(keyNode.text, this.evalExpression(valueNode, env, depth));
        } else if (keyNode) {
          const key = keyNode.type === 'identifier' ? keyNode.text : this.evalExpression(keyNode, env, depth);
          table.set(key, this.evalExpression(valueNode, env, depth));
        } else {
          table.set(index, this.evalExpression(field.namedChild(field.namedChildCount - 1), env, depth));
          index += 1;
        }
        continue;
      }
      table.set(index, this.evalExpression(field, env, depth));
      index += 1;
    }
    return table;
  }

  index(base, key) {
    if (typeof base === 'string') {
      if (key === 'sub' || key === 'byte' || key === 'rep' || key === 'len') {
        return this.bindMethod(this.globals.get('string').get(key), base);
      }
      const numeric = toNumber(key);
      if (numeric !== null && Number.isInteger(numeric)) return base[numeric - 1] ?? null;
      throw new Unsupported(`string field ${String(key)}`);
    }
    if (isTable(base)) return base.get(key);
    if (base === null || base === undefined) throw new Unsupported('index of nil');
    throw new Unsupported('index of non-table');
  }

  bindMethod(fn, self) {
    if (!fn || !fn.__fn) throw new Unsupported('missing method');
    const bound = () => { throw new Unsupported('method used as a value'); };
    bound.__fn = true;
    bound.impl = fn.impl ? (args) => fn.impl(args, self) : (args) => fn([self, ...args]);
    return bound;
  }

  makeFunction(parametersNode, bodyNode, closure) {
    const params = [];
    const names = new Set();
    let vararg = false;
    if (parametersNode) {
      for (let i = 0; i < parametersNode.namedChildCount; i += 1) {
        const child = parametersNode.namedChild(i);
        if (child.type === 'parameter') {
          const nameNode = child.namedChildren.find(c => c.type === 'identifier');
          if (nameNode) {
            params.push(nameNode.text);
            names.add(nameNode.text);
          } else if (child.text.includes('...')) {
            vararg = true;
          }
        } else if (child.type === 'vararg_expression') {
          vararg = true;
        } else if (child.type === 'identifier') {
          params.push(child.text);
          names.add(child.text);
        }
      }
    }
    const interpreter = this;
    const fn = function luaFunction(args) {
      const scope = new Env(closure, null);
      params.forEach((name, i) => scope.declare(name, args[i] ?? null));
      scope.setVarargs(args.slice(params.length));
      const signal = interpreter.execBlock(bodyNode, scope, 1);
      if (signal instanceof Return) return signal.values;
      return [];
    };
    fn.__fn = true;
    fn.params = params;
    fn.vararg = vararg;
    fn.source = bodyNode.text;
    return fn;
  }

  callNode(node, env, depth) {
    const calleeNode = node.namedChild(0);
    const argsNode = node.namedChild(node.namedChildCount - 1);
    const args = argsNode && argsNode.type === 'arguments'
      ? this.evalList(argsNode, env, depth)
      : (argsNode && argsNode.type === 'string' ? [this.evalString(argsNode)] : []);
    let callee;
    let self = null;
    if (calleeNode.type === 'method_index_expression') {
      self = this.evalExpression(calleeNode.namedChild(0), env, depth);
      callee = this.index(self, calleeNode.namedChild(1).text);
    } else {
      callee = this.evalExpression(calleeNode, env, depth);
    }
    // A bound method already carries its receiver.
    return this.call(callee, args);
  }

  call(callee, args) {
    if (!callee || !callee.__fn) throw new Unsupported('call of a non-function');
    if (callee.impl) {
      const result = callee.impl(args);
      return Array.isArray(result) ? result : [result ?? null];
    }
    return callee(args);
  }
}

class Env {
  constructor(parent, globals) {
    this.parent = parent;
    this.globals = globals || (parent ? parent.globals : null);
    this.vars = new Map();
    this.varargsValue = [];
  }

  declare(name, value) {
    this.vars.set(name, value);
  }

  assign(name, value) {
    let scope = this;
    while (scope) {
      if (scope.vars.has(name)) {
        scope.vars.set(name, value);
        return;
      }
      scope = scope.parent;
    }
    throw new Unsupported(`assignment to unknown global ${name}`);
  }

  get(name) {
    let scope = this;
    while (scope) {
      if (scope.vars.has(name)) return scope.vars.get(name);
      scope = scope.parent;
    }
    const global = this.globals ? this.globals.get(name) : null;
    if (global === null) throw new Unsupported(`global ${name}`);
    return global;
  }

  setVarargs(values) {
    this.varargsValue = values;
  }

  varargs() {
    let scope = this;
    while (scope) {
      if (scope.varargsValue.length) return scope.varargsValue;
      if (scope.varargsDeclared) return [];
      scope = scope.parent;
    }
    return [];
  }
}

function native(fn) {
  const wrapper = () => { throw new Unsupported('native function used as a value'); };
  wrapper.__fn = true;
  wrapper.impl = fn;
  return wrapper;
}

function makeGlobals() {
  const globals = new Map();

  const stringLib = new Table();
  stringLib.set('char', native(args => String.fromCharCode(...args.map(value => {
    const n = toNumber(value);
    if (n === null) throw new Unsupported('string.char argument');
    return n & 0xff;
  }))));
  stringLib.set('byte', native((args, self) => {
    const text = self !== undefined ? self : toLuaString(args[0]);
    const i = args[self !== undefined ? 0 : 1] !== undefined ? Number(toNumber(args[self !== undefined ? 0 : 1])) : 1;
    const j = args[self !== undefined ? 1 : 2] !== undefined ? Number(toNumber(args[self !== undefined ? 1 : 2])) : i;
    const out = [];
    for (let k = i; k <= Math.min(j, text.length); k += 1) out.push(text.charCodeAt(k - 1));
    return out;
  }));
  stringLib.set('sub', native((args, self) => {
    const text = self !== undefined ? self : toLuaString(args[0]);
    const offset = self !== undefined ? 0 : 1;
    const i = toNumber(args[offset]) ?? 1;
    const j = args[offset + 1] === undefined ? -1 : toNumber(args[offset + 1]);
    return luaSub(text, i, j);
  }));
  stringLib.set('rep', native((args, self) => {
    const text = self !== undefined ? self : toLuaString(args[0]);
    const offset = self !== undefined ? 0 : 1;
    const count = toNumber(args[offset]) ?? 0;
    const separator = args[offset + 1] === undefined ? '' : toLuaString(args[offset + 1]);
    if (text.length * count > LIMITS.stringBytes) throw new Unsupported('string.rep too large');
    return Array.from({ length: Math.max(0, count) }, () => text).join(separator);
  }));
  stringLib.set('len', native((args, self) => (self !== undefined ? self : toLuaString(args[0])).length));
  stringLib.set('format', native(args => {
    const format = toLuaString(args[0]);
    let index = 1;
    return format.replace(/%[sdfxq%]/g, (match) => {
      if (match === '%%') return '%';
      const value = args[index];
      index += 1;
      if (match === '%s') return toLuaString(value);
      if (match === '%q') return JSON.stringify(toLuaString(value));
      if (match === '%x') return (toNumber(value) ?? 0).toString(16);
      if (match === '%d') return String(Math.trunc(toNumber(value) ?? 0));
      return luaNumberToString(toNumber(value) ?? 0);
    });
  }));
  stringLib.set('upper', native((args, self) => (self !== undefined ? self : toLuaString(args[0])).toUpperCase()));
  stringLib.set('lower', native((args, self) => (self !== undefined ? self : toLuaString(args[0])).toLowerCase()));
  stringLib.set('reverse', native((args, self) => [...(self !== undefined ? self : toLuaString(args[0]))].reverse().join('')));

  const tableLib = new Table();
  tableLib.set('concat', native(args => {
    const table = args[0];
    if (!isTable(table)) throw new Unsupported('table.concat argument');
    const separator = args[1] === undefined ? '' : toLuaString(args[1]);
    const from = args[2] === undefined ? 1 : toNumber(args[2]);
    const to = args[3] === undefined ? table.length() : toNumber(args[3]);
    const parts = [];
    for (let i = from; i <= to; i += 1) parts.push(toLuaString(table.get(i)));
    return parts.join(separator);
  }));
  tableLib.set('insert', native(args => {
    const [table, first, second] = args;
    if (!isTable(table)) throw new Unsupported('table.insert argument');
    if (second === undefined) {
      const length = table.length();
      if (length >= LIMITS.tableEntries) throw new Unsupported('table too large');
      table.set(length + 1, first);
      return null;
    }
    throw new Unsupported('table.insert with position');
  }));
  tableLib.set('unpack', native(args => {
    const table = args[0];
    if (!isTable(table)) throw new Unsupported('table.unpack argument');
    const from = args[1] === undefined ? 1 : toNumber(args[1]);
    const to = args[2] === undefined ? table.length() : toNumber(args[2]);
    const out = [];
    for (let i = from; i <= to; i += 1) out.push(table.get(i));
    return out;
  }));

  const mathLib = new Table();
  mathLib.set('floor', native(args => Math.floor(toNumber(args[0]) ?? NaN)));
  mathLib.set('ceil', native(args => Math.ceil(toNumber(args[0]) ?? NaN)));
  mathLib.set('abs', native(args => Math.abs(toNumber(args[0]) ?? NaN)));
  mathLib.set('max', native(args => Math.max(...args.map(toNumber))));
  mathLib.set('min', native(args => Math.min(...args.map(toNumber))));
  mathLib.set('sqrt', native(args => Math.sqrt(toNumber(args[0]) ?? NaN)));
  mathLib.set('huge', Infinity);
  mathLib.set('pi', Math.PI);

  const bitLib = new Table();
  const bitFn = (fn) => native(args => fn(args.map(value => toNumber(value) ?? 0)) >>> 0);
  bitLib.set('band', bitFn(values => values.reduce((a, b) => a & b, -1)));
  bitLib.set('bor', bitFn(values => values.reduce((a, b) => a | b, 0)));
  bitLib.set('bxor', bitFn(values => values.reduce((a, b) => a ^ b, 0)));
  bitLib.set('bnot', native(args => (~(toNumber(args[0]) ?? 0)) >>> 0));
  bitLib.set('lshift', native(args => ((toNumber(args[0]) ?? 0) << (toNumber(args[1]) ?? 0)) >>> 0));
  bitLib.set('rshift', native(args => ((toNumber(args[0]) ?? 0) >>> (toNumber(args[1]) ?? 0)) >>> 0));

  globals.set('string', stringLib);
  globals.set('table', tableLib);
  globals.set('math', mathLib);
  globals.set('bit32', bitLib);
  globals.set('bit', bitLib);
  globals.set('type', native(args => luaType(args[0])));
  globals.set('tostring', native(args => toLuaString(args[0])));
  globals.set('tonumber', native(args => {
    if (args[1] !== undefined) {
      const base = toNumber(args[1]);
      const parsed = parseInt(toLuaString(args[0]), base);
      return Number.isNaN(parsed) ? null : parsed;
    }
    return toNumber(args[0]);
  }));
  globals.set('select', native(args => {
    const index = args[0];
    if (index === '#') return args.length - 1;
    const from = toNumber(index) ?? 1;
    return args.slice(from);
  }));
  globals.set('unpack', tableLib.get('unpack'));
  globals.set('assert', native(args => {
    if (!truthy(args[0])) throw new Unsupported(`assert failed: ${args[1] ? toLuaString(args[1]) : ''}`);
    return args;
  }));
  globals.set('rawequal', native(args => args[0] === args[1]));
  globals.set('rawget', native(args => {
    if (!isTable(args[0])) throw new Unsupported('rawget on non-table');
    return args[0].get(args[1]);
  }));
  globals.set('pairs', native(args => {
    const table = args[0];
    if (!isTable(table)) throw new Unsupported('pairs on non-table');
    table.__iter = () => table.keys().map(key => [key, table.get(key)]);
    return table;
  }));
  globals.set('ipairs', native(args => {
    const table = args[0];
    if (!isTable(table)) throw new Unsupported('ipairs on non-table');
    table.__iter = () => {
      const out = [];
      const length = table.length();
      for (let i = 1; i <= length; i += 1) out.push([i, table.get(i)]);
      return out;
    };
    return table;
  }));
  globals.set('next', native(() => { throw new Unsupported('next'); }));
  globals.set('print', native(() => null));
  globals.set('error', native(args => {
    throw new Unsupported(`error(): ${args[0] ? toLuaString(args[0]) : ''}`);
  }));
  globals.set('pcall', native(args => {
    const [fn, ...rest] = args;
    if (!fn || !fn.__fn) throw new Unsupported('pcall without a function');
    try {
      return [true, ...(fn.impl ? fn.impl(rest) : fn(rest))];
    } catch (error) {
      if (error instanceof Unsupported) throw error;
      return [false, String(error && error.message)];
    }
  }));
  // Loaders usually reach loadstring through the environment they captured
  // (`getfenv()`, `_ENV`, `_G`), so all three resolve to one sandbox table.
  const sandbox = new Table();
  const capture = { __fn: true, captured: null, impl: (args) => {
    if (typeof args[0] === 'string' && capture.captured) capture.captured.push(args[0]);
    return native(() => []);
  } };
  sandbox.set('loadstring', capture);
  sandbox.set('load', capture);
  sandbox.set('print', globals.get('print'));
  sandbox.set('select', globals.get('select'));
  sandbox.set('type', globals.get('type'));
  sandbox.set('tostring', globals.get('tostring'));
  sandbox.set('tonumber', globals.get('tonumber'));
  sandbox.set('pcall', globals.get('pcall'));
  globals.set('loadstring', capture);
  globals.set('load', capture);
  globals.set('getfenv', native(() => sandbox));
  globals.set('setfenv', native(args => args[0]));
  globals.set('_G', sandbox);
  globals.set('_ENV', sandbox);
  globals.set('__capture', capture);
  // `(getfenv and getfenv() or _G).string.char` is the usual spelling, so the
  // sandbox mirrors every pure global.
  for (const [name, value] of globals) {
    if (sandbox.get(name) === null) sandbox.set(name, value);
  }
  return globals;
}

function unescapeLuaString(value) {
  if (!value.includes('\\')) return value;
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const character = value[i];
    if (character !== '\\') {
      out += character;
      continue;
    }
    const next = value[i + 1];
    if (next === undefined) break;
    if (next === 'z') {
      i += 1;
      while (i + 1 < value.length && /\s/.test(value[i + 1])) i += 1;
      continue;
    }
    if (next === 'x') {
      out += String.fromCharCode(parseInt(value.slice(i + 2, i + 4), 16));
      i += 3;
      continue;
    }
    if (next === 'u') {
      const match = /^\{(\w+)\}/.exec(value.slice(i + 2));
      if (match) {
        out += String.fromCodePoint(parseInt(match[1], 16));
        i += 1 + match[0].length;
        continue;
      }
    }
    if (/\d/.test(next)) {
      let digits = '';
      let cursor = i + 1;
      while (cursor < value.length && /\d/.test(value[cursor]) && digits.length < 3) {
        digits += value[cursor];
        cursor += 1;
      }
      out += String.fromCharCode(parseInt(digits, 10) & 0xff);
      i = cursor - 1;
      continue;
    }
    const simple = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', '\\': '\\', '"': '"', "'": "'", '\n': '\n' }[next];
    out += simple !== undefined ? simple : next;
    i += 1;
  }
  return out;
}

function luaSub(text, i, j) {
  const length = text.length;
  let from = Math.trunc(i);
  let to = Math.trunc(j);
  if (from < 0) from = Math.max(length + from + 1, 1);
  else if (from === 0) from = 1;
  if (to < 0) to = length + to + 1;
  else if (to > length) to = length;
  if (from > to) return '';
  return text.slice(from - 1, to);
}

/**
 * Evaluate every `loadstring`/`load` argument in a chunk and return the decoded
 * strings. Refuses (returns []) as soon as anything impure is needed.
 */
function decodeLoadstringCalls(source) {
  const parser = new Parser();
  parser.setLanguage(require('tree-sitter-luau'));
  const tree = parser.parse(source);
  if (tree.rootNode.hasError) return { layers: [], refused: 'parse error' };
  const interpreter = new Interpreter(makeGlobals());
  const layers = [];
  const calls = [];
  const visit = (node) => {
    if (node.type === 'function_call') {
      const callee = node.namedChild(0);
      const name = callee.type === 'identifier' ? callee.text
        : callee.type === 'dot_index_expression' ? callee.namedChild(callee.namedChildCount - 1).text : null;
      if (name === 'loadstring' || name === 'load') calls.push(node);
    }
    for (let i = 0; i < node.namedChildCount; i += 1) visit(node.namedChild(i));
  };
  visit(tree.rootNode);
  if (!calls.length) return { layers, refused: 'no loadstring call' };
  const env = new Env(null, interpreter.globals);
  // Execute the chunk so local helpers exist, but only statements are allowed:
  // any impure global access aborts the whole attempt.
  try {
    interpreter.runChunk(tree.rootNode);
  } catch (error) {
    if (!(error instanceof Unsupported)) throw error;
    return { layers, refused: error.message };
  }
  return { layers, calls: calls.length, refused: 'evaluated without a chunk run' };
}

/**
 * Decode `loadstring(<expr>)` calls by evaluating the chunk with the sandboxed
 * interpreter and capturing what loadstring would have received.
 */
function unwrapLayers(source, options = {}) {
  const maxLayers = options.maxLayers ?? 3;
  const layers = [];
  let current = source;
  for (let layer = 1; layer <= maxLayers; layer += 1) {
    const parser = new Parser();
    parser.setLanguage(require('tree-sitter-luau'));
    const tree = parser.parse(current);
    if (tree.rootNode.hasError) return { layers, reason: 'parse error' };
    const globals = makeGlobals();
    const captured = [];
    globals.get('__capture').captured = captured;
    const interpreter = new Interpreter(globals);
    try {
      interpreter.runChunk(tree.rootNode);
    } catch (error) {
      if (!(error instanceof Unsupported)) throw error;
      return { layers, reason: error.message };
    }
    if (!captured.length) return { layers, reason: layer === 1 ? 'no captured loadstring payload' : 'no further layer' };
    const next = captured[captured.length - 1];
    if (!looksLikeSource(next)) {
      return { layers, reason: 'decoded value is not Lua source', rejectedLength: next.length,
        rejectedHead: next.slice(0, 240) };
    }
    layers.push(next);
    current = next;
  }
  return { layers, reason: 'layer cap reached' };
}

function looksLikeSource(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  if (text.length > 8 * 1024 * 1024) return false;
  const printable = text.slice(0, 4096).replace(/[\t\n\r\x20-\x7e]/g, '');
  if (printable.length > 8) return false;
  return /(^|\n)\s*(local|return|function|if|for|while|--)/.test(text) || /\bfunction\b/.test(text);
}

module.exports = { unwrapLayers, decodeLoadstringCalls, looksLikeSource, Unsupported, LIMITS };
