'use strict';

// Narrow static evidence only: do not execute a loader, guess a URL from
// nearby text, or assume that an arbitrary integer is a Roblox PlaceId.
const luaparse = require('luaparse');
const { parseSafeUrl } = require('./download');

function placeId(condition) {
  if (condition?.type !== 'BinaryExpression' || condition.operator !== '==') return null;
  for (const [member, value] of [[condition.left, condition.right], [condition.right, condition.left]]) {
    if (member?.type !== 'MemberExpression' || member.indexer !== '.' || member.base?.type !== 'Identifier' ||
        member.base.name !== 'game' || member.identifier?.name !== 'PlaceId') continue;
    if (value?.type === 'NumericLiteral' && Number.isSafeInteger(value.value) && value.value > 0) return String(value.value);
  }
  return null;
}

function httpUrl(call) {
  if (call?.type !== 'CallExpression' || call.arguments?.length !== 1) return null;
  const fn = call.base;
  if (fn?.type !== 'MemberExpression' || fn.indexer !== ':' || fn.base?.type !== 'Identifier' ||
      fn.base.name !== 'game' || !['HttpGet', 'HttpGetAsync'].includes(fn.identifier?.name)) return null;
  const arg = call.arguments[0];
  if (arg?.type !== 'StringLiteral' || typeof arg.value !== 'string') return null;
  try { return parseSafeUrl(arg.value).href; } catch { return null; }
}

function directUrl(body) {
  // Only an unconditional loadstring(game:HttpGet(literal))() in this branch.
  // Nested conditions, computed links, local shadowing and arbitrary requests
  // are not evidence that the URL is selected by this place.
  if (body.length !== 1 || body[0].type !== 'CallStatement') return null;
  const outer = body[0].expression;
  if (outer?.type !== 'CallExpression' || outer.arguments?.length !== 0) return null;
  const load = outer.base;
  if (load?.type !== 'CallExpression' || load.base?.type !== 'Identifier' || load.base.name !== 'loadstring' || load.arguments?.length !== 1) return null;
  return httpUrl(load.arguments[0]);
}

function tableLoader(body) {
  // Narrow literal-table form: a local table immediately consumed by an
  // unconditional loadstring(HttpGet(table[game.PlaceId])) call.
  if (body.length !== 2 || body[0].type !== 'LocalStatement' || body[0].variables.length !== 1 ||
      body[0].init.length !== 1 || body[0].init[0]?.type !== 'TableConstructorExpression' ||
      body[1].type !== 'CallStatement') return [];
  const name = body[0].variables[0]?.name;
  const outer = body[1].expression, load = outer?.base, http = load?.arguments?.[0];
  if (outer?.type !== 'CallExpression' || outer.arguments.length !== 0 || load?.type !== 'CallExpression' ||
      load.base?.type !== 'Identifier' || load.base.name !== 'loadstring' || load.arguments.length !== 1 ||
      http?.type !== 'CallExpression' || http.arguments.length !== 1 || http.base?.type !== 'MemberExpression' ||
      http.base.indexer !== ':' || http.base.base?.type !== 'Identifier' || http.base.base.name !== 'game' ||
      !['HttpGet','HttpGetAsync'].includes(http.base.identifier?.name)) return [];
  const lookup = http.arguments[0], index = lookup?.index;
  if (lookup?.type !== 'IndexExpression' || lookup.base?.type !== 'Identifier' || lookup.base.name !== name ||
      index?.type !== 'MemberExpression' || index.indexer !== '.' || index.base?.type !== 'Identifier' ||
      index.base.name !== 'game' || index.identifier?.name !== 'PlaceId') return [];
  const entries = new Map(), ambiguous = new Set();
  for (const field of body[0].init[0].fields) {
    if (field.type !== 'TableKey' || field.key?.type !== 'NumericLiteral' ||
        !Number.isSafeInteger(field.key.value) || field.key.value <= 0 ||
        field.value?.type !== 'StringLiteral' || typeof field.value.value !== 'string') return [];
    let url; try { url = parseSafeUrl(field.value.value).href; } catch { return []; }
    const id = String(field.key.value);
    if (entries.has(id) && entries.get(id) !== url) ambiguous.add(id);
    else entries.set(id, url);
  }
  return [...entries].filter(([id]) => !ambiguous.has(id)).slice(0,25).map(([placeId,url]) => ({placeId,url}));
}

function extractPlaces(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 2 * 1024 * 1024) return [];
  let ast;
  try { ast = luaparse.parse(source, {luaVersion:'5.1', encodingMode:'x-user-defined'}); } catch { return []; }
  // Refuse any binding or write to the globals used by this narrow recognizer.
  // This is deliberately conservative even if a binding is in another scope.
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (['LocalStatement', 'AssignmentStatement'].includes(node.type) &&
        (node.variables || []).some(v => v.type === 'Identifier' && ['game', 'loadstring'].includes(v.name))) return [];
    if (node.type === 'FunctionDeclaration' && node.identifier?.type === 'Identifier' &&
        ['game', 'loadstring'].includes(node.identifier.name)) return [];
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) stack.push(...value);
      else if (value && typeof value === 'object') stack.push(value);
    }
  }
  const fromTable = tableLoader(ast.body);
  if (fromTable.length) return fromTable;
  // Restrict to a top-level, unshadowed conditional. Anything else must go to a
  // later analysis stage, not be guessed from a textual substring.
  const result = new Map(), ambiguous = new Set();
  for (const statement of ast.body) {
    if (statement.type !== 'IfStatement') continue;
    for (const clause of statement.clauses) {
      const id = placeId(clause.condition), url = directUrl(clause.body);
      if (!id || !url) continue;
      if (result.has(id) && result.get(id) !== url) ambiguous.add(id);
      else result.set(id, url);
    }
  }
  return [...result].filter(([id]) => !ambiguous.has(id)).slice(0, 25).map(([id, url]) => ({placeId:id, url}));
}

// IDs are hints for isolated simulated observations, not map results. Never
// derive IDs from arbitrary numeric literals or GameId.
function extractPlaceIds(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 2 * 1024 * 1024) return [];
  let ast;
  try { ast = luaparse.parse(source, {luaVersion:'5.1', encodingMode:'x-user-defined'}); } catch { return []; }
  const stack = [ast], ids = new Set();
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    const id = placeId(node);
    if (id) ids.add(id);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) stack.push(...value);
      else if (value && typeof value === 'object') stack.push(value);
    }
  }
  return [...ids].sort((a,b) => Number(a)-Number(b)).slice(0,4);
}

// The logger emits Lua, not structured HTTP events. Require a direct generated
// local HttpGet result flowing into loadstring, and refuse ambiguous runs.
function extractObservedUrl(source) {
  if (typeof source !== 'string' || Buffer.byteLength(source) > 2 * 1024 * 1024) return null;
  let ast;
  try { ast = luaparse.parse(source, {luaVersion:'5.1', encodingMode:'x-user-defined'}); } catch { return null; }
  const pending = new Map(), urls = new Set();
  for (const stmt of ast.body) {
    if (stmt.type !== 'LocalStatement' || stmt.variables.length !== 1 || stmt.init.length !== 1) continue;
    const name = stmt.variables[0].name, call = stmt.init[0], url = httpUrl(call);
    if (url && /^v\d+$/.test(name)) { pending.set(name,url); continue; }
    if (call?.type === 'CallExpression' && call.base?.type === 'Identifier' && call.base.name === 'loadstring' &&
        call.arguments.length === 1 && call.arguments[0]?.type === 'Identifier' && pending.has(call.arguments[0].name))
      urls.add(pending.get(call.arguments[0].name));
  }
  return urls.size === 1 ? [...urls][0] : null;
}

// Parsing untrusted input belongs in a capped subprocess, not Discord's event
// loop. The sync function remains available for small, trusted test fixtures.
async function extractPlacesBounded(source, options = {}) {
  const {runProcess} = require('./process-runner');
  if (typeof source !== 'string' || Buffer.byteLength(source) > 2 * 1024 * 1024) return [];
  const result = await (options.runProcess || runProcess)(process.execPath,
    ['--max-old-space-size=256', __filename, '--worker'], {
      input:source, timeoutMs:options.timeoutMs || 5000, maxOutputBytes:64 * 1024,
      cleanupProcessGroup:true, env:{PATH:process.env.PATH || ''},
    });
  const places = JSON.parse(result.stdout);
  if (!Array.isArray(places) || places.length > 25 || places.some(p =>
    !p || typeof p.placeId !== 'string' || !/^[1-9]\d{0,15}$/.test(p.placeId) || typeof p.url !== 'string')) {
    throw new Error('invalid loader analysis result');
  }
  return places;
}

async function helperBounded(source, mode, options = {}) {
  const {runProcess} = require('./process-runner');
  if (typeof source !== 'string' || Buffer.byteLength(source) > 2 * 1024 * 1024) return mode === '--ids' ? [] : null;
  const result = await (options.runProcess || runProcess)(process.execPath, ['--max-old-space-size=256', __filename, mode], {
    input:source, timeoutMs:options.timeoutMs || 5000, maxOutputBytes:64 * 1024,
    cleanupProcessGroup:true, env:{PATH:process.env.PATH || ''},
  });
  const value = JSON.parse(result.stdout);
  if (mode === '--ids') {
    if (!Array.isArray(value) || value.length > 4 || value.some(id => !/^[1-9]\d{0,15}$/.test(id))) throw new Error('invalid ID result');
  } else if (value !== null && (typeof value !== 'string' || parseSafeUrl(value).href !== value)) throw new Error('invalid URL result');
  return value;
}
const extractPlaceIdsBounded = (source, options) => helperBounded(source, '--ids', options);
const extractObservedUrlBounded = (source, options) => helperBounded(source, '--observed-url', options);

if (require.main === module && ['--worker','--ids','--observed-url'].includes(process.argv[2])) {
  const chunks = []; let size = 0;
  process.stdin.on('data', chunk => {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) process.exit(2);
    chunks.push(chunk);
  });
  process.stdin.on('end', () => {
    const source = Buffer.concat(chunks).toString('utf8');
    const result = process.argv[2] === '--ids' ? extractPlaceIds(source) :
      process.argv[2] === '--observed-url' ? extractObservedUrl(source) : extractPlaces(source);
    process.stdout.write(JSON.stringify(result));
  });
}

module.exports = { extractPlaces, extractPlacesBounded, extractPlaceIds, extractPlaceIdsBounded,
  extractObservedUrl, extractObservedUrlBounded, placeId, directUrl };
