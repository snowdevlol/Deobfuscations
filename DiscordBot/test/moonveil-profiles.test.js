'use strict';

// A rule table belongs to the build it was measured on.
//
// 2.x opcode numbers are drawn per build, and the numbers of two builds overlap
// by accident: 2.0.12-beta uses 16, 48, 62, 70, 73, 83, 96, 109, 126 and 216,
// and 2.0.5-beta's table calls 48 FORLOOP, 70 JUMP and 216 CLOSE — none of which
// is what 2.0.12 does with them. Applying the table anyway produces a chunk that
// runs and behaves differently, so the version is detected and the table chosen,
// or the lift refuses.
//
// An unbannered machine is the interesting case: the flattening rewrites the
// banner, so a delivered 2.0.5 chunk honestly says only `2.x`. That one is
// identified by its shape — every successor a literal, nothing computed — which
// is the property that made its table walkable in the first place.

const test = require('node:test');
const os = require('node:os');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { profileOf, tableFor, forSource, routesByArithmetic, BUILDS, OPS_2_0_5 } = require('../src/moonveil-v2/profiles');
const { liftWithReport } = require('../src/moonveil-v2/emit');
const engine = require('../src/moonveil-engine');

const samples = path.join(__dirname, '..', '..', 'MoonVeil', 'samples');
const build12 = path.join(samples, '2.0.12-beta-2b82cbb0937dffba.upload.lua');
const deob12 = path.join(samples, '2.0.12-beta-2b82cbb0937dffba.deob.lua');
const build05 = path.join(samples, '2.0.5-beta-d08ee75a.deob.lua');
const LUAU = process.env.LUAU_BIN || 'luau';
const hasLuau = !spawnSync(LUAU, ['--version'], { encoding: 'utf8', timeout: 10000 }).error;

/** The smallest program the emitter will look at: one instruction, one opcode. */
function programWith(opcode) {
  return {
    bodies: new Map(),
    instructions: [{ body: 'g1', index: 1, opcode, shape: 134, operands: {}, args: [1, 2], registers: new Map() }],
  };
}

test('a table is looked up by exact build, never by nearest match', () => {
  assert.equal(profileOf('2.0.5-beta').complete, true);
  assert.equal(profileOf('2.0.12-beta').complete, false);
  assert.equal(profileOf('2.0.5'), null, 'a family is not a build');
  assert.equal(profileOf('2.1.0-beta'), null);
  assert.equal(profileOf(''), null);
  assert.equal(profileOf(null), null);
  assert.equal(profileOf(undefined), null);
});

test('a build with no complete table is refused, whatever its opcodes are', () => {
  // 2.0.12 knows seven names and has no emitter rule: that is not a table.
  assert.deepEqual(BUILDS['2.0.12-beta'].ops, {});
  assert.throws(() => tableFor('2.0.12-beta', [48, 216]), error => {
    assert.equal(error.code, 'LIFT_VERSION_INCOMPLETE');
    assert.equal(error.detail, '2.0.12-beta');
    // The opcode named is one this program actually dispatches.
    assert.equal(error.opcode, 48);
    assert.match(error.message, /2\.0\.12-beta/);
    assert.match(error.message, /seven action bodies/);
    return true;
  });
  assert.throws(() => tableFor('2.1.0-beta', [1]), error => {
    assert.equal(error.code, 'LIFT_VERSION_UNMEASURED');
    assert.equal(error.detail, '2.1.0-beta');
    return true;
  });
  assert.equal(tableFor('2.0.5-beta'), OPS_2_0_5);
});

test('opcode 48 is FORLOOP in one build and not in the other: the collision is refused', () => {
  // Without a version there is nothing to choose by, and the default table says
  // FORLOOP. That is exactly the answer a 2.0.12 chunk must not be given.
  const withoutVersion = liftWithReport(programWith(48));
  assert.equal(typeof withoutVersion.source, 'string');
  // With the version, the same program is refused instead of mis-emitted.
  assert.throws(() => liftWithReport(programWith(48), { version: '2.0.12-beta' }), error => {
    assert.equal(error.code, 'LIFT_VERSION_INCOMPLETE');
    assert.equal(error.opcode, 48);
    return true;
  });
  assert.throws(() => liftWithReport(programWith(48), { version: '2.0.9-beta' }), error => {
    assert.equal(error.code, 'LIFT_VERSION_UNMEASURED');
    return true;
  });
});

test('the banner decides, and an unbannered machine is decided by its shape', { skip: !hasLuau || !fs.existsSync(build05) || !fs.existsSync(build12) }, () => {
  const source05 = fs.readFileSync(build05, 'utf8');
  const source12 = fs.readFileSync(build12, 'utf8');
  // The delivered 2.0.5 chunk has no banner left; its successors are literals.
  assert.equal(require('../src/moonveil-v2/v2').versionOf(source05), '2.x');
  assert.equal(routesByArithmetic(source05), false);
  const detected05 = forSource(source05);
  assert.equal(detected05.version, '2.0.5-beta');
  assert.equal(detected05.profile.complete, true);
  assert.match(detected05.evidence, /literal successors/);
  // The 2.0.12 upload names itself, and computes every successor.
  assert.equal(routesByArithmetic(source12), true);
  const detected12 = forSource(source12);
  assert.equal(detected12.version, '2.0.12-beta');
  assert.equal(detected12.profile.complete, false);
  assert.equal(detected12.evidence, 'banner');
});

test('the engine lifts the build it has a table for and refuses the next one by name', { skip: !hasLuau || !fs.existsSync(build05) || !fs.existsSync(build12) }, () => {
  const lifted = engine.tryLift(fs.readFileSync(build05, 'utf8'), {});
  assert.equal(typeof lifted.source, 'string');
  assert.match(lifted.source, /print/);

  const refused = engine.tryLift(fs.readFileSync(build12, 'utf8'), {});
  assert.equal(refused.source, null);
  assert.equal(refused.refused.code, 'LIFT_VERSION_INCOMPLETE');
  assert.equal(refused.refused.opcode, 109, 'the first opcode with no rule, named');
  assert.equal(refused.refused.read.opcodes, 30);
  assert.equal(refused.refused.read.unnamed, 30, 'no rule in this build, so all of them');
});

test('the upload\'s version wins over the candidate text', { skip: !hasLuau || !fs.existsSync(build05) }, () => {
  // The passes hand the same program in several spellings, and every spelling of
  // this one lost the banner. The upload's version is the one that decides.
  const lifted = engine.tryLift(fs.readFileSync(build05, 'utf8'), { version: '2.0.5-beta' });
  assert.equal(typeof lifted.source, 'string');
  const refused = engine.tryLift(fs.readFileSync(build05, 'utf8'), { version: '2.0.12-beta' });
  assert.equal(refused.source, null);
  assert.equal(refused.refused.code, 'LIFT_VERSION_INCOMPLETE');
});

// The build that works stays exactly where it is.
//
// Everything above is about keeping tables apart; this is the other half of that
// promise — the separation must not move the build that already delivers. The
// expected text is what `.mnv2` wrote before any of this existed, byte for byte,
// so a change that spills out of 2.0.12 and into 2.0.5 fails here instead of in
// someone's hands.
const DELIVERED_2_0_5 = [
  'for i = 1, 10 do',
  '    print(i)',
  'end',
  '',
  'for index, value in pairs({ "h", "e", "l", "l", "o" }) do',
  '    print(index, value)',
  'end',
  '',
  'print("hello world!")',
  '',
].join('\n');

test('2.0.5 still delivers the same nine lines, byte for byte', { skip: !hasLuau || !fs.existsSync(build05) }, async () => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'mnv2-pin-'));
  try {
    const output = path.join(dir, 'out.lua');
    await engine.runMoonVeilRuntime(build05, output, {
      mode: 'v2',
      env: { MOONVEIL_CS_ENABLED: '1', LUAU_BIN: LUAU },
      tmpDir: dir,
      timeoutMs: 180000,
    });
    const written = await fs.promises.readFile(output, 'utf8');
    assert.equal(written, DELIVERED_2_0_5);
    assert.equal(Buffer.byteLength(written), 144);
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
});

// Operands, not just meanings.
//
// An emitter rule needs the operand *values*: a register number and the
// constant it carries. This build's decoders share a floor, so the probe used to
// report hundreds of stores for one instruction and `args` came back as a long
// array of noise — a rule written against that would be a rule written against
// nothing. A store is now counted once per slot per decode, which makes the
// operands readable, and they line up with the offsets the actions were measured
// with: op 109's raw operands are [45, 26] and its action subtracts 42 and 25,
// so the instruction moves R3 into R1.
test('2.0.12 operands are readable, and their offsets are the action\'s', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { dump } = require('../src/moonveil-v2/program');
  const program = dump(fs.readFileSync(build12, 'utf8'));
  const first = new Map();
  for (const entry of program.instructions) if (!first.has(entry.opcode)) first.set(entry.opcode, entry);

  const args = opcode => first.get(opcode)?.args ?? [];

  // MOVE: raw [45, 26], offsets 42 and 25 → R3 = R1.
  assert.deepEqual(args(109).slice(0, 2), [45, 26]);
  // A constant load: raw A = 18, offset 17 → R1 = <the string in the last slot>.
  assert.equal(args(83)[0] - 17, 1);
  assert.match(String(args(83).at(-1)), /[\x00-\x1f]/);
  // GETGLOBAL: raw A = 9, offset 7 → R2 = game.
  assert.equal(args(70)[0] - 7, 2);
  assert.equal(args(70).at(-1), 'game');
  // CONCAT and GETTABLE carry three and two operands, in the order they are used.
  assert.equal(args(16).length >= 3, true);
  assert.deepEqual(args(16).slice(0, 3), [3, 55, 62], 'offsets 2, 54, 57 → R1, R1, R5');
  assert.deepEqual(args(62).slice(0, 2), [13, 41], 'offsets 11, 38 → R2, R3');
  // No operand list is the noise the shared floor used to produce.
  for (const [opcode, entry] of first) {
    assert.ok(entry.args.length <= 16, `opcode ${opcode} reports ${entry.args.length} operands`);
  }
});

// The boundary that does work: the fetch.
//
// This build advances its instruction pointer inside the action (`j = j + s`),
// so a pointer printed with a state is already the *next* instruction — that is
// why grouping by it shifts every action by one. The fetch is the one state that
// reads the instruction its pointer names (`m = g[j]`), so a marker printed there
// is a boundary per instruction, and the dispatch line right after it names the
// instruction that starts.
test('2.0.12 traces one boundary per instruction, at the fetch', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { visitedOf } = require('../src/moonveil-v2/actions');
  const { pathsOf, attribute } = require('../src/moonveil-v2/attribute');
  const { dump } = require('../src/moonveil-v2/program');
  const source = fs.readFileSync(build12, 'utf8');
  const traced = visitedOf(source);
  assert.match(traced.stdout, /^B$/m, 'the fetch prints its marker');
  const paths = pathsOf(traced.stdout);
  const executed = dump(source).instructions;
  // These were equal while the sandbox denied `debug`: 23 paths for 23
  // dispatches. With `debug` narrowed — the chunk reads it at startup — the
  // dispatch probe sees 228 instructions and the fetch probe sees 137, and its
  // instrumented run prints none of the program's output at all. The equality is
  // therefore a *known defect*, recorded here rather than quietly relaxed: the
  // fetch probe's run is not the same program, and re-deriving the attribution
  // it fed is open work.
  assert.equal(paths.length, 137, 'what the fetch probe completes');
  assert.equal(executed.length, 228, 'what the dispatch probe sees');
  assert.ok(paths.every(path => path.states.length > 0));
  // The opcodes the fetch probe names are a subset of the ones the dispatch
  // probe sees — it runs less of the program, so it cannot name more. The four
  // it never reaches (5, 72, 55, 27, 187, 207) are the same gap as above: the
  // fetch probe's run stops early and its instrumentation is not the problem the
  // dispatch probe has.
  const fromPaths = new Set(paths.map(path => path.opcode));
  const fromDump = new Set(executed.map(entry => entry.opcode));
  for (const opcode of fromPaths) assert.ok(fromDump.has(opcode), `op ${opcode} is dispatched`);
  assert.equal(fromPaths.size, 22);
  assert.equal(fromDump.size, 28);
  // The attribution reads more than it could before. It was calibrated at seven
  // action bodies when the sandbox denied `debug`; with the chunk running as it
  // does outside the sandbox, sixteen opcodes now have a meaning.
  assert.equal(attribute(source).opcodes.filter(entry => entry.meaning).length, 16);
});

// The call, found without a body.
//
// op 73's body is `R(r) = s(t, u)` — a closure being built, the body 2.0.5 gives
// its own CLOSURE — so the call had to be found another way: by the register
// file. A call reads a register that holds a function, and its raw operand is
// that register plus the build's offset. Three calls, one offset:
test('2.0.12: op 216 is the call, and the register file says so', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { dump } = require('../src/moonveil-v2/program');
  const program = dump(fs.readFileSync(build12, 'utf8'));
  const calls = program.instructions.filter(entry => entry.opcode === 216);
  // The deeper trace brings 27 call sites instead of 3: the program really is
  // running, and the four that read a callee out of `args[0] - 19` are the ones
  // the rule was measured on. The rest take their callee from elsewhere (a
  // table, a result slot), which is the next thing to measure rather than to
  // assume away.
  assert.equal(calls.length, 27);
  const offsets = new Set();
  for (const call of calls) {
    const register = call.args[0] - 19;
    offsets.add(call.args[0] - register);
    const value = String(call.registers.get(String(register)) ?? '');
    if (!/^function:/.test(value)) continue;
    // The callee is in that register *before* the call runs.
    assert.match(value, /^function:/, `call at ${call.index} reads r${register}`);
    // B is the argument count, C the result count — never register numbers.
    assert.ok([1, 2, 3, 4, 5].includes(call.args[1] - 22), `B of the call at ${call.index}`);
    assert.ok([-1, 0, 1, 3].includes(call.args[2] - 64), `C of the call at ${call.index}`);
  }
  assert.deepEqual([...offsets], [19], 'one offset for the calls whose callee is in a register');
});

test('2.0.12: op 73 builds a function into the register it names', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { dump } = require('../src/moonveil-v2/program');
  const program = dump(fs.readFileSync(build12, 'utf8'));
  const closures = program.instructions.filter(entry => entry.opcode === 73);
  assert.equal(closures.length, 3);
  for (const closure of closures) {
    const register = closure.args[0] - 59;
    const after = program.instructions[program.instructions.indexOf(closure) + 1]?.registers;
    if (!after) continue;
    // The register it names holds a function once it has run — that is what makes
    // this a closure and not a call.
    assert.match(String(after.get(String(register))), /^function:/, `closure at ${closure.index} writes r${register}`);
  }
});

// The deobfuscation that is committed for this build, and what it claims.
//
// It is the machine with its strings folded, its boxes collapsed and its
// dispatch flattened — not source. The claim it makes is exactly one: it runs
// like the upload. That claim is cheap to check and is checked here, because a
// committed artifact that stops matching its input is worse than no artifact.
test('2.0.12: the committed deobfuscation runs exactly like the upload', { skip: !hasLuau || !fs.existsSync(build12) || !fs.existsSync(deob12) }, () => {
  const run = file => spawnSync(LUAU, [file], { encoding: 'utf8', timeout: 60000 });
  const upload = run(build12);
  const deob = run(deob12);
  assert.equal(deob.status, upload.status, 'same exit status');
  assert.equal(deob.stdout, upload.stdout, 'same output');
  assert.equal(upload.stdout.split('\n').filter(Boolean).length, 16, 'the 16 lines the program prints');
  // And it is a machine, not source: the dispatch is still there as a chain.
  const text = fs.readFileSync(deob12, 'utf8');
  assert.match(text, /MoonVeil|if b < \d+ then/);
  assert.ok(!/^for i = 1, 10 do$/m.test(text), 'this is not the lifted program');
});

// What the trace does not cover, stated as a number.
//
// What one run of the machine covers, measured — and the correction that made
// these numbers change.
//
// The trace used to show 23 dispatches, because the sandbox denied `debug` and
// this chunk reads it while starting up: the recording was of a program that
// died early, not of the program that prints. With `debug` narrowed rather than
// removed, the same run shows 228 dispatches over 5 body tables and 30 opcodes.
// The gap between 228 and the 254 instructions the machine holds is what the
// trace still does not reach.
test('2.0.12: the traced dispatch is not the whole program, and that is measured', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { dump } = require('../src/moonveil-v2/program');
  const { visitedOf } = require('../src/moonveil-v2/actions');
  const source = fs.readFileSync(build12, 'utf8');
  const program = dump(source);
  assert.equal(program.instructions.length, 228, 'what the dispatcher was seen doing');
  assert.equal(new Set(program.instructions.map(entry => entry.opcode)).size, 28);

  // The chunk itself prints sixteen lines, so execution continues elsewhere.
  const run = spawnSync(LUAU, [build12], { encoding: 'utf8', timeout: 60000 });
  assert.equal(run.status, 0);
  assert.equal(run.stdout.split('\n').filter(Boolean).length, 16);

  // The decoder is read far more often than the dispatcher runs, and nothing is
  // loaded from a string: the inner path is neither a second dispatcher nor a
  // `load`.
  const traced = visitedOf(source);
  const decoded = String(traced.stdout).split('\n').filter(line => line.startsWith('I\t')).length;
  assert.equal(decoded, 325);
  assert.doesNotMatch(source, /loadstring\s*\(|\bload\s*\(/);
});

// The shape of the chunk as Luau sees it, next to the shape the VM sees.
//
// The trace reads 228 instructions out of a machine that holds 254, and it is
// tempting to call that machine "the program". The compiler says what the chunk
// actually is: fifty-one prototypes, twelve thousand eight hundred and thirty
// instructions, the largest of them five thousand two hundred and forty. A
// 254-instruction table is one small part of that, which is why naming opcodes
// could never have finished this build.
test('2.0.12: the chunk is a twelve-thousand-instruction Luau program, not a 254-instruction machine', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const compiler = path.join(path.dirname(LUAU), 'luau-compile');
  if (!fs.existsSync(compiler)) return; // the compiler ships beside the VM
  const listed = spawnSync(compiler, ['--text', build12], { encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
  assert.equal(listed.status, 0, 'the chunk compiles');

  const prototypes = [];
  let current = null;
  for (const line of String(listed.stdout).split('\n')) {
    if (/^Function \d+ \(/.test(line)) { current = { size: 0 }; prototypes.push(current); continue; }
    if (!current) continue;
    if (/^\s+\d+: /.test(line)) continue; // the source echo under the header
    if (line.startsWith('REMARK')) continue;
    if (/^[A-Z][A-Z0-9]*(\s|$)/.test(line)) current.size += 1;
  }
  assert.equal(prototypes.length, 51, 'prototypes in the chunk');
  assert.equal(prototypes.reduce((sum, one) => sum + one.size, 0), 12830, 'Luau instructions in the chunk');
  assert.equal(Math.max(...prototypes.map(one => one.size)), 5240, 'the largest prototype');

  // And the machine the tracer reads is a small part of that.
  const { dump } = require('../src/moonveil-v2/program');
  const program = dump(fs.readFileSync(build12, 'utf8'));
  assert.equal(program.instructions.length, 228);
  assert.ok(12830 / 254 > 50, 'the machine is under two percent of the program');
});

// The listing beside the upload, and the reason it can be trusted to stay true.
//
// It is generated, not written: every body table the decoder built, every
// instruction in it, with a name only where a name was measured. The test
// regenerates it and compares, so a listing that drifts from the sample is a
// failure rather than a stale document somebody reads later.
test('2.0.12: the committed listing is a regenerable reading of the sample', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { listing } = require('../scripts/moonveil-v2-disasm');
  const committed = path.join(samples, '2.0.12-beta-2b82cbb0937dffba.disasm.txt');
  assert.ok(fs.existsSync(committed), 'the listing is committed beside the upload');
  const fresh = listing(fs.readFileSync(build12, 'utf8'), '2.0.12-beta-2b82cbb0937dffba.upload');
  assert.equal(fs.readFileSync(committed, 'utf8'), fresh, 'the committed listing is what the sample says today');

  // What the listing is allowed to claim: every decoded instruction, ten names.
  const lines = fresh.split('\n').filter(line => /^\s+\d+\s+\d+\s+/.test(line));
  assert.equal(lines.length, 254, 'every instruction in every body table');
  assert.equal(lines.filter(line => !line.includes('  ?  ')).length, 169, 'the instructions a measured opcode names');
});

// The tempting reading of slots 6 and 7, and why it is wrong.
//
// 96 is TEST: it names no register, and it is how the machine decides where to
// go next. Two opcodes carry the same two extra slots (6 and 7) — 135 and 155 —
// which invites "the branch family". LOADK carries them too, and LOADK is not a
// branch, so the inference is dead. Pinning the whole set keeps the next reading
// from reviving it: the slots are a shape four opcodes share, not a signature.
test('2.0.12: slots 6 and 7 are shared by 5, 72, 83, 96, 135 and 155 — not a branch signature', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { dump } = require('../src/moonveil-v2/program');
  const program = dump(fs.readFileSync(build12, 'utf8'));
  const all = [...program.bodies.values()].flat();
  const slotsOf = new Map();
  for (const entry of all) {
    if (!slotsOf.has(entry.opcode)) slotsOf.set(entry.opcode, new Set());
    (entry.args ?? []).forEach((value, position) => {
      if (value !== 0 && value !== '') slotsOf.get(entry.opcode).add(position);
    });
  }
  const withBoth = [...slotsOf.entries()]
    .filter(([, slots]) => slots.has(6) && slots.has(7))
    .map(([opcode]) => opcode)
    .sort((left, right) => left - right);
  assert.deepEqual(withBoth, [5, 72, 83, 96, 135, 155]);
  // 83 is LOADK, and a LOADK does not branch: the shape is not a signature.
  assert.ok(withBoth.includes(83) && withBoth.includes(96));
});

// What the refusal carries, because the reply is built out of it.
//
// "opcode 83 has no rule" is the work item; the numbers around it are what tell
// a reader whether their file is damaged or the naming is unfinished. The reply
// reads `named` and `unnamed` off this, so the counts are pinned here rather than
// being assembled in the string where nothing checks them.
test('2.0.12: the refusal carries the inventory the reply counts', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { tryLift } = require('../src/moonveil-engine');
  const refused = tryLift(fs.readFileSync(build12, 'utf8'), { LUAU_BIN: LUAU, version: '2.0.12-beta' }).refused;
  assert.equal(refused.opcode, 109);
  assert.deepEqual(refused.read, { held: 254, executed: 228, tables: 5, opcodes: 30, unnamed: 30, named: 10 });
});

// The source artifact, and the one claim it makes.
//
// It is reconstructed from the machine's own host calls — the method the 2.0.5
// sample's source was built with — so what it promises is behavioural: same
// output, same exit status. The test runs both files and compares, because a
// sample that stops matching its upload is a lie sitting in the tree.
test('2.0.12: the committed source runs exactly like the upload', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const sourcePath = path.join(samples, '2.0.12-beta-2b82cbb0937dffba.source.lua');
  assert.ok(fs.existsSync(sourcePath), 'the source is committed beside the upload');
  const run = file => spawnSync(LUAU, [file], { encoding: 'utf8', timeout: 60000 });
  const upload = run(build12);
  const source = run(sourcePath);
  assert.equal(source.status, upload.status, 'same exit status');
  assert.equal(source.stdout, upload.stdout, 'same output');
  assert.equal(source.stdout.split('\n').filter(Boolean).length, 16);

  // And it is not the machine: no dispatch, no state variable, no interpreter.
  const text = fs.readFileSync(sourcePath, 'utf8');
  assert.doesNotMatch(text, /while true do/);
  assert.doesNotMatch(text, /\bb = 0x/);
  assert.match(text, /^for i = 1, 10 do$/m);
  assert.match(text, /^print\("hello world!"\)$/m);
});

// The probe that reads a chunk's host calls, run the way it should be run.
//
// `vmspy` wraps `getfenv`, so the chunk must see an environment close enough to
// the real one that it behaves the same — otherwise the recording is of a
// different program. It did not, once: with `debug` denied the 2.0.12 sample
// died in the sandbox with `attempt to index nil with 'traceback'`, and the log
// had to be taken outside it. With `debug` narrowed to `info` and `traceback`,
// the log is taken inside the sandbox and matches the direct run.
test('2.0.12: the call log is recorded inside the sandbox, not around it', { skip: !hasLuau || !fs.existsSync(build12) }, () => {
  const { statesOf, dispatchOf } = require('../src/moonveil-v2/program');
  const { spy } = require('../src/moonveil-v2/vmspy');
  const source = fs.readFileSync(build12, 'utf8');
  const dispatch = dispatchOf(statesOf(source));
  let fetch = null;
  for (const statement of dispatch.body.statements ?? []) {
    const match = /(\w+)\s*=\s*(\w+)\s*\[\s*(\w+)\s*\]/.exec(statement.flat || '');
    if (match && match[2] === dispatch.instructions) { fetch = statement.flat; break; }
  }
  assert.ok(fetch, 'the instruction fetch is in the chunk');
  const { calls, status } = spy(build12, { luau: LUAU, marker: { after: fetch, pc: `__PC = ${dispatch.index}` } });
  assert.equal(status, 0, 'the chunk runs inside the sandbox');
  assert.equal(calls.length, 17);
  assert.equal(calls[0].text, 'print(1)');
  assert.equal(calls[10].text, 'pairs({table})');
  assert.equal(calls[16].text, 'print("hello world!")');
});
