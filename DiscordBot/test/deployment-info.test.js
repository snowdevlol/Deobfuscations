'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { deploymentInfo } = require('../src/deployment-info');

test('deployment info reads the installed lifter and validates the Railway commit', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'deployment-info-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  fs.mkdirSync(path.join(root, 'ExFuscator'));
  fs.writeFileSync(path.join(root, 'ExFuscator', 'decompile.py'), '-- EXF LIFTER REVISION: 12\n');
  const sha = 'ABCDEF0123456789ABCDEF0123456789ABCDEF01';
  const output = deploymentInfo({env:{TOOLS_ROOT:root, RAILWAY_GIT_COMMIT_SHA:sha, DISCORD_TOKEN:'secret-token'}});
  assert.equal(output, `Deployment commit: ${sha.toLowerCase()}; ExFuscator lifter revision: 12`);
  assert.doesNotMatch(output, /secret-token/);
});

test('deployment info finds the checked-in lifter from the repository root', () => {
  const root = path.resolve(__dirname, '../..');
  assert.match(deploymentInfo({env:{TOOLS_ROOT:root}}), /ExFuscator lifter revision: 12$/);
});

test('deployment info fails open and never logs invalid environment values', () => {
  const env = {RAILWAY_GIT_COMMIT_SHA:'fake\nsecret-token', TOOLS_ROOT:'/missing', DISCORD_TOKEN:'secret-token'};
  const output = deploymentInfo({env, readFile:() => { throw new Error('permission denied'); }});
  assert.equal(output, 'Deployment commit: unavailable; ExFuscator lifter revision: unavailable');
  assert.doesNotMatch(output, /secret-token/);
  assert.match(deploymentInfo({env:{}, readFile:() => '-- EXF LIFTER REVISION: not-a-number\n'}), /revision: unavailable$/);
});

test('the startup path includes the diagnostic without needing a Discord connection', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/index.js'), 'utf8');
  assert.match(source, /console\.log\(deploymentInfo\(\)\)/);
});
