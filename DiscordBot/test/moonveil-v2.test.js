'use strict';

// The 2.x pass reads operands through the chunk's own decoders. These tests
// keep the two halves honest: the parts that can be checked without a process
// (parsing, site detection, splicing, escaping), and one end-to-end run against
// a real interpreter when the host has one.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runProcess } = require('../src/process-runner');

const moonveil2 = require('../src/moonveil-v2/v2');
const engine = require('../src/moonveil-engine');

const BANNER = '-- This script was generated using MoonVeil 2.0.test [https://moonveil.cc]\n';

// A chunk of the same shape as the real ones: a machine table returned from a
// `:H()` call, operands behind a cache-or-decode site, and a dispatcher that
// compares against one of them.
const CHUNK = `${BANNER}return ({
  i = {},
  j = function(self, b, c, d) self.i[d] = b - c return self.i[d] end,
  run = function(a)
    local b = a.i[7] or a:j(10, 3, 7)
    local label = "low"
    repeat
      if b < 5 then
        print(label)
        return "low"
      else
        print(b)
        return b
      end
    until false
  end,
  H = function(self) return self.run(self) end,
}):H()
`;

function luauPath() {
  const explicit = String(process.env.LUAU_BIN || '').trim();
  if (explicit && fs.existsSync(explicit)) return explicit;
  for (const dir of String(process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    const candidate = path.join(dir, 'luau');
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

test('the version comes from the banner, and 1.x is not mistaken for 2.x', () => {
  assert.equal(moonveil2.versionOf(BANNER), '2.0.test');
  assert.equal(moonveil2.versionOf('-- This script was generated using MoonVeil 2.0.5-beta\n'), '2.0.5-beta');
  assert.equal(moonveil2.versionOf('-- This script was generated using MoonVeil 1.4.5\n'), null);
  assert.equal(moonveil2.versionOf('return 1\n'), null);
});

test('a cache-or-decode site is found, and other `or` shapes are left alone', () => {
  const { table, sites } = moonveil2.collectDecodeSites(CHUNK);
  assert.ok(table, 'the machine table is located');
  assert.equal(sites.length, 1);
  assert.equal(sites[0].decoder, 'j');
  assert.deepEqual(sites[0].args, [10, 3, 7]);

  // The cache key and the decoder key differ here, so this is some other
  // construct and must not be spliced.
  const other = 'return ({\n  i = {},\n  y = function(a) return a.i[1] or a:j(1, 2, 9) end,\n  H = function(self) return 1 end,\n}):H()\n';
  assert.equal(moonveil2.collectDecodeSites(other).sites.length, 0);
});

test('inlined operands do not glue onto a neighbouring token', () => {
  const source = 'return ({\n  i = {},\n  H = function(a) local b=a.i[3]or a:j(1,2,3)if b then return b end end,\n}):H()\n';
  const { sites } = moonveil2.collectDecodeSites(source);
  assert.equal(sites.length, 1);
  const { code, inlined } = moonveil2.inlineConstants(source, sites, new Map([[0, { kind: 'N', literal: '951' }]]));
  assert.equal(inlined, 1);
  // Both neighbours are name characters, so the literal is parenthesised:
  // `b=(951)if` parses, `b=951if` does not.
  assert.match(code, /b=\(951\)if/);
});

test('decoded strings become Lua literals whatever bytes they carry', () => {
  assert.equal(moonveil2.luaString('hello'), '"hello"');
  assert.equal(moonveil2.luaString('a"b'), '"a\\"b"');
  assert.equal(moonveil2.luaString('a\\b'), '"a\\\\b"');
  assert.equal(moonveil2.luaString('\n\t'), '"\\n\\t"');
  assert.equal(moonveil2.luaString('\x00\xff'), '"\\000\\255"');
});

test('a probe line is read back as the value it names, and junk is ignored', () => {
  const sites = [{ decoder: 'j' }, { decoder: 'k' }];
  const values = moonveil2.parseProbeOutput([
    '0\tN\t-12',
    '1\tS\t6869', // "hi"
    '2\tN\t99', // out of range for two sites
    'not-a-line',
    '',
  ].join('\n'), sites);
  assert.equal(values.get(0).literal, '-12');
  assert.equal(values.get(1).literal, '"hi"');
  assert.equal(values.has(2), false);
  assert.equal(values.size, 2);
});

test('the pass refuses a chunk whose operands cannot be read', async () => {
  const error = await moonveil2.deobfuscate2(CHUNK, { luau: '' }).catch(caught => caught);
  assert.equal(error.code, 'MNV_RUNTIME_UNAVAILABLE');
});

test('a chunk with no lazy operands is a layout, not a failure', async () => {
  const source = `${BANNER}return ({\n  i = {},\n  H = function(self) return 0x2a end,\n}):H()\n`;
  const result = await moonveil2.deobfuscate2(source, {});
  assert.equal(result.layoutOnly, true);
  assert.equal(result.sites, 0);
  assert.equal(result.inlined, 0);
  assert.equal(result.complete, true);
  assert.equal(result.code, source);
});

test('a chunk with no machine table is refused with its version', async () => {
  const error = await moonveil2.deobfuscate2(`${BANNER}print("not a machine")\n`, { luau: '/bin/true' })
    .catch(caught => caught);
  assert.equal(error.code, 'MNV_V2_UNSUPPORTED');
});

test('the layout only adds whitespace, and says so', () => {
  const source = `${BANNER}return ({ j = function(a) local b=a.i[3]or a:j(10,3,7) if b<5 then print("low") else print(b) end end }):H()\n`;
  const laid = moonveil2.layout(source);
  assert.equal(moonveil2.layoutKeepsProgram(source, laid), true);
  assert.match(laid, /if b < 5 then\n/);
  // A statement boundary is where lines may end; an expression is not broken.
  assert.doesNotMatch(laid, /b = a\.i\[3\] or\n/);
});

test('the pass rewrites every operand and reports what it read', async () => {
  const calls = [];
  const result = await moonveil2.deobfuscate2(CHUNK, {
    luau: '/usr/bin/luau',
    tmpDir: os.tmpdir(),
    runProcess: async (command, args) => {
      calls.push({ command, args });
      return { code: 0, stdout: '0\tN\t7\n', stderr: '' };
    },
  });
  assert.equal(result.complete, true);
  assert.equal(result.inlined, 1);
  assert.equal(result.sites, 1);
  assert.deepEqual(result.decoders, ['j']);
  assert.equal(calls.length, 1, 'one probe process, not one per site');
  assert.match(result.code, /local b = 7\b/);
  assert.doesNotMatch(result.code, /a\.i\[7\]/);
});

test('a probe that answers nothing is not reported as a deobfuscation', async () => {
  const result = await moonveil2.deobfuscate2(CHUNK, {
    luau: '/usr/bin/luau',
    runProcess: async () => ({ code: 0, stdout: '', stderr: '' }),
  });
  assert.equal(result.complete, false);
  assert.equal(result.inlined, 0);
});

test('the rewritten chunk still runs and prints what the original printed', async (t) => {
  const luau = luauPath();
  if (!luau) return t.skip('no luau interpreter on this host');
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-test-'));
  try {
    const before = path.join(dir, 'before.lua');
    const after = path.join(dir, 'after.lua');
    await fs.promises.writeFile(before, CHUNK);
    const result = await moonveil2.deobfuscate2(CHUNK, { luau, runProcess });
    await fs.promises.writeFile(after, result.code);
    const first = await runProcess(luau, [before], { timeoutMs: 30000, maxOutputBytes: 65536 });
    const second = await runProcess(luau, [after], { timeoutMs: 30000, maxOutputBytes: 65536 });
    assert.equal(String(second.stdout), String(first.stdout));
    assert.match(String(first.stdout), /\b7\b/);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

test('the engine delivers the 2.x rewrite as a source file', async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-run-'));
  try {
    const input = path.join(dir, 'in.lua');
    const output = path.join(dir, 'out.lua');
    // The host check insists on a real file; the process itself is stubbed, so
    // this stands in for an installed interpreter.
    const luau = path.join(dir, 'luau');
    await fs.promises.writeFile(luau, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    await fs.promises.writeFile(input, CHUNK);
    const result = await engine.runMoonVeilRuntime(input, output, {
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: luau },
      // The CLI is irrelevant for 2.x, and the probe is stubbed: this test is
      // about the plumbing, not about luau being installed.
      runProcess: async () => ({ code: 0, stdout: '0\tN\t7\n', stderr: '' }),
    });
    assert.equal(result.engine, 'moonveil-2x');
    assert.equal(result.moonveilV2.inlined, 1);
    assert.equal(result.moonveilV2.sites, 1);
    assert.equal(result.moonveilV2.layoutOnly, false);
    const written = await fs.promises.readFile(output, 'utf8');
    assert.match(written, /local b = 7\b/);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

test('the structural layout puts one statement per line and indents blocks', () => {
  const source = 'return ({\n  r = function(a) local b = 1 if b > 0 then a.x = b else a.y = b end '
    + 'while b < 9 do b = b + 1 end repeat b = b - 1 until b == 0 return b end,\n}):H(...)\n';
  const laid = moonveil2.structureLayout(source);
  assert.notEqual(laid, null);
  assert.equal(moonveil2.layoutKeepsProgram(source, laid), true);
  const lines = laid.split('\n').map(line => line.trimEnd());
  // Statements inside a block get their own line, one level deeper than the
  // `if` that owns them, and `end` comes back out to that level.
  assert.ok(lines.includes('  local b = 1'));
  assert.ok(lines.includes('  if b > 0 then'));
  assert.ok(lines.includes('    a.x = b'));
  assert.ok(lines.includes('  else'));
  assert.ok(lines.includes('  end'));
  assert.ok(lines.includes('  while b < 9 do'));
  assert.ok(lines.includes('    b = b + 1'));
  assert.ok(lines.includes('  until b == 0'));
  // A long expression is never split; only statements are.
  assert.equal(lines.includes('    b = b + 1'), true);
  assert.equal(moonveil2.structureLayout('return f(a,\n b)'), 'return f(a, b)\n');
});

test('the structural layout gives up on a chunk that does not parse', () => {
  assert.equal(moonveil2.structureLayout('return ({ '), null);
});

test('a boxed read collapses to the value the box holds', () => {
  // `d = {[1] = 3, [3] = d} d[2] = d` is 2.0.5's shape: self under [2], the
  // index it wants under [1], so `X[2][X[1]]` is `X[3]`.
  const source = 'return({r=function(a)local i,d d={[1] = 3,[3] = d} d[2] = d '
    + 'i = a[1][2][a[1][1]] return d[3],i end}):H(...)';
  const collapsed = moonveil2.collapseBoxes(source);
  assert.match(collapsed, /a\[1\]\[3\]/);
  assert.doesNotMatch(collapsed, /\[2\]\[/);
});

test('the swapped box shape collapses on the same rule', () => {
  // 2.0.26 writes the same box with the keys around: self under [1], the index
  // under [3], so `X[1][X[3]]` is `X[2]`.
  const source = 'return({r=function()local d d = {[3]=2,[2]=d} d[1]=d '
    + 'return c[1][c[3]] end}):H(...)';
  const collapsed = moonveil2.collapseBoxes(source);
  assert.match(collapsed, /c\[2\]/);
});

test('a chunk with no box declaration, or with two, is left alone', () => {
  const plain = 'return a[1][2][a[1][1]]';
  assert.equal(moonveil2.collapseBoxes(plain), plain);
  const twoShapes = 'local d = {[1]=3,[3]=d} d[2]=d local e = {[5]=1,[1]=e} e[4]=e return d[2][d[1]], e[4][e[5]]';
  const out = moonveil2.collapseBoxes(twoShapes);
  assert.match(out, /d\[2\]\[d\[1\]\]/);
  assert.match(out, /e\[4\]\[e\[5\]\]/);
});

test('the parenthesis the rewrite needed is dropped once the chunk is re-spaced', () => {
  // `b =(4534)repeat` needs the group because there is no space; with spacing
  // there is no need for it.
  assert.match(moonveil2.stripGroupedNumbers('local b =(4534)repeat b = b - 1 until b == 0'), /b = 4534 repeat/);
  // A call is not a group, and `x - (-5)` would re-emit as `x--5`: a comment.
  assert.equal(moonveil2.stripGroupedNumbers('return f(5)'), 'return f(5)');
  assert.equal(moonveil2.stripGroupedNumbers('return x - (-5)'), 'return x - (-5)');
});

test('the dispatch search becomes a chain a reader can follow', () => {
  const source = 'local b = 0 while true do\n'
    + '  if b < 5 then\n'
    + '    if b < 3 then f() b = 7 else g() b = 8 end\n'
    + '  else\n'
    + '    if b < 8 then h() b = 9 else i() return end\n'
    + '  end\n'
    + 'end\n';
  const flat = moonveil2.flattenDispatch(source);
  assert.match(flat, /if b < 3 then f\(\) b = 7/);
  assert.match(flat, /elseif b < 5 then g\(\) b = 8/);
  assert.match(flat, /elseif b < 8 then h\(\) b = 9/);
  // The last interval is written out rather than left as `else`: it is the
  // same program, and `b >= 8` says which states land there.
  assert.match(flat, /elseif b >= 8 then i\(\) return end/);
  // The loop shell stays; only the search inside it is rewritten.
  assert.match(flat, /while true do/);
});

test('a dispatch that is not pure comparisons against literals is left alone', () => {
  const notLiteral = 'local b = 0 while true do if b < x then f() else g() end end';
  assert.equal(moonveil2.flattenDispatch(notLiteral), notLiteral);
  const twoVariables = 'local a, b = 0, 0 while true do if a < 3 then f() else '
    + 'if b < 4 then g() else h() end end end';
  assert.equal(moonveil2.flattenDispatch(twoVariables), twoVariables);
  const emptyBranch = 'local b = 0 while true do if b < 3 then f() else end end';
  assert.equal(moonveil2.flattenDispatch(emptyBranch), emptyBranch);
});

test('the box declaration loses its decoy once nothing reads it', () => {
  const source = 'return({r=function(a)local d d = a._["bit32"] d = {[1] = 3, [3] = d} d[2] = d '
    + 'return d[3] end}):H(...)';
  const simplified = moonveil2.simplifyBoxes(moonveil2.collapseBoxes(source));
  assert.match(simplified, /d = \{\[3\] = d\}/);
  assert.doesNotMatch(simplified, /\[1\] = 3/);
  assert.doesNotMatch(simplified, /d\[2\] = d/);
});

test('a box name that is still read at its decoy keys is left alone', () => {
  // `d[1]` is read somewhere else, so the index entry has to stay: this pass
  // does not do scope analysis and must not pretend to.
  const source = 'return({r=function(a)local d d = a._["bit32"] d = {[1] = 3, [3] = d} d[2] = d '
    + 'print(d[1]) return d[3] end}):H(...)';
  const simplified = moonveil2.simplifyBoxes(moonveil2.collapseBoxes(source));
  assert.match(simplified, /\[1\] = 3/);
});

test('a table after an equals sign keeps its space', () => {
  const laid = moonveil2.layout('local x = {1, 2}');
  assert.match(laid, /local x = \{1, 2\}/);
});

test('the branch the machine writes as `and A or B` becomes an if', () => {
  const source = 'local b, s = 0, true\ns = q > t\nb = s and 14092 or 16497\n';
  const expanded = moonveil2.expandBranches(source);
  assert.match(expanded, /if s then b = 14092 else b = 16497 end/);
  // The parenthesis the operand rewrite adds does not stop it.
  assert.match(moonveil2.expandBranches('b = s and(14092)or (16497)\n'), /b = \(?14092\)? else b = \(?16497\)?/);
});

test('a branch that is not two literals is left as the chunk wrote it', () => {
  const call = 'b = s and f() or 16497\n';
  assert.equal(moonveil2.expandBranches(call), call);
  const multi = 'a, b = s and 1 or 2\n';
  assert.equal(moonveil2.expandBranches(multi), multi);
});
