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
