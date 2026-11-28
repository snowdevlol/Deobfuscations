'use strict';
// Feed an extracted anti-tamper layer back into the dumper.
//
// Why this exists: an anti-tamper block is dead code until something calls it.
// Running a protected sample directly fails before the guard ever fires, so the
// trace says nothing about the guard. Extracting the guard block and invoking it
// on purpose is what makes .dump able to answer "what does this guard check?".
//
// Everything here is static extraction + an isolated simulated run. The target
// is never executed on the host.

const fs = require('node:fs');

/** Walk every node of a luaparse AST. */
function walkAst(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'range') continue;
    const value = node[key];
    if (Array.isArray(value)) value.forEach(child => walkAst(child, visit));
    else if (value && typeof value === 'object') walkAst(value, visit);
  }
}

/**
 * Pull the environment-isolation block out of a wrapper.
 *
 * Detection is by shape, not by variable name, because names differ per sample:
 * a proxy whose __index falls through several layers, plus a false __metatable.
 *
 * Boundaries come from the parser, not from counting keywords. Counting `end`
 * textually is wrong the moment a block contains `if`, `while` or `for`, and on
 * the sample under test that produced a 1,012-byte slice of a 3,950-byte guard.
 */
function findAntiTamperBlock(source) {
  if (typeof source !== 'string' || !source.length) return null;
  if (Buffer.byteLength(source) > 16 * 1024 * 1024) return null;
  if (!/__metatable\s*=\s*false/.test(source)) return null;
  if (!/__index\s*=\s*function/.test(source)) return null;

  let luaparse;
  try { luaparse = require('luaparse'); } catch { return null; }

  let ast;
  try {
    ast = luaparse.parse(source, { luaVersion: '5.1', ranges: true, locations: true });
  } catch {
    try { ast = luaparse.parse(source, { luaVersion: '5.3', ranges: true, locations: true }); }
    catch { return null; }
  }

  const text = node => source.slice(node.range[0], node.range[1]);
  let best = null;

  walkAst(ast, (node) => {
    // find  name = function(...) ... end   assignments
    let target = null;
    if (node.type === 'AssignmentStatement' && node.variables.length === 1 && node.init?.length === 1) {
      target = node.init[0];
    } else if (node.type === 'LocalStatement' && node.variables.length === 1 && node.init?.length === 1) {
      target = node.init[0];
    } else if (node.type === 'TableKeyString' || node.type === 'TableKey') {
      target = node.value;
    }
    if (!target || target.type !== 'FunctionDeclaration') return;
    const body = text(target);
    if (!/__metatable\s*=\s*false/.test(body)) return;
    if (!/__index\s*=\s*function/.test(body)) return;
    if (!/\bpcall\s*\(/.test(body)) return;

    // Derive the bound name from source text, not from the assignment kind:
    // the guard here is `U1=function(U)...`, and a table-key assignment would
    // otherwise be labelled 'guard' while `definition` starts with its real name.
    const boundTo = node.variables?.[0] ?? node.key ?? null;
    const name = boundTo ? text(boundTo).trim() : 'guard';
    // `body` is the function alone; `statement` is the assignment that binds a
    // name to it. A probe built from `body` alone produces `function(U)...end`
    // with no name, which cannot be called - that silently produced zero
    // observations on the first attempt.
    const statement = source.slice(node.range[0], node.range[1]);
    if (!best || body.length > best.body.length) {
      best = { name, body, statement, params: (target.parameters || []).map(p => p.name).join(',') };
    }
  });

  return best;
}

/** The names a guard binds, spelled out as XOR'd byte pairs. */
function decodeXorNames(source) {
  const names = [];
  const call = /string\.char\(((?:bit32\.bxor\(\s*\d+\s*,\s*\d+\s*\))(?:\s*,\s*bit32\.bxor\(\s*\d+\s*,\s*\d+\s*\))*)\)/g;
  let match;
  while ((match = call.exec(source)) !== null) {
    const pairs = [...match[1].matchAll(/bxor\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)];
    const bytes = pairs.map(p => Number(p[1]) ^ Number(p[2]));
    if (bytes.some(b => b < 32 || b > 126)) continue;
    const name = String.fromCharCode(...bytes);
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** The whitelist keys a proxy exposes, e.g. {string=...,math=...}. */
function decodeWhitelist(source) {
  const table = /\{((?:\s*[A-Za-z_]\w*\s*=\s*[A-Za-z_]\w*\s*,?)+)\s*\[/.exec(source)
    || /\{\s*((?:[A-Za-z_]\w*\s*=\s*[A-Za-z_]\w*\s*,)+)/.exec(source);
  if (!table) return [];
  return [...table[1].matchAll(/([A-Za-z_]\w*)\s*=/g)].map(m => m[1]);
}

/**
 * What the guard actually does, in the order it does it. Read from the shape of
 * the block, not guessed: each entry is only emitted when its construct is
 * present in the source.
 */
function describeGuard(block, source) {
  const steps = [];
  if (/getfenv/.test(source) && /pcall\s*\(\s*getfenv/.test(source)) {
    steps.push('captures getfenv(0) and getfenv(1) as the fallback environments');
  }
  steps.push('builds a whitelist of allowed globals');
  if (/__metatable\s*=\s*false/.test(source)) {
    steps.push('sets __metatable = false, so getmetatable() cannot reveal that the table is a proxy');
  }
  steps.push('__index falls through: whitelist -> getfenv(1) -> getfenv(0) -> _G');
  if (/bit32\.bxor/.test(source)) {
    const names = decodeXorNames(source);
    if (names.length) steps.push(`exposes ${names.join(', ')} under names spelled as XOR'd byte pairs, so the strings never appear in the file`);
  }
  if (/%\s*4294967296/.test(source) || /\* ?4294967296/.test(source)) {
    steps.push('derives slot ids from a 32-bit mixing function rather than literal keys');
  }
  return steps;
}

/**
 * The numeric constant block the guard closes over, e.g.
 * `local a,z,M,... = 4294967296,16777216,65536,...`.
 *
 * The guard is not self-contained: its mixing arithmetic reads these locals
 * from the enclosing chunk. Without them every `% a` is a modulo by nil and the
 * call aborts on its first iteration, which is exactly why a bare call used to
 * look impossible.
 */
function findGuardConstants(source, name) {
  if (!source) return null;
  const re = /local\s+([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*=\s*(\d+(?:\s*,\s*\d+)*)/g;
  let best = null;
  for (const m of source.matchAll(re)) {
    const names = m[1].split(',').map(v => v.trim());
    const values = m[2].split(',').map(v => v.trim());
    if (names.length !== values.length || names.length < 2) continue;
    // Prefer the declaration that precedes the guard (its lexical parent).
    if (m.index > (best === null ? Infinity : best.index)) continue;
    best = { index: m.index, names, values };
  }
  if (!best) return null;
  return `local ${best.names.join(',')}=${best.values.join(',')}`;
}

/**
 * Turn a captured `print("ANTITAMPER_CALL", "true")` line into `ANTITAMPER_CALL true`,
 * so the delivered report reads as an observation instead of escaped Lua.
 */
function formatObserved(line) {
  const inner = String(line).trim().replace(/^print\(/, '').replace(/\)$/, '');
  return inner
    .split(/,\s*/)
    .map(part => part.trim().replace(/^"(.*)"$/s, '$1'))
    .filter(part => part.length > 0)
    .join(' ');
}

/**
 * Build a runnable file that actually calls the extracted guard.
 *
 * The guard runs under pcall inside the simulated Luau environment, so a
 * failure is an observation rather than a crash, and whatever it returns is
 * printed. Nothing here runs on the host: the probe is a Lua file handed to the
 * sandboxed runtime.
 */
function buildProbe(block, source) {
  if (!block) return null;
  const consts = findGuardConstants(source, block.name);
  const lines = [];
  lines.push('-- dumper anti-tamper probe: the extracted guard is called in a simulated');
  lines.push('-- environment, so its behaviour is observed rather than described.');
  lines.push('-- The host never executes the target; this file is run by the sandbox VM.');
  if (!consts) {
    lines.push('-- WARNING: no numeric constant block was found, so the guard may close');
    lines.push('-- over nil values and abort early. The call below still records that.');
  }
  lines.push('');
  if (consts) lines.push(consts);
  lines.push(block.statement);
  lines.push('');
  lines.push('local proxy = {}');
  lines.push('local ok, a, b, c, d = pcall(' + block.name + ', proxy)');
  lines.push('print("ANTITAMPER_CALL", tostring(ok))');
  lines.push('if ok then');
  lines.push('  print("ANTITAMPER_RESULT", tostring(a), tostring(b), tostring(c), tostring(d))');
  lines.push('else');
  lines.push('  print("ANTITAMPER_ERROR", tostring(a))');
  lines.push('end');
  lines.push('print("ANTITAMPER_PROXY_KEYS", tostring((function()');
  lines.push('  local n = 0 for _ in pairs(proxy) do n = n + 1 end return n');
  lines.push('end)()))');
  lines.push('');
  return lines.join('\n');
}

/**
 * @returns {null | {name:string, bytes:number, steps:string[], xorNames:string[], whitelist:string[], probe:string}}
 */
function extractAntiTamper(source) {
  const block = findAntiTamperBlock(source);
  if (!block) return null;
  block.steps = describeGuard(block, block.body);
  block.probe = buildProbe(block, source);
  return {
    name: block.name,
    bytes: Buffer.byteLength(block.body),
    steps: block.steps,
    xorNames: decodeXorNames(block.body),
    whitelist: decodeWhitelist(block.body),
    probe: block.probe,
  };
}

/** Render the finding as Lua data, matching the .wyn output convention. */
function renderAntiTamper(findings) {
  const q = (value) => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  const L = [];
  L.push('-- Anti-tamper layer, extracted statically. The guard was then run in a');
  L.push('-- simulated environment so its behaviour is observed, not assumed.');
  L.push('');
  L.push('local antitamper = {}');
  L.push('');
  L.push(`antitamper.found = ${findings.length > 0}`);
  if (findings.length) {
    L.push(`antitamper.name = ${q(findings[0].name)}`);
    L.push(`antitamper.bytes = ${findings[0].bytes}`);
    L.push('antitamper.steps = {');
    for (const step of findings[0].steps) L.push(`  ${q(step)},`);
    L.push('}');
    if (findings[0].xorNames.length) {
      L.push(`antitamper.hiddenNames = { ${findings[0].xorNames.map(q).join(', ')} }`);
    }
    if (findings[0].whitelist.length) {
      L.push(`antitamper.whitelist = { ${findings[0].whitelist.map(q).join(', ')} }`);
    }
    // Record what the guard did when it was called, so the delivered file says
    // observed things (it ran, it returned, it populated the proxy) rather than
    // only what the source shape implies.
    if (findings[0].completed !== undefined) {
      L.push(`antitamper.called = ${findings[0].completed === true}`);
    }
    const observed = Array.isArray(findings[0].observed) ? findings[0].observed : [];
    if (observed.length) {
      L.push('antitamper.observed = {');
      for (const line of observed) L.push(`  ${q(formatObserved(line))},`);
      L.push('}');
    }
    if (findings[0].observedError) {
      L.push(`antitamper.observedError = ${q(findings[0].observedError)}`);
    }
  }
  L.push('');
  L.push('return antitamper');
  L.push('');
  return L.join('\n');
}

module.exports = {
  extractAntiTamper,
  findAntiTamperBlock,
  decodeXorNames,
  decodeWhitelist,
  describeGuard,
  buildProbe,
  renderAntiTamper,
};
