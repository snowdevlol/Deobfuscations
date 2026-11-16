'use strict';
// Synthetic, trusted fixture; not an oracle for the encrypted user sample.
// Optional user sample regression only performs static lifting and validation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { decompile } = require('../ClydeDecomplier');
const { deobfuscateClyde } = require('../clyde_static_deob');
const { sourceOperators } = require('../clyde/source-operators');
const { restoreClydeOutput } = require('../clyde/postprocess');
const { validateLift } = require('../clyde/inner_vm/validate');
const { reviewLift } = require('../clyde/review');
const { annotateReview } = require('../clyde/review-annotations');

const reference = fs.readFileSync(path.join(__dirname, 'fixtures/nebula-reference.luau'), 'utf8');
const referenceRetry = '\nlocal retryResult, retryCount = Retry(function(attempt)';
assert.equal(reference.split(referenceRetry).length, 2);
const withRetry = src => src.replace(referenceRetry, '\nCONFIG.MaxRetries = 2' + referenceRetry);

const standalone = decompile(reference);
assert.equal(standalone.valid, true, standalone.error);
const fixedStandalone = withRetry(standalone.code);
assert.notEqual(fixedStandalone, standalone.code, 'retry injection point missing');
const programs = [{ label:'standalone', original:standalone.code, fixed:fixedStandalone }];
if (process.env.CLYDE_NEBULA_SAMPLE) {
  // Never execute this sample or its lifted output. No independently verified
  // source is available, so this is a static regression, not an oracle.
  const raw = deobfuscateClyde(fs.readFileSync(process.env.CLYDE_NEBULA_SAMPLE, 'utf8'));
  assert.equal(raw.success, true, raw.error);
  assert.equal(raw.recovered.leakedStack, 0);
  assert.equal(raw.recovered.missingStack, 0);
  assert.equal(validateLift(raw.output).ok, true);
  const review = reviewLift(raw.output);
  assert.equal(review.available, true);
  assert.ok(review.codes.includes('field'));
  assert.ok(review.fields.some(f => f.field === 'MaxRetries')); // static warning, no invented default
  const normalized = sourceOperators(raw.output);
  assert.equal(normalized.changed, true, normalized.reason);
  const restored = restoreClydeOutput(normalized.output);
  assert.equal(restored.applied, true, restored.reason);
  assert.equal(validateLift(restored.output).ok, true);
  const annotated = annotateReview(restored.output, review.codes);
  assert.match(annotated.output, /-- Clyde review: possible missing field [a-zA-Z0-9_]+\.MaxRetries/);
  assert.equal(validateLift(annotated.output).ok, true);
  // The CLI diagnostic must match the renamed, annotated output—not raw VM
  // temporaries or pre-restoration line numbers. This path is static only.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-nebula-cli-'));
  try {
    const cliPath = path.join(__dirname, '../cli.js');
    const outPath = path.join(dir, 'lifted.luau');
    const cli = spawnSync(process.execPath, [cliPath, process.env.CLYDE_NEBULA_SAMPLE, '-o', outPath],
      { encoding:'utf8', timeout:60000 });
    assert.equal(cli.status, 0, cli.stderr || cli.stdout);
    const finalLines = fs.readFileSync(outPath, 'utf8').split(/\r?\n/);
    const fieldLine = finalLines.findIndex(line => !/^\s*--/.test(line) && /\.MaxRetries\b/.test(line)) + 1;
    assert.ok(fieldLine > 0, 'final output has a MaxRetries read');
    const warning = cli.stderr.match(/Clyde possible missing field: ([A-Za-z_]\w*)\.MaxRetries \(line (\d+)\)/);
    assert.ok(warning, cli.stderr);
    assert.equal(Number(warning[2]), fieldLine, 'CLI diagnostic line points to final output');
    assert.match(finalLines[fieldLine - 1], new RegExp(`\\b${warning[1]}\\.MaxRetries\\b`));
    assert.doesNotMatch(cli.stderr, /Clyde possible missing field: v\d+\.MaxRetries/);
  } finally { fs.rmSync(dir, { recursive:true, force:true }); }
}

if (!process.env.LUAU_EXECUTABLE) {
  console.log('Synthetic Nebula fixture: static checks OK (Luau runtime skipped)');
  process.exit(0);
}
const sandbox = `
local function stable(v, seen)
  local typ = type(v)
  if typ ~= 'table' then return tostring(v) end
  seen = seen or {}
  if seen[v] then return '<cycle>' end
  seen[v] = true
  local keys = {}; for k in pairs(v) do table.insert(keys, k) end
  table.sort(keys, function(a,b) return tostring(a) < tostring(b) end)
  local out = {}; for _,k in ipairs(keys) do table.insert(out, tostring(k) .. '=' .. stable(v[k],seen)) end
  seen[v] = nil
  return '{' .. table.concat(out, ',') .. '}'
end
local function scenario(program, patched)
  local log, saved, randomCount = {}, nil, 0
  local function record(...) local a=table.pack(...); local b={}; for i=1,a.n do b[i]=stable(a[i]) end; table.insert(log, table.concat(b,'|')) end
  local function signal()
    local s = { listeners = {} }
    function s:Connect(callback)
      local c = { Connected = true, Callback = callback }
      function c:Disconnect() self.Connected = false end
      table.insert(self.listeners,c); return c
    end
    function s:Fire(...) for _,c in ipairs(self.listeners) do if c.Connected then c.Callback(...) end end end
    return s
  end
  local function player(name,id,health,maximum)
    local human = { Health = health, MaxHealth = maximum }
    return { Name=name, UserId=id, Character={ FindFirstChildOfClass=function(self,kind) assert(kind=='Humanoid'); return human end } }
  end
  local one, two, three = player('A',11,75,100),player('B',22,0,0),player('C',33,20,80)
  local players = { PlayerAdded=signal(), PlayerRemoving=signal() }
  function players:GetPlayers() return { one, two } end
  local run = { Heartbeat = signal() }
  local http = {}
  function http:GenerateGUID(flag) assert(flag==false); return 'GUID' end
  function http:JSONEncode(v) saved = stable(v); return 'encoded' end
  function http:JSONDecode(v) assert(v=='encoded'); return {done=true} end
  local services = { Players=players, RunService=run, HttpService=http, TweenService={} }
  local game = { GetService=function(self,n) assert(services[n],n); return services[n] end }
  local task = { spawn=function(f,...) return f(...) end, wait=function(x) record('wait',x) end }
  local os = {clock=function() return 123 end, time=function() return 1700 end}
  local math = setmetatable({ random=function(a,b) randomCount += 1; return a + (randomCount * 7) % (b-a+1) end }, {__index=math})
  local print = record
  local ok, why = pcall(program, game, task, os, math, print)
  if ok then
    players.PlayerAdded:Fire(three)
    players.PlayerRemoving:Fire(one)
    for i=1,21 do run.Heartbeat:Fire(0.25) end
  end
  return ok, saved, table.concat(log,'\\n'), #players.PlayerAdded.listeners, #players.PlayerRemoving.listeners, #run.Heartbeat.listeners
end
`;
function wrap(source) { return `function(game, task, os, math, print)\n${source}\nend`; }
function compareSource(expected, candidates, patched) {
  const base = wrap(expected);
  let code = sandbox + `\nlocal expected = ${base}\n`;
  for (const item of candidates) {
    const source = patched ? item.fixed : item.original;
    if (!source) continue;
    code += `\ndo\nlocal actual = ${wrap(source)}\n` +
      `local a,b,c,d,e,f = scenario(expected, ${patched}); local A,B,C,D,E,F = scenario(actual, ${patched})\n` +
      `assert(a==${patched ? 'true' : 'false'}, 'synthetic baseline retry status')\n` +
      `assert(a==A, ${JSON.stringify(item.label + ' status')})\n` +
      `assert(b==B, ${JSON.stringify(item.label + ' serialized report/statistics/fibonacci')})\n` +
      `assert(c==C, ${JSON.stringify(item.label + ' event trace')} .. '\\nEXPECTED: ' .. tostring(c) .. '\\nACTUAL: ' .. tostring(C))\n` +
      `assert(d==D and e==E and f==F, ${JSON.stringify(item.label + ' connection registration')})\nend\n`;
  }
  return code;
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-nebula-diff-'));
try {
  for (const [expected, patched] of [[reference,false],[withRetry(reference),true]]) {
    const file = path.join(dir, patched ? 'with-retries.luau' : 'original.luau');
    fs.writeFileSync(file, compareSource(expected, programs, patched));
    const result = spawnSync(process.env.LUAU_EXECUTABLE, [file], {encoding:'utf8', timeout:15000, maxBuffer:8*1024*1024});
    assert.equal(result.status, 0, result.stderr || result.stdout);
  }
} finally { fs.rmSync(dir,{recursive:true,force:true}); }
console.log('Synthetic Nebula fixture and mock events: OK (Luau differential)');
