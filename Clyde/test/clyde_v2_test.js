'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { detectClyde, deobfuscateClyde, decodeMaximumStub } = require('../clyde_static_deob.js');

const fixture = path.join(__dirname, 'fixtures', 'stack-v2-nested.lua');
const source = fs.readFileSync(fixture, 'utf8');
const result = deobfuscateClyde(source);

assert.strictEqual(detectClyde(source).mode, 'stack-vm');
assert.strictEqual(result.success, true, result.error || 'Clyde V2 fixture did not deobfuscate');
assert.match(result.output, /return left \+ right/);
assert.match(result.output, /while index <= limit do/);
assert.match(result.output, /print\(helper\(currentIndex, 1\)\)/);
assert.ok(!result.output.includes('__UNHANDLED_'));
assert.ok(!result.output.includes('__JMP__'));

console.log('Clyde V2 nested fixture: OK');

const registerSource = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-register.lua'), 'utf8');
const registerResult = deobfuscateClyde(registerSource);
assert.strictEqual(registerResult.success, true, registerResult.error || 'Clyde V2 register fixture did not deobfuscate');
assert.match(registerResult.output, /table.insert/);
assert.match(registerResult.output, /return table.concat/);

const binarySource = fs.readFileSync(path.join(__dirname, 'fixtures', 'max-v2-binary.lua'), 'utf8');
const binaryResult = deobfuscateClyde(binarySource);
assert.strictEqual(binaryResult.success, false);
assert.match(binaryResult.error, /custom VM\/bytecode|not readable Lua/);
assert.strictEqual(binaryResult.output, undefined);

console.log('Clyde V2 register and binary-fallback fixtures: OK');

const siteNormal = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-site-normal.lua'), 'utf8');
const siteNormalResult = deobfuscateClyde(siteNormal);
assert.strictEqual(siteNormalResult.success, true, siteNormalResult.error || 'Clyde Stack V2 site Normal did not deobfuscate');
assert.match(siteNormalResult.output, /print\(3\)/);
assert.ok(!siteNormalResult.output.includes('__UNHANDLED_'));
assert.ok(!siteNormalResult.output.includes('__JMP__'));
assert.ok(!siteNormalResult.output.includes('jamie'));
assert.ok(!siteNormalResult.output.includes('omniDBF'));
console.log('Clyde Stack V2 site Normal fixture: OK');

const siteMaximum = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-site-maximum.lua'), 'utf8');
const maximumLayer = decodeMaximumStub(siteMaximum);
assert.strictEqual(maximumLayer.ok, true, maximumLayer.reason || 'Maximum outer layer was not decoded');
assert.ok(maximumLayer.payload.length > 90000);
const maximumResult = deobfuscateClyde(siteMaximum);
assert.strictEqual(maximumResult.success, false);
assert.match(maximumResult.error, /outer layer decoded|nested VM layer/);
assert.strictEqual(maximumResult.output, undefined);
console.log('Clyde Stack V2 site Maximum outer decoder: OK (nested lifter pending)');
