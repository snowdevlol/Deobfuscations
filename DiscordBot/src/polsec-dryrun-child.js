'use strict';

// Runs one listing in a Luau state where every name it does not define is a stub.
//
// The point is not to reproduce the wrapper — the listing is a path, not a
// program — but to answer two questions with a run instead of an opinion: does
// the listing execute at all, and which names does it still reach for? A stub
// answers every call and every index, so a missing definition cannot stop the run;
// the loops are instrumented, so a `while W[x] do` cannot run forever, and the
// parent kills this process if the instrumentation missed one.
const fs = require('node:fs');
const path = require('node:path');

const MAX_READS = 400;

const BUILTINS = new Set([
  'string', 'table', 'math', 'bit32', 'os', 'coroutine', 'utf8', 'debug',
  'pcall', 'xpcall', 'error', 'assert', 'type', 'typeof', 'tostring', 'tonumber',
  'select', 'next', 'pairs', 'ipairs', 'rawget', 'rawset', 'rawequal', 'rawlen',
  'setmetatable', 'getmetatable', 'unpack', 'print', 'warn', 'require', 'loadstring',
  'task', 'tick', 'wait', 'spawn', 'delay', 'defer', 'time', 'game', 'workspace',
  'Instance', 'Vector3', 'CFrame', 'Color3', 'UDim2', 'Enum', 'script', 'shared',
  '_G', '_VERSION', 'true', 'false', 'nil', 'self',
]);

const SETUP = `
local reads = {}
local order = {}
local count = 0
local function note(name)
  if not order[name] then
    order[name] = true
    count = count + 1
    if count <= ${MAX_READS} then reads[#reads + 1] = '"' .. name .. '"' end
  end
end
local function stub()
  local value
  local store = {}
  value = setmetatable({}, {
    -- A read of a key nobody wrote is a stub, and it is the *same* stub next
    -- time: the listing writes a path and reads it back, and a fresh table each
    -- time would lose the write.
    __index = function(_, key)
      local existing = store[key]
      if existing ~= nil then return existing end
      local child = stub()
      store[key] = child
      note(tostring(key))
      return child
    end,
    __newindex = function(_, key, item) store[key] = item end,
    __call = function() return value end,
    __len = function() return 0 end,
    __concat = function() return '' end,
    __add = function() return 0 end,
    __sub = function() return 0 end,
    __mul = function() return 0 end,
    __div = function() return 1 end,
    __idiv = function() return 1 end,
    __mod = function() return 0 end,
    __pow = function() return 1 end,
    __unm = function() return 0 end,
    __lt = function() return false end,
    __le = function() return true end,
    __tostring = function() return 'stub' end,
  })
  return value
end
local steps = 0
local budget = __step_budget_limit or 50000
__step_budget = function()
  steps = steps + 1
  if steps > budget then error('DRYRUN_LOOP_BUDGET', 0) end
end
__make_stub = function() return stub() end
__stub_reads = function()
  return '[' .. table.concat(reads, ',') .. ']'
end
__stub_steps = function() return steps end
`;

function loadLoopGuard() {
  for (const candidate of [path.join(__dirname, '..', '..', 'Env', 'loop-guard.js')]) {
    try { return require(candidate); } catch {}
  }
  return null;
}

function namesIn(source) {
  let Parser;
  let Luau;
  try {
    Parser = require('tree-sitter');
    Luau = require('tree-sitter-luau');
  } catch { return []; }
  const parser = new Parser();
  parser.setLanguage(Luau);
  const root = parser.parse(source).rootNode;
  const names = new Set();
  (function walk(node) {
    if (node.type === 'identifier') {
      const text = node.text;
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(text) && !BUILTINS.has(text)) names.add(text);
    }
    for (const child of node.namedChildren) walk(child);
  })(root);
  return [...names];
}

async function findRuntime() {
  const search = [__dirname, process.cwd(), path.resolve(__dirname, '..'), '/app'];
  return require.resolve('luau-web', { paths: search });
}

function start(send) {
  process.on('message', async message => {
    if (!message || message.type !== 'run') return;
    let state;
    try {
      const guard = loadLoopGuard();
      if (!guard || typeof guard.instrumentLoops !== 'function') {
        return void await send({ type: 'done', ran: false, reason: 'guard-unavailable' });
      }
      // The listing can hold hundreds of loops; every one of them is bounded
      // here, because this process runs the code instead of only reading it.
      let prepared = guard.instrumentLoops(message.source, { maxNodes: 2000000, maxLoops: 4000 });
      // Nothing to bound means nothing to refuse: a listing with no loop runs as
      // it is.
      if (prepared && prepared.reason === 'no-loops') prepared = { source: message.source, instrumented: true, loops: 0 };
      if (!prepared || prepared.instrumented !== true) {
        return void await send({ type: 'done', ran: false, steps: 0, reason: prepared?.reason || 'not-instrumented' });
      }
      const { LuauState } = await import(require('node:url').pathToFileURL(await findRuntime()).href);
      state = await LuauState.createAsync();
      state.env.set('__step_budget_limit', Math.max(1000, Number(message.budgetSteps) || 50000), true);
      await state.loadstring(SETUP, '=dryrun-setup')();
      const names = namesIn(message.source);
      // A global is set from Luau, not from the host: the state's global table is
      // readonly from the outside but an ordinary assignment inside a chunk works.
      if (names.length) {
        const assign = ['local __value = __make_stub()', ...names.map(name => `${name} = __value`), 'return true'].join('\n');
        await state.loadstring(assign, '=dryrun-names')();
      }
      // The image is what the wrapper held, so those cells start with their real
      // values instead of a stub — and only those: everything else stays a stub.
      if (typeof message.seed === 'string' && message.seed) {
        try { await state.loadstring(message.seed, '=dryrun-seed')(); } catch {}
      }
      const chunk = state.loadstring(prepared.source, '=listing');
      if (typeof chunk === 'string') {
        return void await send({ type: 'done', ran: false, reason: 'compile', error: chunk.slice(0, 400), names: names.length });
      }
      state.env.set('__listing', chunk, true);
      const runner = state.loadstring("local ok, err = pcall(function() return __listing() end)\nreturn tostring(ok) .. '\\n' .. tostring(err)", '=dryrun-runner');
      const raw = String(await runner());
      const newline = raw.indexOf('\n');
      const ran = raw.slice(0, newline) === 'true';
      const detail = raw.slice(newline + 1);
      const steps = Number(await state.loadstring('return __stub_steps()', '=dryrun-steps')()) || 0;
      const reads = String(await state.loadstring('return __stub_reads()', '=dryrun-reads')()) || '[]';
      let globals = [];
      try { globals = JSON.parse(reads); } catch { globals = []; }
      await send({
        type: 'done', ran, error: ran ? '' : detail.slice(0, 400), steps,
        names: names.length, globals, loops: Number(prepared.loops) || 0,
      });
    } catch (error) {
      await send({ type: 'done', ran: false, reason: 'failed', error: String(error?.message || error).slice(0, 400) });
    } finally {
      try { if (state && !state.destroyed) state.destroy(); } catch {}
      try { process.disconnect(); } catch {}
    }
  });
}

if (process.send) {
  start(payload => new Promise(resolve => {
    try { process.send(payload, () => resolve()); } catch { resolve(); }
  }));
}
