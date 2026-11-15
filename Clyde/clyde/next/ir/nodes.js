// Clyde Next — Intermediate Representation node types.
// Independent IR for the second decompiler engine. Not derived from the
// legacy Clyde AST; designed for source reconstruction with lexical scope,
// data-flow, and control-flow awareness.
//
// Every node carries a stable `id` for binding identity and `loc` for
// provenance tracking. Variable bindings are resolved by identity, not
// textual name.

'use strict';

const NODE_KINDS = {
  // Program
  Program: 'Program',
  // Statements
  Local: 'Local',           // local x, y = v1, v2
  LocalFunction: 'LocalFunction', // local function f(p) ... end
  Assign: 'Assign',         // x = y, z
  CallStat: 'CallStat',     // f(x)
  Return: 'Return',         // return x, y
  If: 'If',                 // if c then ... elseif ... else ... end
  While: 'While',           // while c do ... end
  Repeat: 'Repeat',         // repeat ... until c
  Do: 'Do',                 // do ... end
  ForNum: 'ForNum',         // for i = a, b, s do ... end
  ForIn: 'ForIn',           // for k, v in f() do ... end
  Break: 'Break',
  Continue: 'Continue',
  Raw: 'Raw',               // raw source text (fallback)
  // Expressions
  Nil: 'Nil',
  Bool: 'Bool',
  Num: 'Num',
  Str: 'Str',
  Name: 'Name',             // variable reference (resolved to binding)
  Vararg: 'Vararg',         // ...
  Paren: 'Paren',
  Un: 'Un',                 // unary op
  Bin: 'Bin',               // binary op
  Index: 'Index',           // obj[key]
  Call: 'Call',             // f(args)
  Method: 'Method',         // obj:method(args)
  Table: 'Table',           // {k = v, ...}
  Func: 'Func',             // function(p) ... end
};

// A stable binding identity. Each local declaration gets a Binding;
// all reads/writes reference the Binding, not the name string.
class Binding {
  constructor(name, kind = 'local', depth = 0) {
    this.id = Binding._nextId++;
    this.name = name;        // textual name (may be renamed later)
    this.kind = kind;        // 'local', 'param', 'upvalue', 'loopvar'
    this.depth = depth;      // lexical scope depth
    this.assigned = false;   // has been assigned at least once
    this.reads = 0;          // read count
    this.writes = 0;         // write count
    this.captured = false;   // captured by a closure
    this.semanticName = null; // evidence-based rename candidate
    this.confidence = 'low'; // 'low' | 'medium' | 'high'
    this.evidence = [];
    this._isBinding = true;;      // naming evidence strings
  }
}

Binding._nextId = 0;

// Create a fresh unique textual name.
function freshName(prefix = 'v') {
  return prefix + Binding._nextId;
}

// IR node factory functions. Each returns a plain object with a `kind`
// discriminator and an `id`.

function program(statements, loc) {
  return { kind: NODE_KINDS.Program, id: freshName('prog'), statements, loc };
}

function local(names, values, loc) {
  return { kind: NODE_KINDS.Local, id: freshName('local'), names, values: values || [], loc };
}

function localFunction(name, params, body, isVararg, loc) {
  return {
    kind: NODE_KINDS.LocalFunction, id: freshName('localfunc'),
    name, params: params || [], body: body || [], isVararg: !!isVararg, loc,
  };
}

function assign(targets, values, loc) {
  return { kind: NODE_KINDS.Assign, id: freshName('assign'), targets, values: values || [], loc };
}

function callStat(call, loc) {
  return { kind: NODE_KINDS.CallStat, id: freshName('callstat'), call, loc };
}

function ret(values, loc) {
  return { kind: NODE_KINDS.Return, id: freshName('return'), values: values || [], loc };
}

function ifStmt(clauses, orelse, loc) {
  return { kind: NODE_KINDS.If, id: freshName('if'), clauses, orelse: orelse || null, loc };
}

function whileStmt(cond, body, loc) {
  return { kind: NODE_KINDS.While, id: freshName('while'), cond, body: body || [], loc };
}

function repeatStmt(body, cond, loc) {
  return { kind: NODE_KINDS.Repeat, id: freshName('repeat'), body: body || [], cond, loc };
}

function doStmt(body, loc) {
  return { kind: NODE_KINDS.Do, id: freshName('do'), body: body || [], loc };
}

function forNumStmt(varName, start, limit, step, body, loc) {
  return {
    kind: NODE_KINDS.ForNum, id: freshName('fornum'),
    var: varName, start, limit, step: step || null, body: body || [], loc,
  };
}

function forInStmt(vars, iters, body, loc) {
  return { kind: NODE_KINDS.ForIn, id: freshName('forin'), vars, iters: iters || [], body: body || [], loc };
}

function breakStmt(loc) {
  return { kind: NODE_KINDS.Break, id: freshName('break'), loc };
}

function continueStmt(loc) {
  return { kind: NODE_KINDS.Continue, id: freshName('continue'), loc };
}

function rawStmt(text, loc) {
  return { kind: NODE_KINDS.Raw, id: freshName('raw'), text, loc };
}

// Expression factories

function nilExpr(loc) {
  return { kind: NODE_KINDS.Nil, id: freshName('nil'), loc };
}

function boolExpr(v, loc) {
  return { kind: NODE_KINDS.Bool, id: freshName('bool'), v: !!v, loc };
}

function numExpr(v, loc) {
  return { kind: NODE_KINDS.Num, id: freshName('num'), v, loc };
}

function strExpr(v, loc) {
  return { kind: NODE_KINDS.Str, id: freshName('str'), v, loc };
}

function nameExpr(bindingOrName, loc) {
  // Accept either a Binding object or a string name.
  const binding = bindingOrName && typeof bindingOrName === 'object' && bindingOrName._isBinding
    ? bindingOrName : null;
  return {
    kind: NODE_KINDS.Name, id: freshName('name'),
    binding,
    n: binding ? binding.name : bindingOrName,
    loc,
  };
}

function varargExpr(loc) {
  return { kind: NODE_KINDS.Vararg, id: freshName('vararg'), loc };
}

function parenExpr(e, loc) {
  return { kind: NODE_KINDS.Paren, id: freshName('paren'), e, loc };
}

function unExpr(op, a, loc) {
  return { kind: NODE_KINDS.Un, id: freshName('un'), op, a, loc };
}

function binExpr(op, a, b, loc) {
  return { kind: NODE_KINDS.Bin, id: freshName('bin'), op, a, b, loc };
}

function indexExpr(o, i, loc) {
  return { kind: NODE_KINDS.Index, id: freshName('index'), o, i, loc };
}

function callExpr(f, args, loc) {
  return { kind: NODE_KINDS.Call, id: freshName('call'), f, args: args || [], loc };
}

function methodExpr(o, name, args, loc) {
  return { kind: NODE_KINDS.Method, id: freshName('method'), o, name, args: args || [], loc };
}

function tableExpr(items, loc) {
  return { kind: NODE_KINDS.Table, id: freshName('table'), items: items || [], loc };
}

function funcExpr(params, body, isVararg, loc) {
  return { kind: NODE_KINDS.Func, id: freshName('func'), params: params || [], body: body || [], isVararg: !!isVararg, loc };
}

// Table item: { key: Expr|null, value: Expr }
function tableItem(key, value) {
  return { key, value };
}

// Module exports
module.exports = {
  NODE_KINDS, Binding, freshName,
  program, local, localFunction, assign, callStat, ret,
  ifStmt, whileStmt, repeatStmt, doStmt, forNumStmt, forInStmt,
  breakStmt, continueStmt, rawStmt,
  nilExpr, boolExpr, numExpr, strExpr, nameExpr, varargExpr, parenExpr,
  unExpr, binExpr, indexExpr, callExpr, methodExpr, tableExpr, funcExpr, tableItem,
  isProgram: n => n && n.kind === NODE_KINDS.Program,
  isLocal: n => n && n.kind === NODE_KINDS.Local,
  isLocalFunction: n => n && n.kind === NODE_KINDS.LocalFunction,
  isAssign: n => n && n.kind === NODE_KINDS.Assign,
  isCallStat: n => n && n.kind === NODE_KINDS.CallStat,
  isReturn: n => n && n.kind === NODE_KINDS.Return,
  isIf: n => n && n.kind === NODE_KINDS.If,
  isWhile: n => n && n.kind === NODE_KINDS.While,
  isRepeat: n => n && n.kind === NODE_KINDS.Repeat,
  isDo: n => n && n.kind === NODE_KINDS.Do,
  isForNum: n => n && n.kind === NODE_KINDS.ForNum,
  isForIn: n => n && n.kind === NODE_KINDS.ForIn,
  isName: n => n && n.kind === NODE_KINDS.Name,
  isCall: n => n && n.kind === NODE_KINDS.Call,
  isTable: n => n && n.kind === NODE_KINDS.Table,
  isFunc: n => n && n.kind === NODE_KINDS.Func,
  isBin: n => n && n.kind === NODE_KINDS.Bin,
  isUn: n => n && n.kind === NODE_KINDS.Un,
  isIndex: n => n && n.kind === NODE_KINDS.Index,
  isMethod: n => n && n.kind === NODE_KINDS.Method,
  isNum: n => n && n.kind === NODE_KINDS.Num,
  isStr: n => n && n.kind === NODE_KINDS.Str,
  isBool: n => n && n.kind === NODE_KINDS.Bool,
  isNil: n => n && n.kind === NODE_KINDS.Nil,
  isVararg: n => n && n.kind === NODE_KINDS.Vararg,
  isParen: n => n && n.kind === NODE_KINDS.Paren,
};
