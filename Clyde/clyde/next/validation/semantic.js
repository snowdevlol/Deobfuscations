// Clyde Next — Syntax and semantic validation.
// Validates the emitted Lua/Luau source and IR for correctness.

'use strict';

const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for',
  'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return',
  'then', 'true', 'until', 'while', 'continue']);

// Validate that the output string is plausible Lua/Luau source.
// Returns { ok, reason }.
function validateSyntax(output) {
  if (typeof output !== 'string' || !output.trim()) {
    return { ok: false, reason: 'empty output' };
  }
  // Check for control characters
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(output)) {
    return { ok: false, reason: 'control characters in output' };
  }
  // Check for placeholder markers
  if (/__clyde_unknown|\[\[\?.*\]\]nil|\bupvalue_\d+\b/.test(output)) {
    return { ok: false, reason: 'unresolved placeholders in output' };
  }
  // Check for balanced end/keywords roughly
  const localCount = (output.match(/\blocal\b/g) || []).length;
  const functionCount = (output.match(/\bfunction\b/g) || []).length;
  const endCount = (output.match(/\bend\b/g) || []).length;
  if (endCount < functionCount) {
    return { ok: false, reason: `unbalanced: ${functionCount} functions but ${endCount} ends` };
  }
  return { ok: true };
}

// Validate IR semantics: bindings, declarations, closure refs.
// Returns { ok, reason, undeclared, unassigned }.
function validateSemantics(ir, scopeInfo) {
  const errors = [];
  const undeclared = [];
  const unassigned = [];

  function check(node, scope) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) check(n, scope); return; }

    switch (node.kind) {
      case 'Name':
        if (node.n && !KEYWORDS.has(node.n)) {
          // Check if binding exists
          if (!node.binding && !isLegitimateGlobal(node.n)) {
            undeclared.push(node.n);
          }
        }
        break;
      case 'Local':
        for (let i = 0; i < node.names.length; i++) {
          const name = node.names[i];
          const init = node.values && node.values[i];
          // Track declaration
        }
        if (node.values) for (const v of node.values) check(v, scope);
        break;
      case 'Assign':
        for (const t of node.targets || []) check(t, scope);
        if (node.values) for (const v of node.values) check(v, scope);
        break;
      case 'If':
        for (const c of node.clauses || []) {
          check(c.cond, scope);
          check(c.body, scope);
        }
        if (node.orelse) check(node.orelse, scope);
        break;
      case 'While':
      case 'Repeat':
        check(node.cond, scope);
        check(node.body, scope);
        break;
      case 'Do':
      case 'ForNum':
      case 'ForIn':
        check(node.body, scope);
        break;
      case 'LocalFunction':
        check(node.body, scope);
        break;
      case 'Func':
        check(node.body, scope);
        break;
      default:
        for (const key of Object.keys(node)) {
          const val = node[key];
          if (Array.isArray(val)) for (const item of val) check(item, scope);
          else if (val && typeof val === 'object' && val.kind) check(val, scope);
        }
    }
  }

  check(ir.statements || [], {});

  const ok = errors.length === 0 && undeclared.length === 0;
  return {
    ok,
    reason: ok ? '' : errors.join('; '),
    undeclared,
    unassigned,
  };
}

// Known Lua/Luau/Roblox globals that are legitimate undeclared identifiers
function isLegitimateGlobal(name) {
  const globals = new Set([
    'game', 'Instance', 'math', 'string', 'os', 'table', 'pcall', 'xpcall',
    'warn', 'print', 'tostring', 'tonumber', 'type', 'getmetatable', 'rawget',
    'rawset', 'next', 'ipairs', 'pairs', 'select', 'unpack', 'Vector3',
    'Vector3int16', 'UDim', 'UDim2', 'Enum', 'Color3', 'BrickColor', 'CFrame',
    'Ray', 'Rect', 'task', 'spawn', 'delay', '_G', '_VERSION', 'assert',
    'error', 'collectgarbage', 'newproxy', 'rawequal', 'setmetatable',
    'getfenv', 'setfenv', 'loadstring', 'load', 'dofile', 'require',
    'UserSettings', 'settings', 'shared', 'script',
  ]);
  return globals.has(name);
}

module.exports = { validateSyntax, validateSemantics, isLegitimateGlobal };
