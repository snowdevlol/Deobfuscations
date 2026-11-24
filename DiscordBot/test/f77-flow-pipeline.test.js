'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { runTool } = require('../src/tools');
const { refineF77Temporaries } = require('../src/f77-temporary-flow');

// Only the lift/decompiler process is mocked. The production source pipeline,
// renamer, output selection and validation still run. The fixture is static;
// it is never executed, since its provenance/behavior is not trusted.
test('77 bot pipeline refines checked-in decompiled source without executing it', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-flow-real-source-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'unluac.jar');
  fs.writeFileSync(input, '-- mocked lift'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = fs.readFileSync(path.resolve(__dirname, '../../77Fuscator/tests/sample-2753-decompiled.lua'), 'utf8');
  const refined = refineF77Temporaries(source);
  assert.equal(refined.arithmeticChains, 4);
  assert.equal(refined.unusedDeclarations, 32);
  assert.match(refined.source, /L6_2 = \(A0_2 - L4_2\) \/ 2/);
  const result = await runTool('f77', input, output, {
    f77Cleanup: false, tmpDir: dir, timeoutMs: 120000,
    paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (command, args) => {
      if (command === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27, 76, 117, 97, 81, 0, 0, 0, 0, 0, 0, 0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    },
  });
  const outputSource = fs.readFileSync(output, 'utf8');
  assert.equal(result.syntax, 'lua52');
  assert.match(outputSource, /leftReduction\s*=\s*\(leftOperand\s*-\s*leftRemainder\)\s*\/\s*2/);
  assert.doesNotMatch(outputSource, /leftReduction\s*=\s*leftOperand\s*-\s*leftRemainder/);
});

test('77 bot pipeline narrows a temporary in a trusted nested loop', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-flow-loops-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  const engine = path.join(dir, 'engine'), jar = path.join(dir, 'unluac.jar');
  fs.writeFileSync(input, '-- mocked lift'); fs.writeFileSync(engine, ''); fs.writeFileSync(jar, '');
  const source = `local L0_1, L1_1, L2_1
L0_1 = 0
for i=1,3 do
  L1_1 = i * 7
  L0_1 = L0_1 + L1_1
  for j=1,2 do
    L2_1 = j + i
    L0_1 = L0_1 + L2_1
  end
end
print(L0_1)
`;
  await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir,
    paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (command, args) => {
      if (command === engine) {
        fs.writeFileSync(args[args.indexOf('-o') + 1], Buffer.from([27,76,117,97,81,0,0,0,0,0,0,0]));
        return { stdout: '', stderr: '' };
      }
      return { stdout: source, stderr: '' };
    } });
  const recovered = fs.readFileSync(output, 'utf8');
  assert.match(recovered, /local \w+\s*=\s*i\s*\*\s*7/);
  assert.match(recovered, /local \w+\s*=\s*j\s*\+\s*i/);
  if (process.env.F77_LUA51) {
    const run = text => spawnSync(process.env.F77_LUA51, ['-'], { input: text, encoding: 'utf8', timeout: 5000 });
    const before = run(source), after = run(recovered);
    assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
    assert.equal(after.stdout, before.stdout);
  }
});

// Real luac and unluac, but the 77 lift is mocked. This trusted source checks
// the complete post-lift output and behavior without claiming a 77 end-to-end.
test('real stripped Lua bytecode decompiles into scoped and named bot output', {
  skip: !(process.env.F77_LUA51 && process.env.F77_LUAC51 && process.env.F77_JAVA),
}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'f77-flow-unluac-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const original = path.join(dir, 'original.lua'), bytecode = path.join(dir, 'original.luac');
  const input = path.join(dir, 'input.lua'), output = path.join(dir, 'output.lua');
  const engine = path.join(dir, 'engine');
  const jar = path.resolve(__dirname, '../vendor/unluac-2025-10-20.jar');
  const source = `local total = 0
for i = 1, 3 do
  local value = i * 7
  total = total + value
  for j = 1, 2 do total = total + j + i end
end
print(total)
`;
  fs.writeFileSync(original, source); fs.writeFileSync(input, '-- mocked lift'); fs.writeFileSync(engine, '');
  const compiled = spawnSync(process.env.F77_LUAC51, ['-s', '-o', bytecode, original], { encoding: 'utf8', timeout: 5000 });
  assert.equal(compiled.status, 0, compiled.stderr);
  await runTool('f77', input, output, { f77Cleanup: false, tmpDir: dir,
    paths: { f77Executable: engine, unluacJar: jar, toolsRoot: dir },
    runProcess: async (command, args) => {
      if (command === engine) {
        fs.copyFileSync(bytecode, args[args.indexOf('-o') + 1]);
        return { stdout: '', stderr: '' };
      }
      const decompiled = spawnSync(process.env.F77_JAVA, args, { encoding: 'utf8', timeout: 15000 });
      assert.equal(decompiled.status, 0, decompiled.stderr);
      return { stdout: decompiled.stdout, stderr: decompiled.stderr };
    } });
  const recovered = fs.readFileSync(output, 'utf8');
  assert.match(recovered, /local accumulator/);
  assert.match(recovered, /local computedValue\s*=\s*Index\s*\*\s*7/);
  assert.match(recovered, /local computedValue2\s*=\s*accumulator\s*\+\s*Index2/);
  const run = file => spawnSync(process.env.F77_LUA51, [file], { encoding: 'utf8', timeout: 5000 });
  const before = run(original), after = run(output);
  assert.equal(before.status, 0, before.stderr); assert.equal(after.status, 0, after.stderr);
  assert.equal(before.stdout, '63\n'); assert.equal(after.stdout, before.stdout);
});
