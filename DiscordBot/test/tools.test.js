'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildInvocation, runTool } = require('../src/tools');
const { simplifyLua } = require('../src/lua-simplifier');

const input = '/tmp/deobfs user/input; touch no.lua';
const output = '/tmp/deobfs user/output.lua';

test('builds an invocation for each of the four engines without shell mode', (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deobfs-tools-test-'));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const moonsecExecutable = path.join(tempRoot, 'MoonsecDeobfuscator');
  fs.writeFileSync(moonsecExecutable, 'test binary placeholder');
  const locations = {
    repoRoot: '/repo', toolsRoot: '/tools', moonsecExecutable,
    moonsecProject: '/repo/MoonSec/MoonsecDeobfuscator.csproj', unluacJar: '/tools/unluac.jar', luaObfuscatorDir: '/repo/LuaObfuscator',
    rbxLolDir: '/repo/rbx.lol', wearedevsEngineDir: '/repo/Wearedevs/engine',
  };
  const cases = [
    ['moonsec', moonsecExecutable, ['-dev', '-i', input, '-o', output]],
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

test('converts MoonSec Lua bytecode into readable Lua source', async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deobfs-moonsec-test-'));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const moonsecExecutable = path.join(tempRoot, 'MoonsecDeobfuscator');
  const unluacJar = path.join(tempRoot, 'unluac.jar');
  const inputPath = path.join(tempRoot, 'input.lua');
  const outputPath = path.join(tempRoot, 'output.lua');
  fs.writeFileSync(moonsecExecutable, 'test binary placeholder');
  fs.writeFileSync(unluacJar, 'test jar placeholder');
  fs.writeFileSync(inputPath, '-- test input');
  const locations = {
    repoRoot: tempRoot, toolsRoot: tempRoot, moonsecExecutable,
    moonsecProject: path.join(tempRoot, 'MoonsecDeobfuscator.csproj'), unluacJar,
  };
  const calls = [];
  const runProcess = async (command, args) => {
    calls.push({ command, args });
    if (args[0] === '-dev') {
      const bytecodePath = args[args.indexOf('-o') + 1];
      fs.writeFileSync(bytecodePath, 'mock-lua-bytecode');
      return { stdout: '', stderr: '', code: 0 };
    }
    assert.deepEqual(args.slice(0, 2), ['-jar', unluacJar]);
    return { stdout: 'local readable = true\nreturn readable\n', stderr: '', code: 0 };
  };

  const result = await runTool('moonsec', inputPath, outputPath, {
    paths: locations, runProcess, tmpDir: tempRoot, maxOutputBytes: 1024,
  });

  assert.equal(fs.readFileSync(outputPath, 'utf8'), 'local readable = true\nreturn readable\n');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].command, moonsecExecutable);
  assert.equal(calls[1].command, 'java');
  assert.equal(result.size, Buffer.byteLength('local readable = true\nreturn readable\n'));
});

test('simplifies constants, repeated local assignments, and unreachable statements', () => {
  const inputSource = 'local value\nvalue = 2\nvalue = 2\nlocal total = 1 + 2\nif 1 + 1 == 2 then\n  value = total\nend\ndo\n  return value\nend\nvalue = 99\n';
  const result = simplifyLua(inputSource);
  assert.ok(result.changes >= 3);
  assert.match(result.source, /if true then/);
  assert.match(result.source, /local total = 3/);
  assert.doesNotMatch(result.source, /value = 99/);
});

test('rejects unknown engines', () => {
  assert.throws(() => buildInvocation('unknown', input, output), /Unknown deobfuscation engine/);
});
