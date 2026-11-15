'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { detectClyde, deobfuscateClyde } = require('../clyde_static_deob.js');

const fixture = path.join(__dirname, 'fixtures', 'stack-v2-nested.lua');
const source = fs.readFileSync(fixture, 'utf8');
const result = deobfuscateClyde(source);

assert.strictEqual(detectClyde(source).mode, 'stack-vm');
assert.strictEqual(result.success, true, result.error || 'Clyde V2 fixture did not deobfuscate');
assert.match(result.output, /return p0 \+ p1/);
assert.match(result.output, /while v3 <= v4 do/);
assert.match(result.output, /print\(v2\(v7, 1\)\)/);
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

const siteRegister = fs.readFileSync(path.join(__dirname, 'fixtures', 'register-v3-site-normal.lua'), 'utf8');
const siteResult = deobfuscateClyde(siteRegister);
assert.strictEqual(detectClyde(siteRegister).mode, 'reg-vm');
assert.strictEqual(siteResult.success, false);
assert.match(siteResult.error, /reg-vm|Register|pending/i);
assert.strictEqual(siteResult.output, undefined);
console.log('Clyde V3 site Register fixture: safely rejected as unsupported format');
