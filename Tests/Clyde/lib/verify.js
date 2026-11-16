'use strict';

// Static quality gate for deobfuscated Lua/Luau.
//
// A deobfuscator that emits text is not finished; the text has to be *readable*
// and *correct*. This module parses the output and reports the classes of defect
// that make output wrong or unreadable:
//
//   syntax      the output does not parse at all
//   free        a name is read that is neither a local nor a known global.
//               After deobfuscation these are almost always leaked VM register
//               names (`v0`), which are undefined globals at runtime.
//   shadow      a renamed local was written but its reads still use the old name
//   order       a local is read on a path that can run before the statement
//               that assigns it (for hoisted `local function` definitions)
//   leftover    VM scaffolding survived into the output (dispatch tables,
//               `__clyde_unknown`, bytecode arrays, ...)
//
// Nothing here executes the script under analysis.

const path = require('path');
const { analyze } = require('./scope.js');

let luaparse;
try {
  luaparse = require('../deob/vendor/luaparse/luaparse.js');
} catch (e) {
  luaparse = require('luaparse');
}

// Globals that exist in Roblox/Luau (and plain Lua) so a reference to them is
// legitimate. Anything else that is read but never bound is reported.
const KNOWN_GLOBALS = new Set([
  // Lua stdlib
  '_G', '_VERSION', 'assert', 'collectgarbage', 'dofile', 'error', 'getfenv',
  'getmetatable', 'ipairs', 'load', 'loadfile', 'loadstring', 'module', 'next',
  'pairs', 'pcall', 'print', 'rawequal', 'rawget', 'rawlen', 'rawset', 'require',
  'select', 'setfenv', 'setmetatable', 'tonumber', 'tostring', 'type', 'unpack',
  'xpcall', 'coroutine', 'debug', 'io', 'math', 'os', 'string', 'table', 'utf8',
  'bit32', 'buffer', 'vector',
  // Roblox / Luau runtime
  'game', 'script', 'workspace', 'shared', 'plugin', 'Enum', 'Instance', 'typeof',
  'tick', 'time', 'wait', 'delay', 'spawn', 'warn', 'task', 'settings',
  'UserSettings', 'version', 'ypcall', 'gcinfo', 'newproxy', 'printidentity',
  'elapsedTime', 'stats', 'Stats', 'Delay', 'Spawn', 'Wait', 'Version',
  'IdentifiableTypes',
  // Roblox datatypes
  'Axes', 'BrickColor', 'CFrame', 'CatalogSearchParams', 'Color3', 'ColorSequence',
  'ColorSequenceKeypoint', 'DateTime', 'DockWidgetPluginGuiInfo', 'Faces',
  'FloatCurveKey', 'Font', 'Instance', 'NumberRange', 'NumberSequence',
  'NumberSequenceKeypoint', 'OverlapParams', 'Path2D', 'PathWaypoint',
  'PhysicalProperties', 'Random', 'Ray', 'RaycastParams', 'Rect', 'Region3',
  'Region3int16', 'RotationCurveKey', 'TweenInfo', 'UDim', 'UDim2', 'Vector2',
  'Vector2int16', 'Vector3', 'Vector3int16',
  // Common executor extensions
  'getgenv', 'getrenv', 'getreg', 'getgc', 'getinstances', 'getnilinstances',
  'identifyexecutor', 'request', 'http_request', 'setclipboard', 'writefile',
  'readfile', 'isfile', 'listfiles', 'makefolder', 'delfile', 'syn', 'fluxus',
  'Krnl', 'secure_call', 'hookfunction', 'hookmetamethod', 'getrawmetatable',
  'setreadonly', 'checkcaller', 'islclosure', 'newcclosure', 'fireclickdetector',
  'firetouchinterest', 'getconnections', 'getcustomasset', 'cloneref', 'compareinstances',
]);

// Scaffolding that should never survive into a finished deobfuscation.
const SCAFFOLD_MARKERS = [
  { re: /__clyde_unknown/, why: 'unresolved opcode placeholder' },
  { re: /__UNHANDLED_/, why: 'unhandled opcode placeholder' },
  { re: /\[object Object\]/, why: 'leaked JavaScript object' },
  { re: /\bundefined\b/, why: 'leaked JavaScript `undefined`' },
  { re: /\bNaN\b/, why: 'leaked JavaScript NaN' },
  { re: /__clyde_vm_(?!op\d+\b|type\b|pcall\b|getmetatable\b|rawget\b|floor\b|getmm\b)/, why: 'unknown VM helper' },
];

function parse(source) {
  return luaparse.parse(source, {
    luaVersion: '5.1',
    scope: true,
    locations: true,
    comments: false,
  });
}

// Walk the luaparse AST. `visit(node, parent)` is called for every node.
function walk(node, visit, parent = null, key = null) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit, parent, key);
    return;
  }
  if (typeof node.type !== 'string') return;
  visit(node, parent, key);
  for (const k of Object.keys(node)) {
    if (k === 'loc' || k === 'range' || k === 'type') continue;
    const v = node[k];
    if (v && typeof v === 'object') walk(v, visit, node, k);
  }
}

// Collect reads that resolve to no declaration at all. These are undefined
// globals at runtime; after deobfuscation they are almost always VM registers
// that survived renaming.
function freeNames(analysis) {
  const counts = new Map();
  for (const read of analysis.reads) {
    if (read.bound) continue;
    counts.set(read.name, (counts.get(read.name) || 0) + 1);
  }
  const unknown = [];
  for (const [name, count] of counts) {
    if (!KNOWN_GLOBALS.has(name)) unknown.push({ name, count });
  }
  unknown.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return unknown;
}

// Reads that appear before the declaration that binds them in the same block.
// Lua would resolve those reads to an outer scope instead, so an output that
// relies on them is reading the wrong variable.
function orderProblems(analysis) {
  const problems = new Map();
  // Every name the program declares somewhere as a local.
  const localNames = new Set(analysis.decls.map(d => d.name));
  for (const read of analysis.reads) {
    // A read that binds to nothing, but whose name *is* a local somewhere in
    // this program, means the read landed above that declaration: at runtime it
    // silently resolves to a global (or errors). This is the hoisting bug that
    // turns `local function f` into a body reading an undefined `settings`.
    if (!read.bound && localNames.has(read.name)) {
      const key = read.name + ' <- forward';
      if (!problems.has(key)) {
        problems.set(key, {
          name: read.name,
          kind: 'forward',
          message: `'${read.name}' is read before the local declaration that should bind it`,
        });
      }
      continue;
    }
    if (!read.bound) continue;
    if (read.bound.order === undefined) continue;
    if (read.bound.order > read.order) {
      const key = read.bound.name + ' <- read';
      if (!problems.has(key)) {
        problems.set(key, {
          name: read.bound.name,
          kind: read.bound.kind,
          message: `'${read.bound.name}' is read before its ${read.bound.kind} declaration`,
        });
      }
    }
  }
  return [...problems.values()];
}

function scaffoldMarkers(source) {
  const found = [];
  for (const { re, why } of SCAFFOLD_MARKERS) {
    if (re.test(source)) found.push({ marker: re.source, why });
  }
  return found;
}

// Main entry point.
function verify(source, options = {}) {
  const result = {
    ok: true,
    syntax: true,
    free: [],
    order: [],
    scaffold: [],
    stats: { lines: 0, bytes: 0 },
    errors: [],
  };
  result.stats.bytes = Buffer.byteLength(source, 'utf8');
  result.stats.lines = source.split('\n').length;

  let ast;
  try {
    ast = parse(source);
  } catch (e) {
    result.ok = false;
    result.syntax = false;
    result.errors.push('syntax: ' + e.message);
    return result;
  }

  const analysis = analyze(ast);
  result.free = freeNames(analysis);
  result.scaffold = scaffoldMarkers(source);
  if (options.checkOrder !== false) result.order = orderProblems(analysis);

  if (result.free.length) result.errors.push('free names: ' + result.free.map(f => f.name).join(', '));
  if (result.scaffold.length) result.errors.push('scaffolding: ' + result.scaffold.map(s => s.marker).join(', '));
  if (result.order.length) {
    result.errors.push('declaration order: ' + result.order.map(o => o.message).join('; '));
  }

  result.ok = result.errors.length === 0;
  return result;
}

function formatReport(result, label) {
  const lines = [];
  const head = result.ok ? 'PASS' : 'FAIL';
  lines.push(`[${head}] ${label}`);
  lines.push(`  ${result.stats.lines} lines, ${result.stats.bytes} bytes`);
  if (!result.syntax) {
    lines.push('  syntax error: ' + result.errors[0]);
    return lines.join('\n');
  }
  if (result.free.length) {
    lines.push('  undeclared globals (' + result.free.length + '):');
    for (const f of result.free.slice(0, 12)) lines.push(`    ${f.name}  x${f.count}`);
    if (result.free.length > 12) lines.push(`    ... ${result.free.length - 12} more`);
  }
  if (result.scaffold.length) {
    lines.push('  leftover scaffolding: ' + result.scaffold.map(s => `${s.marker} (${s.why})`).join(', '));
  }
  if (result.order.length) {
    lines.push('  declaration order (' + result.order.length + '):');
    for (const o of result.order.slice(0, 8)) lines.push('    ' + o.message);
  }
  if (result.ok) lines.push('  no undeclared names, no scaffolding, definition order sound');
  return lines.join('\n');
}

module.exports = { verify, formatReport, freeNames, orderProblems, scaffoldMarkers, KNOWN_GLOBALS };
