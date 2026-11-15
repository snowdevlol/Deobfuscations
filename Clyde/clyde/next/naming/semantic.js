// Clyde Next — Evidence-based semantic naming engine.
// Infers meaningful identifiers from usage evidence, not guessing.
// Uses confidence levels: high, medium, low.
// Never hardcodes sample-specific names; keeps uncertain names unchanged.

'use strict';

const { isName, isCall, isMethod, isIndex, isLocal, isLocalFunction } = require('../ir/nodes.js');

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
};

// Analyze a scope and produce a rename map: bindingId → { candidate, confidence, evidence }
function analyzeScopeNames(statements, parentParams = [], parentUpvalues = []) {
  const used = collectUsed(statements);
  const writes = collectWrites(statements);
  const map = new Map();
  const taken = new Set(used);
  const protectedNames = new Set([...parentParams, ...parentUpvalues]);

  // Game:GetService("X") → xService
  function scanGetService(statements) {
    const found = new Map();
    function scan(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) scan(n); return; }
      if (node.kind === 'Call' && node.f && node.f.kind === 'Method') {
        const obj = node.f.o;
        const method = node.f.name;
        const args = node.f.args || [];
        if (obj && obj.kind === 'Name' && obj.n === 'game' && method === 'GetService' &&
            args.length === 1 && args[0] && args[0].kind === 'Str') {
          const service = args[0].value;
          if (SERVICE_NAMES[service]) {
            // The call result is assigned somewhere — we need to find the target
            // This is simplified; in practice we'd track the assignment target
            found.set(service, SERVICE_NAMES[service]);
          }
        }
      }
      for (const key of Object.keys(node)) {
        const val = node[key];
        if (Array.isArray(val)) for (const item of val) scan(item);
        else if (val && typeof val === 'object' && val.kind) scan(val);
      }
    }
    scan(statements);
    return found;
  }

  const serviceNames = scanGetService(statements);

  // Build rename map for generated names (v\d+, t\d+, p\d+)
  function offer(binding, candidate, confidence, evidence) {
    if (!candidate || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(candidate)) return;
    if (taken.has(candidate)) return;
    if (protectedNames.has(candidate)) return;
    if (map.has(binding.id)) return;
    taken.add(candidate);
    map.set(binding.id, { candidate, confidence, evidence: evidence || [] });
  }

  // Walk bindings and offer names based on evidence
  function scanBindings(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) scanBindings(n); return; }

    // Check for service assignments: local x = game:GetService("Players")
    if (node.kind === 'Local' && node.values && node.values.length === 1) {
      const val = node.values[0];
      if (val && val.kind === 'Call' && val.f && val.f.kind === 'Method') {
        const obj = val.f.o;
        const method = val.f.name;
        const args = val.f.args || [];
        if (obj && obj.kind === 'Name' && obj.n === 'game' && method === 'GetService' &&
            args.length === 1 && args[0] && args[0].kind === 'Str') {
          const service = args[0].value;
          const candidate = SERVICE_NAMES[service] || serviceToName(service);
          for (const name of node.names) {
            const b = findBindingByName(name);
            if (b && /^[vtp]\d+$/.test(b.name)) {
              offer(b, candidate, 'high', [`game:GetService("${service}")`]);
            }
          }
        }
      }
    }

    // Check for table field access patterns: obj.Health, obj.Position, etc.
    // These suggest the object is a character, player, etc.
    // (Implementation would track field access patterns on specific bindings)

    for (const key of Object.keys(node)) {
      const val = node[key];
      if (Array.isArray(val)) for (const item of val) scanBindings(item);
      else if (val && typeof val === 'object' && val.kind) scanBindings(val);
    }
  }

  scanBindings(statements);

  return { map, taken };
}

function collectUsed(statements) {
  const used = new Set();
  function scan(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) scan(n); return; }
    if (node.kind === 'Name') used.add(node.n);
    if (node.kind === 'Local') for (const n of node.names) used.add(n);
    if (node.kind === 'LocalFunction') used.add(node.name);
    if (node.params) for (const n of node.params) used.add(n);
    if (node.var) used.add(node.var);
    if (node.vars) for (const n of node.vars) used.add(n);
    for (const v of Object.values(node)) if (v && typeof v === 'object') scan(v);
  }
  scan(statements);
  return used;
}

function collectWrites(statements) {
  const writes = new Map();
  function scan(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) scan(n); return; }
    if (node.kind === 'Local') {
      for (const n of node.names) writes.set(n, (writes.get(n) || 0) + 1);
    }
    if (node.kind === 'Assign') {
      for (const t of node.targets || []) {
        if (t && t.kind === 'Name') writes.set(t.n, (writes.get(t.n) || 0) + 1);
      }
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') scan(v);
  }
  scan(statements);
  return writes;
}

function serviceToName(service) {
  const mapped = SERVICE_NAMES[service];
  if (mapped) return mapped;
  const base = service.endsWith('Service') ? service : service + 'Service';
  return base[0].toLowerCase() + base.slice(1);
}

function findBindingByName(name) {
  // Placeholder — in practice this would look up bindings from scope analysis
  return { name, id: 'binding-' + name };
}

// Apply rename map to IR
function applyNames(ir, renameMap) {
  function walk(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(walk);
    if (node.kind === 'Name' && node.binding && renameMap.has(node.binding.id)) {
      const info = renameMap.get(node.binding.id);
      return { ...node, n: info.candidate };
    }
    for (const key of Object.keys(node)) {
      const val = node[key];
      if (Array.isArray(val)) node[key] = val.map(walk);
      else if (val && typeof val === 'object' && val.kind) node[key] = walk(val);
    }
    return node;
  }
  return walk(ir);
}

// Public API: analyze and apply semantic names
function semanticName(ir, scopeInfo, dataflow) {
  const { map, taken } = analyzeScopeNames(ir.statements || []);
  const renamed = applyNames(ir, map);
  return {
    map,
    taken,
    renamed,
    count: map.size,
    byConfidence: {
      high: [...map.values()].filter(v => v.confidence === 'high').length,
      medium: [...map.values()].filter(v => v.confidence === 'medium').length,
      low: [...map.values()].filter(v => v.confidence === 'low').length,
    },
  };
}

module.exports = { semanticName, analyzeScopeNames, applyNames, serviceToName };
