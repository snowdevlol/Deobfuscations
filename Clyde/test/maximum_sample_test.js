'use strict';

// End-to-end regression for a real Clyde.Maximum sample (build 8F80994C).
// The sample used to be rejected with
//   "failed [stack-max-v2, inner-vm-opcode-map]: ... stack push helper not
//    uniquely identified; maxcore: alias discovery incomplete; ... masked
//    dispatch table has 89 registered handlers, mapping not recovered"
// even though every handler was present and the bytecode was decodable.
//
// It is committed as a fixture because each of the bugs below is invisible on
// the smaller hand-built fixtures: they need a build that
//   * spells the stack push as `top = top - (-(1))`,
//   * aliases push/pop repeatedly (`local _p2=_push`),
//   * registers decoy handles so the table looks full,
//   * writes arithmetic handlers as `helper(a, b, op, "__add")`,
//   * has a $CTX branch that the skeleton map previously could not match.
const assert = require('assert');
const test = require('node:test');
const path = require('path');
const fs = require('fs');
const c = require('../clyde_static_deob.js');
const { extractHandlers } = require('../clyde/inner_vm/handlers.js');

// Mirrors the alias set liftMaskedCore derives: vmAliases() alone misses the
// masked stack push in this build, so the push/top/stack trio is added the same
// way the engine does it.
function mapWithEngineAliases(core, bodies) {
  const call = [...core.matchAll(/return\s+(\w+)\(([^)]*)\)/g)]
    .reverse().find(m => new RegExp(`local\\s+function\\s+${m[1]}\\s*\\(`).test(core));
  const params = (core.match(new RegExp(`local\\s+function\\s+${call[1]}\\s*\\(([^)]*)\\)`))[1])
    .split(',').map(s => s.trim());
  const push = /local function (\w+)\(v\) (\w+)=\2([+-])([^\s]+) (\w+)\[\2\]=v end/.exec(core);
  // The IP is the variable most handlers bump against the code array.
  const ipCounts = new Map();
  const ipRe = new RegExp(`${params[1]}\\[(\\w+)\\]\\s+\\1=\\1\\+1`, 'g');
  for (const body of Object.values(bodies)) for (const m of body.matchAll(ipRe)) ipCounts.set(m[1], (ipCounts.get(m[1]) || 0) + 1);
  const ip = [...ipCounts].sort((a, b) => b[1] - a[1])[0][0];
  const alias = Object.assign({}, c.vmAliases(core), {
    push: push[1], top: push[2], stack: push[5],
    code: params[1], ip, env: params[2],
  });
  return c.mapBodies(bodies, core, alias);
}

const SAMPLE = path.join(__dirname, 'fixtures', 'samples', 'maximum-8F80994C.lua');
const source = () => fs.readFileSync(SAMPLE, 'utf8');

// The Normal build uses a different dispatcher (one handler table under
// canonical keys, lifted through invertStackMax) and therefore exercises a
// different code path than the Maximum sample.
const NORMAL = path.join(__dirname, 'fixtures', 'samples', 'normal-B5599BB0.lua');
const normalSource = () => fs.readFileSync(NORMAL, 'utf8');

test('the Normal sample lifts through its own dispatcher, not the Maximum one', () => {
  const detection = c.detectClyde(normalSource());
  assert.ok(detection && detection.isClyde, 'Normal sample was not detected as Clyde');

  const result = c.deobfuscateClyde(normalSource());
  assert.ok(result.success, result.error || `${result.stage}: ${result.reason}`);
  assert.equal(result.stats.mode, 'stack-max-static');
  assert.ok(result.output.length > 5000, `suspiciously small output: ${result.output.length}`);

  // Same recovered program as the Maximum build, reached through a different
  // dispatcher, so the two lifters must agree on the observable surface.
  assert.match(result.output, /Character loaded:/);
  assert.match(result.output, /Nearby players:/);
  // The VM snapshots event lookup before Connect; eliminating that temporary
  // or the upvalue's `or nil` can alter side effects and false/nil behavior.
  // Assert the actual event-to-Connect flow without requiring unsafe inlining
  // or a particular inferred service name.
  assert.match(result.output, /local (t\d+) = \(v\d+ or nil\)\.PlayerAdded\s+\w+\(\1:Connect\(/);
  assert.match(result.output, /local (t\d+) = \(v\d+ or nil\)\.Heartbeat\s+\w+\(\1:Connect\(/);

  // The lifted program must be complete: a truncated lift silently loses the
  // tail of the script, and this sample ends with a scheduled task and return.
  assert.match(result.output.trim(), /task\.delay\(30, function/);
  assert.match(result.output.trim(), /return$/);
  // No VM scaffolding may leak into the result.
  assert.doesNotMatch(result.output, /__IOO7|_1Ol_j|_l012o|__l1d/);
});

test('the Maximum sample is detected and fully lifted, not reported as unsupported', () => {
  const detection = c.detectClyde(source());
  assert.ok(detection && detection.isClyde, 'sample was not detected as Clyde');
  const result = c.deobfuscateClyde(source());
  assert.ok(result.success, result.error || `${result.stage}: ${result.reason}`);
  assert.equal(result.stats.mode, 'stack-max-inner-static');
  assert.ok(result.output.length > 5000, `suspiciously small output: ${result.output.length}`);
});

test('the lifted output is readable Luau with recovered strings', () => {
  const { output } = c.deobfuscateClyde(source());
  assert.match(output, /local function/);
  // Recovered game strings prove the constant pool survived the lift.
  assert.match(output, /Character loaded:/);
  assert.match(output, /Nearby players:/);
  // No VM scaffolding may leak into the "deobfuscated" result.
  assert.doesNotMatch(output, /__IOO7|_1Ol_j|_l012o/);
});

test('every registered handler resolves to a known opcode or an explicit decoy', () => {
  const content = source();
  const core = c.peelCipher(c.peelNested(c.peelStub(content).inner).inner).inner;
  const extracted = extractHandlers(core, c.bodyFrom);
  assert.ok(extracted.ok, extracted.reason);
  const mapped = mapWithEngineAliases(core, extracted.bodies);
  assert.equal(mapped.err, undefined, mapped.err);
  assert.deepStrictEqual(mapped.unmapped, [], `unmapped handlers: ${mapped.unmapped.join(', ')}`);
  const total = Object.keys(extracted.bodies).length;
  assert.equal(Object.keys(mapped.shufMap).filter(k => Number(k) < 128).length, total);
});

test('decoy handles are never silently executed as NOPs', () => {
  const content = source();
  const core = c.peelCipher(c.peelNested(c.peelStub(content).inner).inner).inner;
  const extracted = extractHandlers(core, c.bodyFrom);
  const mapped = mapWithEngineAliases(core, extracted.bodies);
  assert.ok(mapped.inert.length > 0, 'fixture no longer contains decoy handles');
  // A decoy is stored under the -1 sentinel, never as opcode 0 (NOP is real).
  for (const key of mapped.inert) {
    assert.strictEqual(mapped.shufMap[key], -1, `decoy ${key} was folded onto a real opcode`);
  }
  // Reaching one in bytecode must fail closed and name the handler.
  const { decodeCode } = require('../clyde/inner_vm/bytecode.js');
  const decoyKey = Number(mapped.inert[0]);
  assert.throws(
    () => decodeCode([decoyKey], mapped.shufMap, {}),
    (error) => error.stage === 'inner-vm-opcode-map'
      && /unmapped shuffled opcode/.test(error.message)
      && /decoy/.test(error.message)
  );
});
