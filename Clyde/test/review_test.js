'use strict';
const assert = require('node:assert/strict');
const { reviewLift, MAX_REVIEW_BYTES } = require('../clyde/review');
const { liftProgram } = require('../clyde/lift2');

assert.deepEqual(reviewLift('local t1 = 2; return t1').codes, []);
assert.deepEqual(reviewLift('return v0:GetPlayers(), t141').codes, ['undefined']);
assert.deepEqual(reviewLift('local v267; return v267').codes, ['uninitialized']);
assert.deepEqual(reviewLift('local __stack149 = nil; return __stack149').codes, ['stack']);
assert.deepEqual(reviewLift('local t233=0; while true do if t233==0 then elseif t233==1 then return end end').codes, ['stalled']);
assert.deepEqual(reviewLift('local x={v0=1}; local y="__stack1 v2"; -- t9\n return x.v0, y').codes, []);
assert.deepEqual(reviewLift('return (').codes, ['unavailable']);
assert.deepEqual(reviewLift(' '.repeat(MAX_REVIEW_BYTES + 1)).codes, ['unavailable']);
// A stack leak nested in a closure must survive aggregation even if a later
// quality pass renames/removes the synthetic stack declaration.
const lifted = liftProgram({ K: [1, 2], code: [35,1,31,1], protos: [ { C: [4,0,4,1,33,8,31,0,31,0], U: [] } ] });
assert.equal(lifted.bad, null);
assert.equal(lifted.recovered.leakedStack, 1);
const missing = liftProgram({ K: [], code: [35,1,31,1], protos: [
  { nParams: 1, C: [5,0,33,8,34,1,31,0,31,0], U: [] },
] });
assert.equal(missing.bad, null);
assert.equal(missing.recovered.leakedStack, 0);
assert.equal(missing.recovered.missingStack, 1);
console.log('Raw lift review and nested leak reporting: OK');

// Warn about statically absent fields through lexical aliases, not defaults.
const missingField = reviewLift('local cfg={Enabled=true}; local alias=cfg; return alias.MaxTries');
assert.deepEqual(missingField.codes, ['field']);
assert.deepEqual(missingField.fields.map(f => f.field), ['MaxTries']);
assert.deepEqual(reviewLift('local cfg={Enabled=true}; local alias=cfg; alias.MaxTries=2; return cfg.MaxTries').codes, []);
assert.deepEqual(reviewLift('local cfg={Enabled=true}; update(cfg); return cfg.MaxTries').codes, []);
assert.deepEqual(reviewLift('local cfg={Enabled=true}; cfg[key]=3; return cfg.MaxTries').codes, []);
assert.deepEqual(reviewLift('local cfg={Enabled=true}; setmetatable(cfg, {__index=function() return 7 end}); return cfg.MaxTries').codes, []);
assert.deepEqual(reviewLift('local cfg={Enabled=true}; do local cfg={MaxTries=2}; print(cfg.MaxTries) end; return cfg.Enabled').codes, []);

assert.deepEqual(reviewLift('return f()', {vmCallCaveat:true}).codes, ['callmeta']);
assert.deepEqual(reviewLift('return 1', {vmCallCaveat:true}).codes, []);
