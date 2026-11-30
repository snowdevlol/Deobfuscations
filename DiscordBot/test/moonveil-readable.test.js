'use strict';

// The lift writes the machine's registers; this writes a program. Each rewrite
// here is one a reader can check by eye, and the engine proves the result by
// running it, so what these tests pin is the rewrite itself: the loop variable
// is named for the loop, the slot nothing reads is not declared, and a register
// that only held `print` is not a variable at all.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const {
  readable, dropUnitStep, dropForDeclarations, nameRegisters, dropUnusedLocals, inlineTemporaries,
} = require('../src/moonveil-v2/readable');

// What the lift produces for the 2.0.5-beta sample, verbatim.
const LIFTED = [
  'local r1, r4, r5',
  'for r1 = 1, 10, 1 do',
  '    print(r1)',
  'end',
  'for r4, r5 in pairs({ "h", "e", "l", "l", "o" }) do',
  '    print(r4, r5)',
  'end',
  'print("hello world!")',
].join('\n');

const TIDY = [
  'for i = 1, 10 do',
  '    print(i)',
  'end',
  '',
  'for index, value in pairs({ "h", "e", "l", "l", "o" }) do',
  '    print(index, value)',
  'end',
  '',
  'print("hello world!")',
].join('\n');

test('the lifted sample becomes the program it is', () => {
  const { code, steps } = readable(LIFTED);
  assert.equal(code, TIDY);
  assert.deepEqual(steps, ['unit-for-step', 'loop-declarations', 'register-names', 'block-spacing']);
});

test('a numeric loop step is written only when it is not 1', () => {
  assert.equal(dropUnitStep('for i = 1, 10, 1 do'), 'for i = 1, 10 do');
  // A step that is not 1 is the program: it stays.
  assert.equal(dropUnitStep('for i = 1, 10, 2 do'), 'for i = 1, 10, 2 do');
  // The bounds can hold commas of their own.
  assert.equal(dropUnitStep('for i = f(1, 2), g(3, 4), 1 do'), 'for i = f(1, 2), g(3, 4) do');
  assert.equal(dropUnitStep('for i = 1, 10, 1.0 do'), 'for i = 1, 10, 1.0 do');
});

test('loop variables are named for the loop they belong to', () => {
  const numeric = nameRegisters(['for r1 = 1, 10 do', '    print(r1)', 'end'].join('\n'));
  assert.match(numeric, /for i = 1, 10 do/);
  assert.match(numeric, /print\(i\)/);

  // Nested numeric loops take the next counter rather than the same one.
  const nested = nameRegisters([
    'for r1 = 1, 10 do', '    for r2 = 1, 3 do', '        print(r1, r2)', '    end', 'end',
  ].join('\n'));
  assert.match(nested, /for i = 1, 10 do/);
  assert.match(nested, /for j = 1, 3 do/);
  assert.match(nested, /print\(i, j\)/);

  // A generic loop over `pairs` carries a key and a value, and says so.
  assert.match(nameRegisters('for r4, r5 in pairs(t) do print(r4, r5) end'), /for index, value in pairs\(t\)/);
  assert.match(nameRegisters('for r4, r5 in ipairs(t) do print(r4, r5) end'), /for index, value in ipairs\(t\)/);
  // An iterator that is not a pair iterator keeps the neutral names.
  assert.match(nameRegisters('for r4, r5 in next, t do print(r4, r5) end'), /for key, value in next, t/);
});

test('a slot nothing reads is not declared', () => {
  assert.equal(dropUnusedLocals(['local r1, r4, r5', 'print("hi")'].join('\n')), 'print("hi")');
  // A name that is read keeps its declaration.
  assert.match(dropUnusedLocals(['local a, b', 'print(b)'].join('\n')), /local b/);
});

test('a loop variable does not need a slot declared above it', () => {
  const named = dropForDeclarations(['local r1, r4, r5', 'for r1 = 1, 3 do print(r1) end'].join('\n'));
  assert.equal(named, 'for r1 = 1, 3 do print(r1) end');
  // Read outside the loop: the slot is real and stays.
  const kept = dropForDeclarations(['local r1', 'print(r1)', 'for r1 = 1, 3 do print(r1) end'].join('\n'));
  assert.match(kept, /^local r1$/m);
});

test('a register that only held a value is written where it was read', () => {
  assert.equal(inlineTemporaries(['f = print', 'f("hi")'].join('\n')), 'print("hi")');
  assert.equal(inlineTemporaries(['greeting = "hi"', 'print(greeting)'].join('\n')), 'print("hi")');
  // Two readers: the value would be duplicated, so the name stays.
  assert.match(inlineTemporaries(['f = print', 'f(1)', 'f(2)'].join('\n')), /^f = print$/m);
  // Assigned twice: not a temporary.
  assert.match(inlineTemporaries(['x = 1', 'x = 2', 'print(x)'].join('\n')), /^x = 1$/m);
  // A call is not a value.
  assert.match(inlineTemporaries(['x = f(1)', 'g(x)'].join('\n')), /^x = f\(1\)$/m);
});

test('the tidied program is still the same program', (t) => {
  const binary = process.env.LUAU_BIN || 'luau';
  if (spawnSync(binary, ['--version'], { encoding: 'utf8', timeout: 10000 }).error) {
    return t.skip('luau is not installed');
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mnv-readable-'));
  try {
    const run = source => {
      const file = path.join(dir, 'chunk.lua');
      fs.writeFileSync(file, `${source}\n`);
      return spawnSync(binary, [file], { encoding: 'utf8', timeout: 60000 });
    };
    const before = run(LIFTED);
    const after = run(readable(LIFTED).code);
    assert.equal(after.stdout, before.stdout);
    assert.equal(after.status, before.status);
    assert.match(after.stdout, /hello world!/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
