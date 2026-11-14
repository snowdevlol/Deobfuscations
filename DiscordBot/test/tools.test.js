'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildInvocation } = require('../src/tools');

const input = '/tmp/deobfs user/input; touch no.lua';
const output = '/tmp/deobfs user/output.lua';

test('builds an invocation for each engine without shell mode', (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deobfs-tools-test-'));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const moonsecExecutable = path.join(tempRoot, 'MoonsecDeobfuscator');
  fs.writeFileSync(moonsecExecutable, 'test binary placeholder');
  const locations = {
    repoRoot: '/repo', toolsRoot: '/tools', moonsecExecutable,
    moonsecProject: '/repo/MoonSec/MoonsecDeobfuscator.csproj', luaObfuscatorDir: '/repo/LuaObfuscator',
    rbxLolDir: '/repo/rbx.lol', wearedevsEngineDir: '/repo/Wearedevs/engine', renamerScript: '/repo/Renamer/Renamer.py',
  };
  const cases = [
    ['rename', 'python3', ['/repo/Renamer/Renamer.py', '.rename', input, '-o', output]],
    ['moonsec', moonsecExecutable, ['-dis', '-i', input, '-o', output]],
    ['wearedevs', process.execPath, [path.join(__dirname, '../src/adapters/wearedevs.cjs'), input, output]],
    ['rbxlol', 'python3', ['/repo/rbx.lol/deobfuscate.py', input, '-o', output]],
    ['luaobfuscator', process.execPath, ['/repo/LuaObfuscator/index.js', input, '--out', output]],
  ];
  for (const [key, command, expectedArgs] of cases) {
    const invocation = buildInvocation(key, input, output, locations);
    assert.equal(invocation.command, command);
    assert.deepEqual(invocation.args, expectedArgs);
    assert.equal(invocation.shell, undefined);
    assert.ok(invocation.args.includes(input));
    assert.ok(invocation.args.includes(output));
  }
});

test('rejects unknown engines', () => {
  assert.throws(() => buildInvocation('unknown', input, output), /Unknown deobfuscation engine/);
});
