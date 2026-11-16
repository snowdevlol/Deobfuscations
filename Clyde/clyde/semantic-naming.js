'use strict';

// Semantic variable naming engine for Clyde's structured AST.
//
// Infers meaningful identifiers from usage evidence rather than guessing.
// Uses a confidence-based system:
//   - High confidence: multiple independent clues or strong patterns
//     (e.g. game:GetService("Players") => playersService)
//   - Medium confidence: single strong clue with no ambiguity
//   - Low confidence: retain the original generated identifier
//
// All naming decisions are scope-aware: nested function bodies are named
// independently, and no name may collide with an existing identifier in
// its scope or shadow a parameter/upvalue.

const { isIdent } = require('./luaemit.js');
const { nameCensus } = require('./resugar.js');

const CONFIDENCE = { HIGH: 'high', MEDIUM: 'medium', LOW: 'low' };

// Known Roblox services and their canonical camelCase names.
const SERVICE_NAMES = {
  Players: 'playersService',
  RunService: 'runService',
  TweenService: 'tweenService',
  UserInputService: 'userInputService',
  ReplicatedStorage: 'replicatedStorageService',
  HttpService: 'httpService',
  Lighting: 'lightingService',
  Workspace: 'workspaceService',
  CollectionService: 'collectionService',
  StarterGui: 'starterGuiService',
  ContextActionService: 'contextActionService',
  MarketplaceService: 'marketplaceService',
  Debris: 'debrisService',
  SoundService: 'soundService',
  GuiService: 'guiService',
  Selection: 'selectionService',
};

// Camel-case a service name: "Players" => "playersService".
function serviceToName(service) {
  const mapped = SERVICE_NAMES[service];
  if (mapped) return mapped;
  const base = service.endsWith('Service') ? service : service + 'Service';
  return base[0].toLowerCase() + base.slice(1);
}

// Check whether a name collides with any identifier already in use.
function collides(name, used) {
  return used.has(name);
}

// Collect all identifiers currently in use within a statement list.
function collectUsed(list) {
  const used = new Set();
  const scan = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) scan(n); return; }
    if (node.k === 'name') used.add(node.n);
    if (node.k === 'local') for (const n of node.names) used.add(n);
    if (node.k === 'localfunc') used.add(node.name);
    if (node.params) for (const n of node.params) used.add(n);
    if (node.var) used.add(node.var);
    if (node.vars) for (const n of node.vars) used.add(n);
    for (const v of Object.values(node)) if (v && typeof v === 'object') scan(v);
  };
  scan(list);
  return used;
}

// Analyze a single function body and return a rename map:
//   generatedName => { candidate, confidence, evidence }
function analyzeScope(statements, parentParams = [], parentUpvalues = []) {
  const used = collectUsed(statements);
  const writes = nameCensus(statements).writes;
  const map = new Map();
  const taken = new Set(used);

  // Track which names are parameters or upvalues (must not be renamed).
  const reserved = new Set(parentParams.concat(parentUpvalues));

  // Names bound in nested function scopes (parameters, loop vars, locals
  // inside nested functions) must not cause outer same-named locals to be
  // renamed, to avoid shadowing confusion.
  const nestedBound = collectNestedBoundNames(statements);
  for (const n of nestedBound) reserved.add(n);

  // 1. GetService evidence: local vN = game:GetService("ServiceName")
  for (const s of statements) {
    if (s.k !== 'assign' || s.targets.length !== 1 || s.targets[0].k !== 'name' ||
        s.values.length !== 1) continue;
    const name = s.targets[0].n;
    if (!/^[vt]\d+$/.test(name)) continue;
    if (reserved.has(name)) continue;
    const value = s.values[0];
    if (value.k !== 'method' || value.o.k !== 'name' || value.o.n !== 'game' ||
        value.name !== 'GetService' || value.args.length !== 1 ||
        value.args[0].k !== 'str') continue;
    const service = value.args[0].v;
    const candidate = serviceToName(service);
    if (!isIdent(candidate) || collides(candidate, taken)) continue;
    // Only rename if written once (single assignment) and not reassigned.
    if (writes.get(name) !== 1) continue;
    map.set(name, { candidate, confidence: CONFIDENCE.HIGH, evidence: 'GetService("' + service + '")' });
    taken.add(candidate);
  }

  // 2. Table role evidence: fresh table with a distinctive field set.
  for (const s of statements) {
    if (s.k !== 'local' || s.names.length !== 1 || s.values?.length !== 1) continue;
    const name = s.names[0];
    if (!/^[vt]\d+$/.test(name)) continue;
    if (reserved.has(name)) continue;
    const value = s.values[0];
    if (value.k !== 'table' || value.items.length === 0) continue;
    if (writes.get(name) !== 1) continue;
    const fieldKeys = new Set();
    for (const it of value.items) {
      if (it.key && it.key.k === 'str') fieldKeys.add(it.key.v);
    }
    for (const role of TABLE_ROLES) {
      let matchCount = 0;
      for (const f of role.fields) if (fieldKeys.has(f)) matchCount++;
      // Require at least half the signature fields to match, and at least 2.
      if (matchCount >= 2 && matchCount >= role.fields.size / 2) {
        const candidate = role.name;
        if (!isIdent(candidate) || collides(candidate, taken)) continue;
        const conf = role.confidence;
        map.set(name, { candidate, confidence: conf, evidence: 'table role: ' + [...role.fields].join(',') });
        taken.add(candidate);
        break;
      }
    }
  }

  // 3. Function evidence: a vNN assigned a function that is called like a
  //    known API or has a distinctive body pattern.
  for (const s of statements) {
    let name, func;
    if (s.k === 'assign' && s.targets.length === 1 && s.targets[0].k === 'name' &&
        s.values.length === 1 && s.values[0].k === 'func') {
      name = s.targets[0].n;
      func = s.values[0];
    } else if (s.k === 'localfunc') {
      name = s.name;
      func = { params: s.params || [], body: s.body || [], isVararg: s.isVararg };
    } else {
      continue;
    }
    if (!/^[vt]\d+$/.test(name)) continue;
    if (reserved.has(name)) continue;
    if (writes.get(name) !== 1) continue;
    const candidate = inferFunctionName(name, func, statements);
    if (candidate && !collides(candidate, taken)) {
      map.set(name, { candidate, confidence: CONFIDENCE.MEDIUM, evidence: candidate });
      taken.add(candidate);
    }
  }

  return { map, taken };
}

// Infer a semantic name for a function from its body and usage context.
// Returns a candidate name or null.
function inferFunctionName(name, func, statements) {
  const body = func.body || [];
  const params = func.params || [];
  const isVararg = func.isVararg;

  // Look at the first few statements in the body for strong clues.
  const firstStmt = body[0];

  // Event connection callback pattern: <something>.Connect(function(...)
  // or :Connect(function(player, ...)
  if (params.length >= 1) {
    const p0 = params[0];
    // If the first param is used as a player/character argument, name accordingly.
    const paramUses = countNameUsesInBody(body, p0);
    if (paramUses > 0) {
      // Check if the function is a getter returning a property.
      const last = body[body.length - 1];
      if (last && last.k === 'return' && last.values && last.values.length === 1 &&
          last.values[0].k === 'index' && last.values[0].o.k === 'name' &&
          last.values[0].o.n === p0) {
        const prop = last.values[0].i.k === 'str' ? last.values[0].i.v : null;
        if (prop === 'Character') return 'getCharacter';
        if (prop === 'Name') return 'getName';
        if (prop === 'Health') return 'getHealth';
        if (prop === 'Parent') return 'getParent';
      }
    }
  }

  // Check if function creates an instance (Instance.new call early in body).
  for (const s of body.slice(0, 3)) {
    if (s.k === 'assign' && s.values.length === 1 &&
        s.values[0].k === 'call' && s.values[0].f.k === 'index' &&
        s.values[0].f.o.k === 'name' && s.values[0].f.o.n === 'Instance' &&
        s.values[0].f.i.k === 'str' && s.values[0].f.i.v === 'new') {
      return 'createInstance';
    }
  }

  // Check if function destroys something.
  for (const s of body) {
    if (s.k === 'callstat' && s.call.k === 'method' && s.call.name === 'Destroy') {
      return 'destroy';
    }
    if (s.k === 'callstat' && s.call.k === 'method' && s.call.name === 'Disconnect') {
      return 'disconnect';
    }
  }

  // Check if function connects an event.
  for (const s of body) {
    if (s.k === 'callstat' && s.call.k === 'method' && s.call.name === 'Connect') {
      return 'onConnect';
    }
  }

  // Do not infer "main" for vararg functions - too many false positives.
// Only rename functions with strong behavioral evidence.
  return null;
}

// Count how many times a name is used in a function body (rough heuristic).
function countNameUsesInBody(body, name) {
  let count = 0;
  const scan = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) scan(n); return; }
    if (node.k === 'name' && node.n === name) count++;
    for (const v of Object.values(node)) if (v && typeof v === 'object') scan(v);
  };
  scan(body);
  return count;
}

// Rename identifiers in a statement list according to a rename map.
// Does not recurse into nested function bodies; callers handle those.
function applyScopeRename(list, renameMap) {
  const R = (n) => (renameMap.has(n) ? renameMap.get(n).candidate : n);
  const rx = (e) => {
    if (!e || typeof e !== 'object') return e;
    switch (e.k) {
      case 'name': return renameMap.has(e.n) ? Object.assign({}, e, { n: renameMap.get(e.n).candidate }) : e;
      case 'bin': return Object.assign({}, e, { a: rx(e.a), b: rx(e.b) });
      case 'un': return Object.assign({}, e, { a: rx(e.a) });
      case 'paren': return Object.assign({}, e, { e: rx(e.e) });
      case 'index': return Object.assign({}, e, { o: rx(e.o), i: rx(e.i) });
      case 'call': return Object.assign({}, e, { f: rx(e.f), args: e.args.map(rx) });
      case 'method': return Object.assign({}, e, { o: rx(e.o), args: e.args.map(rx) });
      case 'table': return Object.assign({}, e, {
        items: e.items.map(it => ({ key: it.key ? rx(it.key) : null, value: rx(it.value) })),
      });
      case 'func': return Object.assign({}, e, {
        params: (e.params || []).slice(),
        body: e.body || [],
      });
      default: return e;
    }
  };
  return list.map((s) => {
    switch (s.k) {
      case 'local': return Object.assign({}, s, { names: s.names.map(R), values: (s.values || []).map(rx) });
      case 'assign': return Object.assign({}, s, { targets: s.targets.map(rx), values: (s.values || []).map(rx) });
      case 'callstat': return Object.assign({}, s, { call: rx(s.call) });
      case 'return': return Object.assign({}, s, { values: (s.values || []).map(rx) });
      case 'close': case 'iterprep': return Object.assign({}, s, { names: (s.names || []).map(R) });
      case 'while': return Object.assign({}, s, { cond: rx(s.cond), body: s.body });
      case 'repeat': return Object.assign({}, s, { body: s.body, cond: rx(s.cond) });
      case 'do': return Object.assign({}, s, { body: s.body });
      case 'fornum': return Object.assign({}, s, {
        var: R(s.var), start: rx(s.start), limit: rx(s.limit), step: rx(s.step), body: s.body });
      case 'forin': return Object.assign({}, s, {
        vars: s.vars.map(R), iters: (s.iters || []).map(rx), body: s.body });
      case 'localfunc': return Object.assign({}, s, { name: R(s.name), body: s.body });
      case 'if': return Object.assign({}, s, {
        clauses: s.clauses.map(c => Object.assign({}, c, { cond: rx(c.cond), body: c.body })),
        orelse: s.orelse });
      default: return s;
    }
  });
}

// Rename locals within a single function body using evidence-based naming.
// Recursively processes nested function bodies with their own scope.
function renameScope(statements, parentParams = [], parentUpvalues = []) {
  // First pass: analyze this scope.
  const { map } = analyzeScope(statements, parentParams, parentUpvalues);

  // Collect parameter names for nested function context.
  const scanDecls = (list, params, upvalues) => {
    for (const s of list) {
      if (s.k === 'localfunc') params.push(...(s.params || []));
      if (s.k === 'func') params.push(...(s.params || []));
      if (s.k === 'if') {
        for (const c of s.clauses) scanDecls(c.body, params, upvalues);
        if (s.orelse) scanDecls(s.orelse, params, upvalues);
      } else if (s.k === 'do' || s.k === 'while' || s.k === 'repeat' ||
                 s.k === 'fornum' || s.k === 'forin') {
        scanDecls(s.body, params, upvalues);
      }
    }
  };
  const myParams = [];
  scanDecls(statements, myParams, []);

  // Apply renames to this scope (excluding nested function internals).
  const renamed = applyScopeRename(statements, map);

  // Recursively rename nested function bodies.
  return renameNested(renamed, map, myParams, parentUpvalues);
}

// Apply a rename map to expression positions (references) only, not to
// declaration positions. Used to propagate outer-scope renames into nested
// function bodies before those bodies are independently analyzed.
function applyExprRename(list, renameMap) {
  const R = (n) => (renameMap.has(n) ? renameMap.get(n).candidate : n);
  const rx = (e) => {
    if (!e || typeof e !== 'object') return e;
    switch (e.k) {
      case 'name': return renameMap.has(e.n) ? Object.assign({}, e, { n: renameMap.get(e.n).candidate }) : e;
      case 'bin': return Object.assign({}, e, { a: rx(e.a), b: rx(e.b) });
      case 'un': return Object.assign({}, e, { a: rx(e.a) });
      case 'paren': return Object.assign({}, e, { e: rx(e.e) });
      case 'index': return Object.assign({}, e, { o: rx(e.o), i: rx(e.i) });
      case 'call': return Object.assign({}, e, { f: rx(e.f), args: e.args.map(rx) });
      case 'method': return Object.assign({}, e, { o: rx(e.o), args: e.args.map(rx) });
      case 'table': return Object.assign({}, e, {
        items: e.items.map(it => ({ key: it.key ? rx(it.key) : null, value: rx(it.value) })),
      });
      // Outer references must also be rewritten inside nested function
      // literals: those bodies are analyzed as their own scopes afterwards, but
      // a free name referring to an enclosing local has to follow that local's
      // new name. The literal's own parameters shadow the map entry.
      case 'func': {
        const shadowed = new Set(e.params || []);
        const inner = new Map([...renameMap].filter(([k]) => !shadowed.has(k)));
        return Object.assign({}, e, { body: applyExprRename(e.body || [], inner) });
      }
      default: return e;
    }
  };
  return list.map((s) => {
    switch (s.k) {
      case 'local': return Object.assign({}, s, { values: (s.values || []).map(rx) });
      case 'assign': return Object.assign({}, s, {
        targets: s.targets.map(t => t.k === 'index' ? rx(t) : t),
        values: (s.values || []).map(rx),
      });
      case 'callstat': return Object.assign({}, s, { call: rx(s.call) });
      case 'return': return Object.assign({}, s, { values: (s.values || []).map(rx) });
      case 'close': case 'iterprep': return Object.assign({}, s, {});
      case 'while': return Object.assign({}, s, { cond: rx(s.cond), body: s.body });
      case 'repeat': return Object.assign({}, s, { body: s.body, cond: rx(s.cond) });
      case 'do': return Object.assign({}, s, { body: s.body });
      case 'fornum': return Object.assign({}, s, {
        start: rx(s.start), limit: rx(s.limit), step: rx(s.step), body: s.body });
      case 'forin': return Object.assign({}, s, {
        iters: (s.iters || []).map(rx), body: s.body });
      // A local function's body is a nested scope, but free names in it may
      // still refer to the enclosing local being renamed, so rewrite through.
      // Its own parameters shadow the map entries.
      case 'localfunc': {
        const shadowed = new Set([...(s.params || []), s.name]);
        const inner = new Map([...renameMap].filter(([k]) => !shadowed.has(k)));
        return Object.assign({}, s, { body: applyExprRename(s.body || [], inner) });
      }
      case 'if': return Object.assign({}, s, {
        clauses: s.clauses.map(c => Object.assign({}, c, { cond: rx(c.cond), body: c.body })),
        orelse: s.orelse });
      default: return s;
    }
  });
}

// Rename every reference inside an expression, descending into function
// literals found anywhere in it (table fields, call arguments, ...). Each such
// literal is a scope of its own: outer references are rewritten first, then the
// body is analyzed independently so it gets meaningful names of its own.
function renameExprDeep(e, parentMap, parentParams, parentUpvalues) {
  const outerCtx = [...parentParams, ...parentUpvalues];
  const rx = (x) => renameExprDeep(x, parentMap, parentParams, parentUpvalues);
  if (!x_ok(e)) return e;
  switch (e.k) {
    case 'name':
      return parentMap.has(e.n) ? Object.assign({}, e, { n: parentMap.get(e.n).candidate }) : e;
    case 'bin': return Object.assign({}, e, { a: rx(e.a), b: rx(e.b) });
    case 'un': return Object.assign({}, e, { a: rx(e.a) });
    case 'paren': return Object.assign({}, e, { e: rx(e.e) });
    case 'index': return Object.assign({}, e, { o: rx(e.o), i: rx(e.i) });
    case 'call': return Object.assign({}, e, { f: rx(e.f), args: (e.args || []).map(rx) });
    case 'method': return Object.assign({}, e, { o: rx(e.o), args: (e.args || []).map(rx) });
    case 'table': return Object.assign({}, e, {
      items: (e.items || []).map(it => ({ key: it.key ? rx(it.key) : null, value: rx(it.value) })),
    });
    case 'func': return Object.assign({}, e, {
      body: renameScope(applyExprRename(e.body || [], parentMap), e.params || [], outerCtx),
    });
    default: return e;
  }
}
function x_ok(e) { return e && typeof e === 'object' && typeof e.k === 'string'; }

// Recursively rename nested function bodies.
function renameNested(list, parentMap, parentParams, parentUpvalues) {
  return list.map((s) => {
    if (s.k === 'localfunc') {
      const params = s.params || [];
      const outerCtx = [...parentParams, ...parentUpvalues];
      // Apply outer scope renames to references in the body, then analyze
      // the nested scope independently for its own naming.
      const bodyWithOuterRenames = applyExprRename(s.body || [], parentMap);
      const renamedBody = renameScope(bodyWithOuterRenames, params, outerCtx);
      return Object.assign({}, s, {
        name: parentMap.has(s.name) ? parentMap.get(s.name).candidate : s.name,
        body: renamedBody,
      });
    }
    if (s.k === 'func') {
      const params = s.params || [];
      const bodyWithOuterRenames = applyExprRename(s.body || [], parentMap);
      const renamedBody = renameScope(bodyWithOuterRenames, params, parentUpvalues);
      return Object.assign({}, s, { body: renamedBody });
    }
    // `local f = function(...) ... end` (and `local a, f = 1, function ... end`)
    // introduces a nested scope exactly like `localfunc` does. Without this case
    // the body kept the original generated names while the enclosing scope was
    // renamed, so a reference such as `(v0 or nil):GetPlayers()` was left behind
    // after `v0` became `playersService` -- an undeclared global in the output.
    if (s.k === 'local' && (s.values || []).some(v => v && v.k === 'func')) {
      const params = [];
      for (const v of s.values || []) if (v && v.k === 'func') params.push(...(v.params || []));
      return Object.assign({}, s, {
        values: (s.values || []).map(v => (v && v.k === 'func'
          ? Object.assign({}, v, { body: renameScope(applyExprRename(v.body || [], parentMap), v.params || [], parentUpvalues) })
          : renameExprDeep(v, parentMap, parentParams, parentUpvalues))),
      });
    }
    if (s.k === 'if') {
      return Object.assign({}, s, {
        clauses: s.clauses.map(c => Object.assign({}, c, {
          cond: renameExprDeep(c.cond, parentMap, parentParams, parentUpvalues),
          body: renameNested(c.body || [], parentMap, parentParams, parentUpvalues),
        })),
        orelse: s.orelse ? renameNested(s.orelse, parentMap, parentParams, parentUpvalues) : null,
      });
    }
    if (s.k === 'do' || s.k === 'while' || s.k === 'repeat' || s.k === 'fornum' || s.k === 'forin') {
      const bodyWithOuter = applyExprRename(s.body || [], parentMap);
      return Object.assign({}, s, {
        body: renameNested(bodyWithOuter, parentMap, parentParams, parentUpvalues),
      });
    }
    // Top-level function assignments: v242 = function(...) ... end
    // These are not localfunc, so their bodies need parent scope renames too.
    if (s.k === 'assign' && s.values?.length === 1 && s.values[0].k === 'func') {
      const params = s.values[0].params || [];
      const bodyWithOuter = applyExprRename(s.values[0].body || [], parentMap);
      const renamedBody = renameScope(bodyWithOuter, params, parentUpvalues);
      return Object.assign({}, s, {
        values: [Object.assign({}, s.values[0], { body: renamedBody })],
      });
    }
    return s;
  });
}

// Collect names bound inside nested function scopes within `list`.
// These names shadow any outer same-named locals, so outer locals with
// the same names must not be renamed.
function collectNestedBoundNames(list) {
  const bound = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    // Function parameters are bound in the nested scope.
    if (node.params) for (const p of node.params) bound.add(p);
    // Do not recurse into function bodies - their own nested scopes are
    // handled by recursive renameScope calls, not by this collection.
    if (node.k === 'func' || node.k === 'localfunc') return;
    // Recurse into other containers.
    for (const v of Object.values(node)) {
      if (v && typeof v === 'object') walk(v);
    }
  };
  walk(list);
  return bound;
}

// Public API: rename all locals in a program body using semantic evidence.
function semanticRename(statements, capturedNames = new Set()) {
  // Captured generated locals can be referenced in callbacks nested inside
  // arbitrary expressions. Never rename them without complete scope-aware
  // traversal; the independent lexical restorer can safely rename them later.
  return renameScope(statements, [], [...capturedNames]);
}

// Table field signatures that strongly suggest a semantic role.
const TABLE_ROLES = [
  { fields: new Set(['Enabled', 'Debug', 'UpdateRate', 'MaxDistance']), name: 'settings', confidence: CONFIDENCE.HIGH },
  { fields: new Set(['Initialized', 'Connections', 'Objects', 'Cache']), name: 'system', confidence: CONFIDENCE.HIGH },
  { fields: new Set(['Updates', 'Events', 'PlayersDetected', 'StartTime']), name: 'statistics', confidence: CONFIDENCE.HIGH },
  { fields: new Set(['Name', 'DisplayName', 'UserId', 'Character', 'Humanoid', 'RootPart', 'Health', 'MaxHealth', 'Position', 'IsAlive']), name: 'playerData', confidence: CONFIDENCE.HIGH },
  { fields: new Set(['Parts', 'Models', 'Folders', 'Other']), name: 'workspaceStats', confidence: CONFIDENCE.MEDIUM },
  { fields: new Set(['Session', 'Player', 'UserId', 'Timestamp', 'Runtime', 'Events', 'Updates', 'Workspace']), name: 'sessionReport', confidence: CONFIDENCE.HIGH },
  { fields: new Set(['Gui', 'Main', 'Refresh']), name: 'interface', confidence: CONFIDENCE.MEDIUM },
  { fields: new Set(['Color', 'Thickness', 'Transparency']), name: 'strokeConfig', confidence: CONFIDENCE.MEDIUM },
  { fields: new Set(['BackgroundTransparency', 'Text', 'TextColor3', 'TextSize', 'Font', 'Size', 'Position', 'TextXAlignment']), name: 'labelConfig', confidence: CONFIDENCE.MEDIUM },
  { fields: new Set(['BackgroundColor3', 'Text', 'TextColor3', 'TextSize', 'TextFont', 'AutoButtonColor', 'Size']), name: 'buttonConfig', confidence: CONFIDENCE.MEDIUM },
];

module.exports = {
  CONFIDENCE,
  serviceToName,
  analyzeScope,
  applyScopeRename,
  renameScope,
  semanticRename,
  collectUsed,
  TABLE_ROLES,
  inferFunctionName,
};
