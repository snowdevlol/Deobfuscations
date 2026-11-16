'use strict';

// These are internal IR opcodes, not values in a protected bytecode stream.
// They retain the VM's explicit metatable dispatch instead of silently replacing
// it with the language operator.
const FIRST = 68;
const OPS = {
  __add: [68, '+'], __sub: [69, '-'], __mul: [70, '*'], __div: [71, '/'],
  __mod: [72, '%'], __pow: [73, '^'], __concat: [74, '..'], __idiv: [75, '//'],
};
const CONCAT_MULTI = 76;
const MAX_INTERNAL = 255;
const luaparse = require('../../vendor/luaparse/luaparse.js');
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Alpha-normalize a *standalone* function AST. Free identifiers must be in the
// explicitly supplied alias map. This compares the whole body, not keywords or
// a substring, so extra calls, writes and altered branches fail closed.
function signature(source, aliases = {}) {
  let fn;
  try { fn = luaparse.parse(source, { luaVersion: '5.3', scope: true, encodingMode: 'x-user-defined' }).body[0]; }
  catch (_) { return null; }
  if (!fn || fn.type !== 'FunctionDeclaration') return null;
  const locals = new Map();
  function normalize(n) {
    if (Array.isArray(n)) return n.map(normalize);
    if (!n || typeof n !== 'object') return n;
    if (n.type === 'Identifier') {
      if (n.isLocal) {
        if (!locals.has(n.name)) locals.set(n.name, 'L' + locals.size);
        return { type: 'Identifier', name: locals.get(n.name) };
      }
      return { type: 'Identifier', name: aliases[n.name] || n.name };
    }
    if (n.type === 'MemberExpression' && n.indexer === '.' && n.base?.type === 'Identifier' &&
        !n.base.isLocal && n.base.name === 'math' && n.identifier.name === 'floor') {
      return { type: 'Identifier', name: 'FLOOR' };
    }
    const out = {};
    for (const [k, v] of Object.entries(n)) {
      if (k === 'raw' || k === 'isLocal' || k === 'loc' || k === 'range') continue;
      out[k] = normalize(v);
    }
    return out;
  }
  return JSON.stringify(normalize(fn));
}

const GETMM = 'local function F(obj,name) local ok,mt=pcall(getmetatable,obj) if ok and mt and type(mt)=="table" then return rawget(mt,name) end return nil end';
const ARITH = 'local function F(a,b,op,name) if type(a)=="number" and type(b)=="number" then return op(a,b) end local mm=GETMM(a,name) or GETMM(b,name) if mm then return mm(a,b) end return op(a,b) end';
const CONCAT = 'local function F(a,b,op,name) local t=type(a) if (t=="string" or t=="number") and (type(b)=="string" or type(b)=="number") then return a..b end local mm=GETMM(a,name) or GETMM(b,name) if mm then return mm(a,b) end return op(a,b) end';
const OPERATOR = op => `local function F(x,y) return ${op === '//' ? 'math.floor(x/y)' : `x${op}y`} end`;
const SIG_GETMM = signature(GETMM), SIG_ARITH = signature(ARITH), SIG_CONCAT = signature(CONCAT);

function declarations(source, bodyFrom) {
  const named = new Map(), ops = new Map();
  const add = (map, name, text) => map.set(name, map.has(name) ? null : text);
  for (const m of source.matchAll(/\blocal\s+function\s+(\w+)\s*\(([^)]*)\)/g)) {
    const b = bodyFrom(source, m.index + m[0].length);
    if (b !== null) add(named, m[1], `local function F(${m[2]}) ${b} end`);
  }
  for (const m of source.matchAll(/\blocal\s+(\w+)\s*=\s*function\s*\(([^)]*)\)/g)) {
    const b = bodyFrom(source, m.index + m[0].length);
    if (b !== null) add(ops, m[1], `local function F(${m[2]}) ${b} end`);
  }
  return { named, ops };
}

function lexicalFunctions(source) {
  if (source.length > 2_000_000) return new Map();
  let ast;
  try { ast = luaparse.parse(source, { luaVersion: '5.3', scope: true, encodingMode: 'x-user-defined' }); }
  catch (_) { return new Map(); }
  const functions = new Map();
  const add = (name, node) => functions.set(name, functions.has(name) ? null : node);
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'FunctionDeclaration' && node.identifier?.type === 'Identifier') add(node.identifier.name, node);
    if (node.type === 'LocalStatement') for (let i = 0; i < node.variables.length; i++) {
      if (node.init[i]?.type === 'FunctionDeclaration' && !node.init[i].identifier) add(node.variables[i].name, node.init[i]);
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
  }
  walk(ast);
  return functions;
}

function mapArithmetic(source, handlers, mapped, tools) {
  const lexical = lexicalFunctions(source);
  const aliases = {};
  // Only aliases taken from the runner's environment are eligible. A local
  // with the same key taken from an arbitrary table is not a builtin proof.
  const indexed = /\blocal\s+(\w+)\s*=\s*(\w+)\[("(?:[^"\\]|\\.)*")\](?:\[("(?:[^"\\]|\\.)*")\])?/g;
  for (const match of source.matchAll(indexed)) {
    if (!mapped.A.env || match[2] !== mapped.A.env) continue;
    const first = tools.luaStrLit(match[3])?.str, second = match[4] ? tools.luaStrLit(match[4])?.str : null;
    const value = second ? first + '.' + second : first;
    if (!['pcall', 'getmetatable', 'rawget', 'type', 'math.floor'].includes(value)) continue;
    // Multiple declarations or reassignment of a helper alias is ambiguous.
    const re = new RegExp('\\b' + escape(match[1]) + '\\s*=', 'g');
    if ([...source.matchAll(re)].length === 1) aliases[match[1]] = value === 'math.floor' ? 'FLOOR' : value;
  }
  const { named, ops } = declarations(source, tools.bodyFrom);
  function lexicalSafe(name, dependencies = []) {
    const node = lexical.get(name);
    if (!node) return false;
    // A later write to a function binding invalidates its verified definition.
    const assignments = [...source.matchAll(new RegExp('\\b' + escape(name) + '\\s*=', 'g'))].length;
    if (assignments !== (ops.has(name) ? 1 : 0)) return false;
    let ok = true;
    function walk(n) {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'Identifier') {
        if (Object.prototype.hasOwnProperty.call(aliases, n.name) && !n.isLocal) ok = false;
        if (['type', 'pcall', 'getmetatable', 'rawget', 'math'].includes(n.name) && n.isLocal) ok = false;
        if (dependencies.includes(n.name) && !n.isLocal) ok = false;
      }
      for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
    }
    walk(node.body);
    return ok;
  }
  const getmms = [...named].filter(([name, text]) => text && signature(text, aliases) === SIG_GETMM && lexicalSafe(name)).map(([n]) => n);
  const valid = new Map();
  for (const getmm of getmms) {
    const a = { ...aliases, [getmm]: 'GETMM' };
    for (const [n, text] of named) {
      if (!text) continue;
      const sig = signature(text, a);
      if ((sig === SIG_ARITH || sig === SIG_CONCAT) && lexicalSafe(n, [getmm])) valid.set(n, { kind: sig === SIG_ARITH ? 'arith' : 'concat', getmm });
    }
  }
  const bindings = tools.branchBindings(source, mapped.A), pure = tools.pureHelperAliases(source);
  function modeOf(helper, operator, usesFloor) {
    const names = new Set();
    function collect(n) {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(collect); return; }
      if (n.type === 'Identifier') names.add(n.name);
      for (const v of Object.values(n)) if (v && typeof v === 'object') collect(v);
    }
    for (const name of [helper, valid.get(helper).getmm, operator]) collect(lexical.get(name).body);
    const required = ['type', 'pcall', 'getmetatable', 'rawget', ...(usesFloor ? ['FLOOR'] : [])];
    const captured = required.filter(name => Object.entries(aliases).some(([alias, target]) => target === name && names.has(alias)));
    if (!captured.length) return 'live';
    return captured.length === required.length ? 'captured' : null;
  }
  const asTag = name => name === mapped.A.push ? '$PUSH' : name === mapped.A.pop ? '$POP' : bindings[name];
  const modes = new Set();
  for (const key of Object.keys(handlers)) {
    const body = tools.stripDeadHead(handlers[key], pure, tools.aliasTagMap(mapped.A));
    // Historical skeleton mappings approximated custom dispatch or fallback
    // concatenation as native operators. Keep neither without a full proof.
    if (!mapped.isMaxV2 && [9, 10, 11, 12, 13, 14, 15, 48].includes(mapped.shufMap[key])) delete mapped.shufMap[key];
    // inferHandlerOp used to map any loop mentioning __concat to the
    // tostring-based canonical 44. It is a different operation: require the
    // exact right-fold handler before assigning our internal opcode instead.
    if (!mapped.isMaxV2 && mapped.shufMap[key] === 44 && [...body.matchAll(/"(?:[^"\\]|\\.)*"/g)].some(m => tools.luaStrLit(m[0])?.str === '__concat')) delete mapped.shufMap[key];
    // A seemingly dead call can still throw or invoke an overridden builtin.
    // Do not erase it merely because its result is unused.
    const prefix = handlers[key].slice(0, handlers[key].length - body.length);
    if (/\b[A-Za-z_]\w*\s*\(/.test(prefix)) continue;
    const m = body.match(/^\s*local\s+(\w+),(\w+)=(\w+)\(\),\3\(\)\s+(\w+)\((\w+)\(\2,\1,(\w+),("(?:[^"\\]|\\.)*")\)\)\s*$/);
    if (m && asTag(m[3]) === '$POP' && asTag(m[4]) === '$PUSH') {
      // Never keep an approximate skeleton mapping if proof below fails.
      delete mapped.shufMap[key];
      const meta = tools.luaStrLit(m[7])?.str, info = OPS[meta], helper = valid.get(m[5]);
      if (!info || !helper || helper.kind !== (meta === '__concat' ? 'concat' : 'arith')) continue;
      if (!ops.get(m[6]) || !lexicalSafe(m[6]) || signature(ops.get(m[6]), aliases) !== signature(OPERATOR(info[1]))) continue;
      // Captured aliases are read once by the VM; direct globals are live.
      // A mixture requires its own exact environment model, so reject it.
      const mode = modeOf(m[5], m[6], meta === '__idiv');
      if (!mode) continue;
      modes.add(mode);
      mapped.shufMap[key] = info[0];
    }
    const multi = body.match(/^\s*local\s+(\w+)=(\w+)\[(\w+)\]\s+\3=\3\+1\s+local\s+(\w+)=(\w+)\(\)\s+for\s+(\w+)=2,\1\s+do\s+local\s+(\w+)=(\w+)\(\)\s+\4=(\w+)\(\7,\4,(\w+),("(?:[^"\\]|\\.)*")\)\s+end\s+(\w+)\(\4\)\s*$/);
    if (multi && multi[2] === mapped.A.code && multi[3] === mapped.A.ip && asTag(multi[5]) === '$POP' && asTag(multi[8]) === '$POP' && asTag(multi[12]) === '$PUSH') {
      delete mapped.shufMap[key];
      const helper = valid.get(multi[9]);
      if (!helper || helper.kind !== 'concat' || tools.luaStrLit(multi[11])?.str !== '__concat' ||
          !ops.get(multi[10]) || !lexicalSafe(multi[10]) || signature(ops.get(multi[10]), aliases) !== signature(OPERATOR('..'))) continue;
      const mode = modeOf(multi[9], multi[10], false);
      if (!mode) continue;
      modes.add(mode);
      mapped.shufMap[key] = CONCAT_MULTI;
    }
  }
  return { modes: [...modes], valid, aliases, ops };
}

function renderHelpers(used, mode, strings) {
  if (mode !== 'live' && mode !== 'captured') throw new Error('VM arithmetic helper mode is unknown');
  const reserved = ['__clyde_vm_getmm', '__clyde_vm_type', '__clyde_vm_pcall', '__clyde_vm_getmetatable', '__clyde_vm_rawget', '__clyde_vm_floor', ...Object.values(OPS).map(([id]) => '__clyde_vm_op' + id)];
  if (strings.some(value => reserved.includes(value))) throw new Error('VM arithmetic helper collides with a program identifier');
  const captured = mode === 'captured';
  const ty = captured ? '__clyde_vm_type' : 'type';
  const pc = captured ? '__clyde_vm_pcall' : 'pcall';
  const gm = captured ? '__clyde_vm_getmetatable' : 'getmetatable';
  const rg = captured ? '__clyde_vm_rawget' : 'rawget';
  const floor = captured ? '__clyde_vm_floor' : 'math.floor';
  let out = captured ? 'local __clyde_vm_type, __clyde_vm_pcall, __clyde_vm_getmetatable, __clyde_vm_rawget, __clyde_vm_floor = type, pcall, getmetatable, rawget, math.floor\n' : '';
  out += `local function __clyde_vm_getmm(obj, name)\n  local ok, mt = ${pc}(${gm}, obj)\n  if ok and mt and ${ty}(mt) == "table" then return ${rg}(mt, name) end\n  return nil\nend\n`;
  for (const [meta, [id, operator]] of Object.entries(OPS)) {
    if (!used.has(id)) continue;
    const apply = operator === '//' ? `${floor}(a / b)` : `a ${operator} b`;
    const condition = id === 74 ? `(leftType == "string" or leftType == "number") and (${ty}(b) == "string" or ${ty}(b) == "number")` : `${ty}(a) == "number" and ${ty}(b) == "number"`;
    out += `local function __clyde_vm_op${id}(a, b)\n${id === 74 ? `  local leftType = ${ty}(a)\n` : ''}  if ${condition} then return ${apply} end\n  local mm = __clyde_vm_getmm(a, "${meta}") or __clyde_vm_getmm(b, "${meta}")\n  if mm then return mm(a, b) end\n  return ${apply}\nend\n`;
  }
  return out;
}

module.exports = { FIRST, OPS, CONCAT_MULTI, MAX_INTERNAL, mapArithmetic, signature, renderHelpers };
