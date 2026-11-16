'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { detectClyde, deobfuscateClyde, decodeMaximumStub, peelStub, peelNested, peelCipher, liftMaskedCore } = require('../clyde_static_deob.js');

const fixture = path.join(__dirname, 'fixtures', 'stack-v2-nested.lua');
const source = fs.readFileSync(fixture, 'utf8');
const result = deobfuscateClyde(source);

assert.strictEqual(detectClyde(source).mode, 'stack-vm');
assert.strictEqual(result.success, true, result.error || 'Clyde V2 fixture did not deobfuscate');
assert.match(result.output, /__clyde_vm_op68\(/);
assert.match(result.output, /while v\d+ <= /);
assert.match(result.output, /\bprint\s*\(/);
assert.match(result.output, /\w+\(v\d+\(v\d+, 1\)\)/);
assert.ok(!result.output.includes('__UNHANDLED_'));
assert.ok(!result.output.includes('__JMP__'));

console.log('Clyde V2 nested fixture: OK');

const registerSource = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-register.lua'), 'utf8');
const registerResult = deobfuscateClyde(registerSource);
assert.strictEqual(registerResult.success, true, registerResult.error || 'Clyde V2 register fixture did not deobfuscate');
assert.match(registerResult.output, /\.insert/);
assert.match(registerResult.output, /\.concat/);

const binarySource = fs.readFileSync(path.join(__dirname, 'fixtures', 'max-v2-binary.lua'), 'utf8');
const binaryResult = deobfuscateClyde(binarySource);
assert.strictEqual(binaryResult.success, true, binaryResult.error);
assert.match(binaryResult.output, /\.concat/);
assert.match(binaryResult.output, /\bprint\s*\(/);
assert.match(binaryResult.output, /\w+\(\w+\("world", 3\)\)/);

console.log('Clyde V2 register and Maximum packed fixtures: OK');

const siteNormal = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-site-normal.lua'), 'utf8');
const siteNormalResult = deobfuscateClyde(siteNormal);
assert.strictEqual(siteNormalResult.success, true, siteNormalResult.error || 'Clyde Stack V2 site Normal did not deobfuscate');
assert.match(siteNormalResult.output, /__clyde_vm_op68\(1, 2\)/);
assert.match(siteNormalResult.output, /\bprint\s*\(/);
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
assert.strictEqual(maximumResult.success, true, maximumResult.error);
assert.match(maximumResult.output, /\bprint\s*\(/);
assert.match(maximumResult.output, /__clyde_vm_op68\(1, 2\)/);
assert.match(maximumResult.output, /return /);
console.log('Clyde Stack V2 site Maximum nested lifter: OK');

// Classification and diagnostics must not depend on the obfuscator's random
// local variable names. Renaming identifiers leaves the encoded data untouched.
assert.strictEqual(detectClyde('print("hello")').isClyde, false);
assert.strictEqual(detectClyde(siteNormal).mode, 'stack-vm');
assert.strictEqual(detectClyde(siteMaximum).mode, 'stack-max-v2');
assert.strictEqual(detectClyde(binarySource).mode, 'stack-max-v2');
let renamed = binarySource;
for (const [oldName, newName] of [['_lIl1f3', '_chunkA'], ['_0__lf4', '_chunkB'],
  ['_II1lf5', '_chunkC'], ['_0111f6', '_chunkD'], ['_l_lIfg', '_alphaA'],
  ['_l11Ofh', '_alphaB'], ['_OIIlfi', '_alphaC'], ['_1_lfk', '_keyData']]) {
  renamed = renamed.replace(new RegExp('\\b' + oldName + '\\b', 'g'), newName);
}
assert.strictEqual(detectClyde(renamed).mode, 'stack-max-v2');
const renamedResult = deobfuscateClyde(renamed);
assert.strictEqual(renamedResult.success, true, renamedResult.error);
assert.strictEqual(renamedResult.output, binaryResult.output);

const { remapOps, canonChunk, liftProgram } = require('../clyde/lift2.js');
const mappedCtx = remapOps([4, 0, 67, 0, 31, 1], { 4: 4, 67: 67, 31: 31 });
assert.deepStrictEqual(mappedCtx.ctxPositions, [1]);
assert.deepStrictEqual(canonChunk(mappedCtx.remapped, 0, new Map([[1, 1]]), 1), [4, 0, 4, 0, 31, 1]);
// A constant operand equal to 67 is not itself a CTX_LOAD.
assert.deepStrictEqual(canonChunk([4, 67, 31, 1], 0, null, 100), [4, 67, 31, 1]);
const badMark = liftProgram({ K: [], code: [47, 1, 31, 0], jumpKey: 0, ctxBits: null, protos: [] });
assert.match(badMark.bad, /CALL_DYNAMIC without a MARK/);
assert.deepStrictEqual(badMark.diagnostic, { stage: 'symbolic-execution', reason: badMark.bad, pc: 0, opcode: 47, stackDepth: 0 });
const missingUpvalue = liftProgram({ K: [], code: [37, 0, 31, 1], jumpKey: 0, ctxBits: null, protos: [] });
assert.match(missingUpvalue.bad, /missing binding for upvalue 0/);

const { execBlock } = require('../clyde/symexec.js');
const { E, render } = require('../clyde/luaemit.js');
let freshId = 0;
const ctx = { K: ['Name', 'print'], fresh: prefix => prefix + freshId++,
  slotName: i => 'v' + i, upName: i => 'u' + i,
  globalRead: name => E.name(name), closure: () => E.func([], false, []) };
const instructions = [[27], [36], [4, 0], [2], [29], [6, 0], [7, 1], [5, 0], [30, 1], [34, 1], [31, 0]]
  .map(([op, ...args], pos) => ({ op, args, pos }));
const tableOutput = render(execBlock(instructions, ctx, false).stmts);
assert.match(tableOutput, /local t\d+ = \{\}/);
assert.match(tableOutput, /t\d+\.Name = true/);
assert.doesNotMatch(tableOutput, /\{\}\s*\[/);
assert.match(tableOutput, /= print/);
assert.match(tableOutput, /\w+\(v0\)/);
console.log('Clyde classification, diagnostics and symbolic regressions: OK');

assert.throws(() => remapOps([39, 1], { 39: 39 }), /truncated opcode 39/);
const canonicalChild = liftProgram({ K: [42], code: [35, 1, 31, 1], jumpKey: 0, ctxBits: null,
  shufMap: { 4: 5, 31: 31 }, protos: [{ K: [42], C: [4, 0, 31, 1], P: [], U: [], nParams: 0, opEncoding: 'canonical' }] });
assert.strictEqual(canonicalChild.bad, null, canonicalChild.bad);
assert.match(canonicalChild.out, /return 42/);

// User-supplied fixtures cover the polymorphic Normal and Maximum forms.
const attachedNormal = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-attached-normal.lua'), 'utf8');
const normalLift = deobfuscateClyde(attachedNormal);
assert.strictEqual(detectClyde(attachedNormal).mode, 'stack-vm');
assert.strictEqual(normalLift.success, true, normalLift.error);
const normalInfo = require('../clyde_static_deob').invertStackVM(attachedNormal);
assert.strictEqual(normalInfo.ok, true, normalInfo.reason);
assert.strictEqual(normalInfo.arithmeticMode, 'live');
assert.strictEqual(normalInfo.opMap[48], 69); // shuffled SUB is explicit VM dispatch
assert.strictEqual(normalInfo.opMap[23], 75); // IDIV helper
assert.strictEqual(normalInfo.opMap[16], 76); // multi-concat helper
const alteredNormal = attachedNormal.replace('r=_O_1IOy(o,r,_IlOO16,"__concat")', 'r=_O_1IOy(r,o,_IlOO16,"__concat")');
assert.notStrictEqual(alteredNormal, attachedNormal);
assert.strictEqual(require('../clyde_static_deob').invertStackVM(alteredNormal).ok, false);

assert.match(normalLift.output, /\.insert/);
assert.match(normalLift.output, /\.concat/);
assert.match(normalLift.output, /\bprint\s*\(/);
assert.match(normalLift.output, /\w+\(\w+\("world", 3\)\)/);
assert.doesNotMatch(normalLift.output, /__clyde_unknown|__UNHANDLED_|\[object Object\]|\bnil\s*\(/);
const attachedMaximum = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-attached-maximum.lua'), 'utf8');
const maxLift = deobfuscateClyde(attachedMaximum);
assert.strictEqual(detectClyde(attachedMaximum).mode, 'stack-max-v2');
assert.strictEqual(maxLift.success, true, maxLift.error);
assert.strictEqual(maxLift.stats.mode, 'stack-max-inner-static');
assert.match(maxLift.output, /\.concat/);
assert.match(maxLift.output, /\bprint\s*\(/);
assert.match(maxLift.output, /\w+\(\w+\("world", 3\)\)/);
assert.doesNotMatch(maxLift.output, /__clyde_unknown|__UNHANDLED_|\[object Object\]|\bnil\s*\(/);
const { inspectMaskedDispatch } = require('../clyde/inner_vm/inspect.js');
assert.strictEqual(inspectMaskedDispatch('local function register(k, f) t[mask(k, m)] = f end'), null);
console.log('Attached Normal and Maximum regression fixtures: OK');

const os = require('os');
const { spawnSync } = require('child_process');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-cli-test-'));
try {
  const outputFile = path.join(tempDir, 'output.lua');
  const cli = path.join(__dirname, '..', 'cli.js');
  const maxRun = spawnSync(process.execPath, [cli, path.join(__dirname, 'fixtures', 'stack-v2-attached-maximum.lua'), '-o', outputFile, '--vm-exact'], { encoding: 'utf8' });
  assert.strictEqual(maxRun.status, 0, maxRun.stderr);
  assert.strictEqual(fs.readFileSync(outputFile, 'utf8'), require('../clyde/postprocess').restoreClydeOutput(maxLift.output).output);
  const normalRun = spawnSync(process.execPath, [cli, path.join(__dirname, 'fixtures', 'stack-v2-attached-normal.lua'), '-o', outputFile, '--vm-exact'], { encoding: 'utf8' });
  assert.strictEqual(normalRun.status, 0, normalRun.stderr);
  assert.strictEqual(fs.readFileSync(outputFile, 'utf8'), require('../clyde/postprocess').restoreClydeOutput(normalLift.output).output);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

// The opcode table is recovered from handler bodies and not their random names.
const core = peelCipher(peelNested(peelStub(attachedMaximum).inner).inner).inner;
const layout = inspectMaskedDispatch(core);
let renamedCore = core;
for (const [i, name] of [layout.table, layout.register, layout.mask].entries()) {
  renamedCore = renamedCore.replace(new RegExp('\\b' + name + '\\b', 'g'), '_renamedDispatch' + i);
}
const renamedCoreResult = liftMaskedCore(renamedCore);
assert.strictEqual(renamedCoreResult.ok, true, renamedCoreResult.reason);
assert.strictEqual(renamedCoreResult.output, maxLift.output);

// Exercise polymorphism beyond the dispatch-table identifiers: rename all
// generated-style locals while leaving literal bytes and comments unchanged.
function renameGeneratedLocals(source) {
  const ids = new Map();
  const renamed = source.replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|--\[\[[\s\S]*?\]\]|--[^\n]*|[A-Za-z_][A-Za-z0-9_]*)/g, token => {
    if (!/^_[0OIl1][A-Za-z0-9_]*$/.test(token)) return token;
    if (!ids.has(token)) ids.set(token, '_variantRenamed' + ids.size);
    return ids.get(token);
  });
  return { source: renamed, count: ids.size };
}
const polymorphicCore = renameGeneratedLocals(core);
assert.ok(polymorphicCore.count > 100);
const polymorphicResult = liftMaskedCore(polymorphicCore.source);
assert.strictEqual(polymorphicResult.ok, true, polymorphicResult.reason);
assert.strictEqual(polymorphicResult.output, maxLift.output);
for (const [sample, expected] of [[attachedNormal, normalLift], [attachedMaximum, maxLift], [binarySource, binaryResult]]) {
  const variant = renameGeneratedLocals(sample);
  assert.ok(variant.count > 20);
  const lifted = deobfuscateClyde(variant.source);
  assert.strictEqual(lifted.success, true, lifted.error);
  assert.strictEqual(lifted.output, expected.output);
}

// If an arithmetic handler's referenced operation changes, do not assume the
// old meaning just because its metamethod name still says __concat.
const alteredCore = core.replace(/(local\s+\w+=function\((\w+),(\w+)\)\s+return\s+\2)\.\.(\3\s+end)/, '$1-$4');
assert.notStrictEqual(alteredCore, core);
const alteredResult = liftMaskedCore(alteredCore);
assert.strictEqual(alteredResult.ok, false);
assert.match(alteredResult.reason, /unmapped shuffled opcode/);

const { decodeCode } = require('../clyde/inner_vm/bytecode.js');
// The CTX flag is keyed by word offset 2 (not instruction ordinal 1).
const opts = { ctxInit: 0, ctxPrime: 0x10000, jumpKey: 7 };
assert.deepStrictEqual(decodeCode([10, 9, 20, 1, 30, 1], { 10: 4, 20: 67, 30: 31 }, opts), [4, 9, 4, 1, 31, 1]);
assert.deepStrictEqual(decodeCode([90, 5, 30, 0], { 90: 32, 30: 31 }, opts), [32, 2, 31, 0]);
assert.throws(() => decodeCode([90, 6, 30, 0], { 90: 32, 30: 31 }, opts), e => e.stage === 'inner-vm-control-flow' && e.pc === 0);
assert.throws(() => decodeCode([99], {}, opts, 3), e => e.stage === 'inner-vm-opcode-map' && e.prototype === 3 && e.pc === 0);
assert.throws(() => decodeCode([10], { 10: 4 }, opts), /truncated instruction/);
const { validateLift } = require('../clyde/inner_vm/validate.js');
for (const invalid of ['local =', 'nil()', 'local x, x = 1, 2', 'local x = __clyde_unknown()', '({}).x = 1', 'goto label ::label::']) {
  assert.strictEqual(validateLift(invalid).ok, false, invalid);
}
assert.strictEqual(validateLift(maxLift.output).ok, true);
console.log('Masked handler extraction, context offsets and validation: OK');

// Opt-in integration check: only generated source is run, never protected input.
// `warn` is supplied by this local harness because the standalone Luau CLI does
// not expose Roblox APIs. It is not a Roblox execution environment.
if (process.env.LUAU_COMPILE_EXECUTABLE || process.env.LUAU_EXECUTABLE) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-luau-test-'));
  try {
    const paths = [normalLift.output, maxLift.output].map((output, i) => {
      const p = path.join(dir, `generated-${i}.luau`);
      fs.writeFileSync(p, 'local function warn(...) print(...) end\n' + output + '\n');
      return p;
    });
    if (process.env.LUAU_COMPILE_EXECUTABLE) for (const p of paths) {
      const checked = spawnSync(process.env.LUAU_COMPILE_EXECUTABLE, ['--null', p], { encoding: 'utf8', timeout: 10000 });
      assert.strictEqual(checked.status, 0, checked.stderr || checked.stdout);
    }
    if (process.env.LUAU_EXECUTABLE) {
      const runs = paths.map(p => spawnSync(process.env.LUAU_EXECUTABLE, [p], { encoding: 'utf8', timeout: 10000 }));
      for (const run of runs) assert.strictEqual(run.status, 0, run.stderr);
      assert.strictEqual(runs[0].stdout, runs[1].stdout);
      assert.match(runs[1].stdout, /Hello, world #1 Hello, world #2 Hello, world #3/);
      assert.match(runs[1].stdout, /register/);
      for (const [i, output] of [siteNormalResult.output, maximumResult.output].entries()) {
        const p = path.join(dir, `site-${i}.luau`);
        fs.writeFileSync(p, output + '\n');
        const run = spawnSync(process.env.LUAU_EXECUTABLE, [p], {encoding:'utf8', timeout:10000});
        assert.strictEqual(run.status, 0, run.stderr);
        assert.match(run.stdout, /^3\s*$/);
      }
    }
    console.log('Generated Normal and Maximum Luau integration: OK');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Parent fields must not be captured from a child whose fields occur first.
const { parseMaxProtos, invertStackMax, liftMaxProtos } = require('../clyde_static_deob.js');
const parsed = parseMaxProtos('{P={{P={},U={{1,4}},nParams=2}},U={{1,9}},nParams=3}', {kBase:0,kStep:0,codeKey:0});
assert.strictEqual(parsed.ok, true, parsed.reason);
assert.strictEqual(parsed.protos[0].nParams, 3);
assert.deepStrictEqual(parsed.protos[0].U, [[1,9]]);
assert.strictEqual(parsed.protos[0].P[0].nParams, 2);
assert.deepStrictEqual(parsed.protos[0].P[0].U, [[1,4]]);
assert.strictEqual(parseMaxProtos('{U={},U={}}', {}).ok, false);
// The shared dispatcher maps these numeric values to the verified VM handlers.
const protecth = fs.readFileSync(path.join(__dirname, 'fixtures', 'stack-v2-protecth.lua'), 'utf8');
const protectInv = invertStackMax(protecth);
assert.strictEqual(protectInv.ok, true, protectInv.reason);
assert.strictEqual(protectInv.protos.length, 23);
assert.strictEqual(protectInv.protos[7].nParams, 2);
assert.deepStrictEqual(protectInv.protos[7].U.length, 3);
assert.strictEqual(protectInv.protos[7].opEncoding, undefined);
for (const [encoded, internal] of Object.entries({8:76,16:70,24:72,38:74,41:71,43:69,46:75,49:68,57:73})) assert.strictEqual(protectInv.shufMap[encoded], internal);
assert.deepStrictEqual(protectInv.unmapped, []);
const protectLift = liftMaxProtos(protectInv);
assert.strictEqual(protectLift.bad, null, protectLift.bad);
const protectResult = deobfuscateClyde(protecth);
assert.strictEqual(protectResult.success, true, protectResult.error);
assert.match(protectResult.output, /__clyde_vm_op69/);
assert.strictEqual(validateLift(protectResult.output).ok, true);
assert.strictEqual(fs.readFileSync(path.join(__dirname, '..', 'output', 'protecth-deobfuscated.luau'), 'utf8').trimEnd(), protectResult.output);
if (process.env.LUAU_COMPILE_EXECUTABLE) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clyde-protecth-'));
  try {
    const file = path.join(dir, 'out.luau');
    fs.writeFileSync(file, protectResult.output);
    const r = spawnSync(process.env.LUAU_COMPILE_EXECUTABLE, ['--null', file], {encoding: 'utf8', timeout: 10000});
    assert.strictEqual(r.status, 0, r.stderr || r.stdout);
  } finally { fs.rmSync(dir, {recursive:true, force:true}); }
}
// Altered verified bodies must not be mapped by metamethod name alone.
const changedHelper = protecth.replace('if mm then return mm(a,b) end\nreturn op(a,b) end', 'if mm then return 999 end\nreturn op(a,b) end');
assert.notStrictEqual(changedHelper, protecth);
const rejectedHelper = deobfuscateClyde(changedHelper);
assert.strictEqual(rejectedHelper.success, false);
assert.strictEqual(rejectedHelper.stage, 'opcode-mapping');
assert.strictEqual(rejectedHelper.diagnostic, undefined); // diagnostic fields are exposed directly
assert.ok(Number.isInteger(rejectedHelper.pc));
assert.strictEqual(rejectedHelper.opcode, 43);
assert.ok(Number.isInteger(rejectedHelper.prototype));
const changedOperator = protecth.replace('local ___Il10=function(x,y) return x-y end', 'local ___Il10=function(x,y) return x+y end');
assert.notStrictEqual(changedOperator, protecth);
assert.strictEqual(deobfuscateClyde(changedOperator).success, false);
const changedMulti = protecth.replace('r=_l_0I_y(o,r,__O0_16,"__concat")', 'r=_l_0I_y(r,o,__O0_16,"__concat")');
assert.notStrictEqual(changedMulti, protecth);
assert.ok(invertStackMax(changedMulti).unmapped.includes('8'));
const shadowedType = protecth.replace('local function __lI0w(obj,name)', 'local type=function(x) return "number" end\nlocal function __lI0w(obj,name)');
assert.notStrictEqual(shadowedType, protecth);
assert.strictEqual(deobfuscateClyde(shadowedType).success, false);
const reassignedHelper = protecth.replace('local _0l_Oz=function(x,y)', '__IlI0x=function(a,b,op,name) return 0 end\nlocal _0l_Oz=function(x,y)');
assert.notStrictEqual(reassignedHelper, protecth);
assert.strictEqual(deobfuscateClyde(reassignedHelper).success, false);

// A shuffled value that happens to look canonical must not be guessed.
assert.strictEqual(require('../clyde_static_deob').remapShuffled([43], {}).badOp, 43);
console.log('Nested prototype fields and ProtectH static lift: OK');
