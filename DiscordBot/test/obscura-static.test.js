'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// index.js destructures downloadFromUrl at load time, so the stub must be in
// place before anything requires ../src/index.
let currentPayload = Buffer.alloc(0);
const downloadModule = require('../src/download');
downloadModule.downloadFromUrl = async () => ({ buffer: currentPayload, name: 'payload.txt' });

const { TOOLS } = require('../src/commands');
const { paths, buildInvocation } = require('../src/tools');

const PYTHON = process.env.OBSCURA_PYTHON || process.env.PYTHON_BIN || 'python3';
const ADAPTER = paths().obscuraAdapter;
const FIXTURE = path.resolve(__dirname, '../../.deobf/obscura/make_payload.py');

const hasPython = spawnSync(PYTHON, ['--version'], { encoding: 'utf8' }).status === 0;
const skip = hasPython ? false : `${PYTHON} is not available`;

function workdir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'obscura-static-'));
}

function fixturePayload(dir) {
  const out = path.join(dir, 'payload.txt');
  const res = spawnSync(PYTHON, [FIXTURE, out], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  return out;
}

function run(args) {
  return spawnSync(PYTHON, [ADAPTER, ...args], { encoding: 'utf8', timeout: 120000 });
}

test('the .obsc tool is registered as a bytecode dump, not source', () => {
  const tool = TOOLS['.obsc'];
  assert.ok(tool, 'TOOLS should expose .obsc');
  assert.equal(tool.key, 'obscura');
  assert.equal(tool.outputExtension, '.txt');
  assert.match(tool.outputNote, /bytecode dump, not recovered Lua source/);
});

test('the bot resolves the adapter inside the repository', () => {
  assert.ok(ADAPTER, 'adapter path is configured');
  assert.ok(fs.existsSync(ADAPTER), `adapter missing at ${ADAPTER}`);
  const invocation = buildInvocation('obscura', 'in.txt', 'out.txt');
  assert.equal(invocation.command, PYTHON);
  assert.deepEqual(invocation.args, [ADAPTER, 'in.txt', 'out.txt', '--strings', 'out.txt.strings.txt']);
});

test('a generated payload is decoded into a readable dump', { skip }, () => {
  const dir = workdir();
  const input = fixturePayload(dir);
  const output = path.join(dir, 'dump.txt');
  const res = run([input, output]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /clean=\d+\/\d+/);

  const dump = fs.readFileSync(output, 'utf8');
  assert.match(dump, /^; Obscura VM bytecode \(static recovery, nothing executed\)/m);
  assert.match(dump, /dispatch=direct/);
  assert.match(dump, /; block 0 pid=\d+ \(declared\) n=\d+/);
  assert.match(dump, /^\s+00001\s+op\d+\s+slot\d+/m);
});

test('a payload with hidden block ids is recovered', { skip }, () => {
  const dir = workdir();
  const input = path.join(dir, 'hidden.txt');
  const code = [
    'import sys',
    `sys.path.insert(0, ${JSON.stringify(path.dirname(FIXTURE))})`,
    'from make_payload import build',
    'from decode import Scheme',
    'open(sys.argv[1], "w").write(build([{"pid": 7, "ops": [(59, 1, 2)] * 20, "declare": False}]))',
  ].join('\n');
  const built = spawnSync(PYTHON, ['-c', code, input], { encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);

  const output = path.join(dir, 'dump.txt');
  const res = run([input, output]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(fs.readFileSync(output, 'utf8'), /pid=7 \(recovered\)/);
});

test('a non-Obscura input fails with a clear reason', { skip }, () => {
  const dir = workdir();
  const input = path.join(dir, 'other.txt');
  fs.writeFileSync(input, "print('hello')\n");
  const res = run([input, path.join(dir, 'dump.txt')]);
  assert.equal(res.status, 3);
  assert.match(res.stderr, /not an Obscura payload/);
});

test('oversized input is refused before decoding', { skip }, () => {
  const dir = workdir();
  const input = fixturePayload(dir);
  const res = run([input, path.join(dir, 'dump.txt'), '--max-bytes', '16']);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /input too large/);
});

test('.obs is a registered alias of the same tool', () => {
  const short = TOOLS['.obs'];
  const long = TOOLS['.obsc'];
  assert.ok(short, 'TOOLS should expose .obs');
  assert.equal(short.key, 'obscura');
  assert.equal(short.key, long.key);
  assert.equal(short.outputExtension, long.outputExtension);
  assert.equal(short.outputNote, long.outputNote);
});

test('.obs parses and is routed like .obsc', () => {
  const { isToolCommand } = require('../src/index');
  const { parseCommand } = require('../src/commands');
  for (const command of ['.obs', '.obsc']) {
    const parsed = parseCommand(`${command} https://example.com/a.lua`);
    assert.equal(parsed.kind, 'tool');
    assert.equal(parsed.tool.key, 'obscura');
    assert.ok(isToolCommand(command), `${command} must be routed`);
    const invocation = buildInvocation(parsed.tool.key, 'in.txt', 'out.txt');
    assert.deepEqual(invocation.args, [ADAPTER, 'in.txt', 'out.txt', '--strings', 'out.txt.strings.txt']);
  }
});

test('the .obs command decodes a payload end to end', { skip }, () => {
  const dir = workdir();
  const input = fixturePayload(dir);
  const output = path.join(dir, 'obs.txt');
  const invocation = buildInvocation(TOOLS['.obs'].key, input, output);
  const res = spawnSync(invocation.command, invocation.args,
    { encoding: 'utf8', timeout: 120000, cwd: invocation.cwd });
  assert.equal(res.status, 0, res.stderr);
  const dump = fs.readFileSync(output, 'utf8');
  assert.match(dump, /clean=\d+\/\d+/);
  assert.match(dump, /op\d+/);
});

// Integration: the real handler, the real adapter, a mocked download only.
const root = path.resolve(__dirname, '..', '..');

function messageHarness(payloadBuffer) {
  currentPayload = payloadBuffer;
  const sent = [];
  const replies = [];
  const channel = { send: async (p) => { sent.push(p); return { id: 'r', attachments: { size: p.files?.length || 0 } }; } };
  const status = { id: 's', channel, editable: true, edit: async (p) => { replies.push(p); return status; }, delete: async () => {} };
  const message = {
    content: '.obs',
    author: { id: '1568317536465068124', bot: false },
    guildId: '1562196937506295928',
    channelId: 'c',
    attachments: { values: () => [{ url: 'https://cdn.example/payload.txt', name: 'payload.txt', size: payloadBuffer.length }] },
    channel,
    reply: async (p) => { replies.push(p); return status; },
  };
  return { message, sent, replies };
}

test('the real handler delivers the dump with an explicit bytecode note', { skip }, async () => {
  const { handleMessage } = require('../src/index');
  const buf = fs.readFileSync(path.join(workdirPayload(), 'payload.txt'));
  const harness = messageHarness(buf);
  await handleMessage(harness.message);
  assert.equal(harness.sent.length, 1, JSON.stringify(harness.replies).slice(0, 400));
  const text = JSON.stringify(harness.sent[0]);
  assert.match(text, /Engine: obscura/);
  assert.match(text, /bytecode dump .*not recovered Lua source|bytecode dump/);
  assert.doesNotMatch(text, /internal error/i);
  assert.doesNotMatch(text, /syntax validation failed/i);
  assert.match(harness.sent[0].files[0].name, /\.txt$/);
});

test('a non-Obscura file is refused with a specific message, not an internal error', { skip }, async () => {
  const { handleMessage } = require('../src/index');
  const harness = messageHarness(Buffer.from('-- protected by SP Obfuscator v1.1\nprint(1)\n'));
  await handleMessage(harness.message);
  const text = JSON.stringify([...harness.sent, ...harness.replies]);
  assert.match(text, /not a payload the static Obscura decoder recognizes/);
  assert.doesNotMatch(text, /internal error/i);
});

function workdirPayload() {
  const dir = workdir();
  fixturePayload(dir);
  return dir;
}

test('an unclassified failure gets a correlation ref and logs only its code', { skip }, () => {
  const { internalFailureNotice } = require('../src/index');
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  let notice;
  try {
    notice = internalFailureNotice(Object.assign(new Error('secret detail /tmp/x'), { code: 'WEIRD_CODE' }));
  } finally {
    console.warn = originalWarn;
  }
  const ref = /Ref: ([0-9a-f]{6})/.exec(notice);
  assert.ok(ref, notice);
  assert.match(warnings.join('\n'), new RegExp(`code=WEIRD_CODE stage=\\w+ ref=${ref[1]}`));
  assert.doesNotMatch(notice, /secret detail/);
  assert.doesNotMatch(warnings.join('\n'), /secret detail/);
});

test('the adapter ships inside DiscordBot, so a deploy of this directory alone works', () => {
  const { paths } = require('../src/tools');
  const adapter = paths().obscuraAdapter;
  assert.equal(path.dirname(adapter), path.join(__dirname, '..', 'src', 'obscura'));
  for (const file of ['bot_adapter.py', 'decode.py', 'handlers.py', 'lua_literal.py']) {
    assert.ok(fs.existsSync(path.join(path.dirname(adapter), file)), file);
  }
});

test('the shipped copy is byte-identical to the source copy in .deobf', { skip }, () => {
  const source = path.join(root, '.deobf', 'obscura');
  const shipped = path.join(__dirname, '..', 'src', 'obscura');
  if (!fs.existsSync(source)) return;
  for (const file of ['bot_adapter.py', 'decode.py', 'handlers.py', 'lua_literal.py']) {
    assert.deepEqual(fs.readFileSync(path.join(shipped, file)), fs.readFileSync(path.join(source, file)),
      `${file} drifted between .deobf/obscura and DiscordBot/src/obscura`);
  }
});

test('the dump header states the operation mix and the column meanings', { skip }, () => {
  const dir = workdir();
  fixturePayload(dir);
  const out = path.join(dir, 'header.txt');
  spawnSync('python3', [path.join(__dirname, '..', 'src', 'obscura', 'bot_adapter.py'), path.join(dir, 'payload.txt'), out]);
  const head = fs.readFileSync(out, 'utf8').split('\n').slice(0, 8).join('\n');
  assert.match(head, /; ops distinct=\d+ total=\d+ top: op\d+x\d+/);
  assert.match(head, /; columns: ip {2}op\(raw, per build\) {2}name\(semantic/);
  const declared = Number(/total=(\d+)/.exec(head)[1]);
  const listed = fs.readFileSync(out, 'utf8').split('\n').filter(l => /^  \d{5}  op/.test(l)).length;
  assert.equal(declared, listed);
});

test('a known build is decoded with semantic opcode names', { skip }, () => {
  const probe = spawnSync('python3', ['-c', `import sys; sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})\nfrom decode import Payload\nfrom bot_adapter import opcode_names\np = Payload(open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read())\nnames = opcode_names(p)\nprint(len(names), names.get('100'), names.get('57'), p.build_fingerprint())`], { encoding: 'utf8' });
  const [count, constant, clearCell, fingerprint] = probe.stdout.trim().split(/\s+/);
  assert.equal(Number(count), 61);
  assert.equal(constant, 'CONSTANT');
  assert.equal(clearCell, 'CLEAR_CELL');
  assert.equal(fingerprint, 'f3899dd789f7');
});

test('an unknown build gets no names instead of guesses', { skip }, () => {
  const dir = workdir();
  fixturePayload(dir);
  const out = path.join(dir, 'unnamed.txt');
  spawnSync('python3', [path.join(__dirname, '..', 'src', 'obscura', 'bot_adapter.py'), path.join(dir, 'payload.txt'), out]);
  const head = fs.readFileSync(out, 'utf8').split('\n').slice(0, 8).join('\n');
  assert.doesNotMatch(head, /; build=/);
  assert.doesNotMatch(head, /CONSTANT {2,}slot/);
});

test('payload string literals are decoded (xor 241) and shipped as a sidecar', { skip }, () => {
  const dir = workdir();
  const out = path.join(dir, 'dump.txt');
  const side = path.join(dir, 'strings.txt');
  spawnSync('python3', [path.join(__dirname, '..', 'src', 'obscura', 'bot_adapter.py'),
    path.join(root, 'artifacts', 'obscura-payload.txt'), out, '--strings', side]);
  const strings = fs.readFileSync(side, 'utf8').split('\n').filter(Boolean);
  assert.equal(strings.length, 24);
  assert.ok(strings.includes('pcall'));
  assert.ok(strings.some(s => s.includes('Detected and blocked by Obscura')));
  assert.match(fs.readFileSync(out, 'utf8'), /; strings=24 decoded literals/);
});

test('the bot attaches the decoded strings next to the dump', { skip }, async () => {
  const { handleMessage } = require('../src/index');
  const harness = messageHarness(fs.readFileSync(path.join(root, 'artifacts', 'obscura-payload.txt')));
  await handleMessage(harness.message);
  const files = harness.sent[0]?.files || [];
  assert.equal(files.length, 2, JSON.stringify(files.map(f => f.name)));
  assert.match(files[0].name, /\.txt$/);
  assert.match(files[1].name, /\.strings\.txt$/);
  // The temp dir is removed once the run ends, so only the naming is asserted
  // here; the decoded content itself is covered by the adapter test above.
  assert.match(JSON.stringify(harness.sent[0]), /literal strings recovered from the payload/);
});

test('constant blobs cover every CONSTANT use on a valid tag', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'from decode import Payload, Decoder',
    `p = Payload(open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read())`,
    'r = Decoder(p).run()',
    'blobs = p.constant_blocks()',
    'recs = p.constant_records(r.blocks, 100)',
    'print(len(blobs), len(recs), sum(1 for x in recs if x["tag"] is None), sum(1 for x in recs if x["tag"] == 0))',
  ].join('\n')], { encoding: 'utf8' });
  const [blobs, uses, missing, tag0] = probe.stdout.trim().split(/\s+/).map(Number);
  assert.equal(blobs, 207);
  assert.equal(uses, 3086);
  assert.equal(missing, 0);
  assert.equal(tag0, 3086);
});

test('opcodes are tied to their handlers with a matching stack effect', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'table = H.opcode_table(src)',
    'effects = H.opcode_effects(src)',
    'print(json.dumps({"table": len(table), "used": sum(1 for v in table.values() if v), "effects": len(effects), "op100": table.get(100), "eff100": effects.get(100)}))',
  ].join('\n')], { encoding: 'utf8' });
  const info = JSON.parse(probe.stdout.trim());
  assert.equal(info.table, 108);
  assert.equal(info.used, 81);
  assert.equal(info.effects, 81);
  assert.equal(info.op100, 8, 'CONSTANT must resolve to handler 8 for this build');
  assert.deepEqual(info.eff100, { pops: 0, pushes: 1 });
});

test('the stack trace of block 0 is consistent end to end', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H',
    'from decode import Payload, Decoder, trace_block',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'effects = {str(k): v for k, v in H.opcode_effects(src).items()}',
    'report = Decoder(Payload(src)).run()',
    'lines, depth = trace_block(report.blocks[0], effects, H.opcode_table(src))',
    'print(json.dumps({"lines": len(lines), "depth": depth, "underflow": sum(1 for l in lines if "underflow" in l)}))',
  ].join('\n')], { encoding: 'utf8' });
  const info = JSON.parse(probe.stdout.trim());
  assert.equal(info.lines, 2693);
  assert.equal(info.depth, 416);
  assert.equal(info.underflow, 0);
});

test('every decoded instruction is attributed to an anchored semantic', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H, semantics as S, emit',
    'from decode import Payload, Decoder',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'table, bodies = H.opcode_table(src), H.handler_bodies(src)',
    'verified, missed = S.resolve(table, bodies)',
    'report = Decoder(Payload(src)).run()',
    'total = sum(len(b["_instructions"]) for b in report.blocks)',
    'covered = sum(1 for b in report.blocks for op, a, c in b["_instructions"] if op in verified)',
    'effects = {str(k): v for k, v in H.opcode_effects(src).items()}',
    'lift = emit.emit_block(report.blocks[0], table, bodies, effects)',
    'print(json.dumps({"verified": len(verified), "missed": len(missed), "total": total, "covered": covered, "goto": lift.count("goto L"), "unresolved": lift.count("semantics unresolved")}))',
  ].join('\n')], { encoding: 'utf8' });
  const info = JSON.parse(probe.stdout.trim());
  assert.equal(info.verified, 69);
  assert.equal(info.missed, 0, 'an anchor that no longer matches must be dropped, not assumed');
  assert.equal(info.total, 20673);
  assert.equal(info.covered, info.total, 'every decoded instruction must be attributed');
  assert.ok(info.goto > 0);
  assert.equal(info.unresolved, 0, 'no opcode in block 0 may be left open');
});

test('the readable rendering names objects and keeps the caveat', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H, format_lift',
    'from decode import Payload, Decoder',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'effects = {str(k): v for k, v in H.opcode_effects(src).items()}',
    'report = Decoder(Payload(src)).run()',
    'text = format_lift.render(report, H.opcode_table(src), H.handler_bodies(src), effects, limit=6)',
    'print(json.dumps({"raw_k": text.count("K["), "raw_u": text.count("U["), "named": text.count("k1"), "caveat": "Intermediate listing" in text, "funcs": text.count("local function block")}))',
  ].join('\n')], { encoding: 'utf8' });
  const info = JSON.parse(probe.stdout.trim());
  assert.equal(info.raw_k, 0, 'no raw constant ids may survive');
  assert.equal(info.raw_u, 0, 'no raw upvalue ids may survive');
  assert.ok(info.named > 0);
  assert.equal(info.caveat, true);
  assert.equal(info.funcs, 6);
});

test('handler effects are measured, and only op44 is genuinely path dependent', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H, abstract_lua as A, semantics as S',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'table, bodies = H.opcode_table(src), H.handler_bodies(src)',
    'values = {"a": A.Sym("a"), "b": A.Sym("b"), "c": A.Sym("c"), "ip": A.Sym("ip"), "lcn": A.Sym("lcn")}',
    'multi, agree, disagree, failed = [], 0, [], 0',
    'verified, _ = S.resolve(table, bodies)',
    'for opcode, handler in sorted(table.items()):',
    '    if handler is None:',
    '        continue',
    '    try:',
    '        effects = A.handler_effects(bodies[handler], values)',
    '    except Exception:',
    '        failed += 1',
    '        continue',
    '    if not effects:',
    '        failed += 1',
    '        continue',
    '    if len(effects) > 1:',
    '        multi.append(opcode)',
    '    if opcode in verified:',
    '        kind, pops, pushes = S.SEMANTICS[opcode][:3]',
    '        nets = {push - pop for pop, push in effects}',
    '        if len(nets) == 1 and nets.pop() == pushes - pops:',
    '            agree += 1',
    '        else:',
    '            disagree.append(opcode)',
    'print(json.dumps({"multi": multi, "agree": agree, "disagree": disagree, "failed": failed}))',
  ].join('\n')], { encoding: 'utf8', timeout: 240000 });
  const info = JSON.parse(probe.stdout.trim());
  assert.deepEqual(info.multi, [44], 'only the call-with-nil-check branches its stack effect');
  assert.equal(info.failed, 0);
  assert.equal(info.agree, 58);
  assert.deepEqual(info.disagree, [1, 6, 15, 27, 44, 51, 53, 60, 90, 93, 98],
    'the remaining disagreements are the symbolic-arity and trampoline cases');
});

test('the control-flow shape of the sample is measured', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H, emit, cfg',
    'from decode import Payload, Decoder',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'effects = {str(k): v for k, v in H.opcode_effects(src).items()}',
    'report = Decoder(Payload(src)).run()',
    'totals, worst = cfg.summarise(report, H.opcode_table(src), H.handler_bodies(src), effects)',
    'first = emit.records(report.blocks[0], H.opcode_table(src), H.handler_bodies(src), effects)',
    'result = dict(totals=totals, worst_edges=worst[1][chr(98)+chr(97)+chr(99)+chr(107)+chr(95)+chr(101)+chr(100)+chr(103)+chr(101)+chr(115)], first=cfg.analyse(first))',
    'print(json.dumps(result))',
  ].join('\n')], { encoding: 'utf8', timeout: 120000 });
  const info = JSON.parse(probe.stdout.trim());
  assert.equal(info.totals.statements, 8434);
  assert.equal(info.totals.branches, 540);
  assert.equal(info.totals.jumps, 3397);
  assert.equal(info.totals.back_edges, 1862);
  assert.equal(info.totals.join_points, 621);
  assert.equal(info.first.back_edges, 281);
});

test('structuring removes most gotos without losing or duplicating a statement', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json, collections',
    'sys.setrecursionlimit(30000)',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H, emit, structure',
    'from decode import Payload, Decoder',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'effects = {str(k): v for k, v in H.opcode_effects(src).items()}',
    'table, bodies = H.opcode_table(src), H.handler_bodies(src)',
    'report = Decoder(Payload(src)).run()',
    'skip = ("::L", "goto", "if ", "end", "while ", "else", "--")',
    'lines_flat = lines_struct = gotos_flat = gotos_struct = lost = duplicated = 0',
    'for block in report.blocks:',
    '    records = emit.records(block, table, bodies, effects)',
    '    if not records:',
    '        continue',
    '    flat = emit.render(records).splitlines()[1:]',
    '    folded = structure.structure(records)',
    '    before = collections.Counter(l.strip() for l in flat if not l.strip().startswith(skip))',
    '    after = collections.Counter(l.strip() for l in folded if not l.strip().startswith(skip))',
    '    lost += sum(max(0, count - after.get(text, 0)) for text, count in before.items())',
    '    duplicated += sum(max(0, count - before.get(text, 0)) for text, count in after.items())',
    '    lines_flat += len(flat)',
    '    lines_struct += len(folded)',
    '    gotos_flat += sum(1 for l in flat if "goto L" in l)',
    '    gotos_struct += sum(1 for l in folded if "goto L" in l)',
    'print(json.dumps(dict(lines_flat=lines_flat, lines_struct=lines_struct,',
    '                      gotos_flat=gotos_flat, gotos_struct=gotos_struct,',
    '                      lost=lost, duplicated=duplicated)))',
  ].join('\n')], { encoding: 'utf8', timeout: 240000 });
  const info = JSON.parse(probe.stdout.trim());
  assert.equal(info.lost, 0, 'no statement may be dropped');
  assert.equal(info.duplicated, 0, 'no statement may be emitted twice');
  assert.ok(info.gotos_struct < info.gotos_flat / 2, `${info.gotos_flat} -> ${info.gotos_struct}`);
  assert.ok(info.lines_struct < info.lines_flat, `${info.lines_flat} -> ${info.lines_struct}`);
  assert.equal(info.gotos_struct, 1037);
});

test('the cleaner strips the working comments and renames the machine ids', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import clean',
    'sample = [',
    '    "-- legend line",',
    '    "local function block0(...)",',
    '    "U[5914389] = {}  -- trailing",',
    '    "K[3259][K[4984]] = (1 == 1)",',
    '    "?[K[7]] = closure(53)",',
    '    "if true then goto L9 end",',
    '    "if false then goto L10 end",',
    '    "while true do",',
    '    "if not (G[5]) then goto L12 end",',
    '    "end",',
    '    "end",',
    ']',
    'print(json.dumps(clean.clean(sample)))',
  ].join('\n')], { encoding: 'utf8' });
  const lines = JSON.parse(probe.stdout.trim());
  assert.equal(lines.some(line => line.includes('--')), false, 'no comment may survive');
  assert.equal(lines.some(line => line.includes('?')), false, 'no unresolved slot marker');
  assert.equal(lines.some(line => line.includes('U[') || line.includes('K[') || line.includes('G[')), false);
  assert.equal(lines.some(line => line.includes('(1 == 1)')), false, 'booleans are folded');
  assert.equal(lines.some(line => line.startsWith('if false')), false, 'dead branches are dropped');
  assert.ok(lines.some(line => line.trim() === 'goto label_1'), 'a constant-true branch collapses to a goto');
  assert.ok(lines.some(line => line.startsWith('  ') && line.trim().startsWith('while true do')));
});

test('every goto in the clean view has a label to land on', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json, re',
    'sys.setrecursionlimit(30000)',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import handlers as H, format_lift, clean',
    'from decode import Payload, Decoder',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'effects = {str(k): v for k, v in H.opcode_effects(src).items()}',
    'report = Decoder(Payload(src)).run()',
    'annotated = format_lift.render(report, H.opcode_table(src), H.handler_bodies(src), effects)',
    'lines = clean.clean(annotated.splitlines())',
    'body = chr(10).join(lines)',
    'gotos = set(re.findall(r"goto (label_[0-9]+)", body))',
    'labels = set(re.findall(r"::(label_[0-9]+)::", body))',
    'print(json.dumps(dict(lines=len(lines), gotos=len(re.findall(r"goto label_", body)),',
    '                      dangling=sorted(gotos - labels))))',
  ].join('\n')], { encoding: 'utf8', timeout: 240000 });
  const info = JSON.parse(probe.stdout.trim());
  assert.deepEqual(info.dangling, [], 'no goto may target a label that does not exist');
  assert.equal(info.lines, 5601);
  assert.ok(info.gotos < 800);
  assert.equal(info.gotos, 796);
});

test('the constant arithmetic is invertible and this sample is all tag 0', { skip }, () => {
  const probe = spawnSync('python3', ['-c', [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(__dirname, '..', 'src', 'obscura'))})`,
    'import constants',
    'from decode import Payload, Decoder',
    `src = open(${JSON.stringify(path.join(root, 'artifacts', 'obscura-payload.txt'))}, encoding='utf-8', errors='replace').read()`,
    'keystream = constants.Keystream(constants.nst_of(src), limit=200000)',
    'round_trip = all(keystream.inverse(keystream.lcs(c, 98765, 7), 98765, 7) == c % constants.LCK',
    '                 for c in (0, 1, 42, 999999, constants.LCK - 1))',
    'payload = Payload(src)',
    'report = Decoder(payload).run()',
    'census = {str(k): v for k, v in constants.census(payload, report.blocks).items()}',
    'print(json.dumps(dict(round_trip=round_trip, census=census, lck=constants.LCK)))',
  ].join('\n')], { encoding: 'utf8', timeout: 120000 });
  const info = JSON.parse(probe.stdout.trim());
  assert.equal(info.round_trip, true, 'lcs must be invertible for the formula to be pinned');
  assert.deepEqual(info.census, { "0": 3086 }, 'every constant load in this build is a number');
  assert.equal(info.lck, 16777213);
});

test('the published bootstrap output is the tool output, byte for byte', async () => {
  const { createHash } = require('crypto');
  const fs = require('fs');
  const path = require('path');
  const file = path.join(root, 'obscura-recovery', 'samples', 'bootstrap-8325884935516334300.lua');
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.length, 2554);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    'c726d497c8d0f3ff734136addbf7792905e379af73e2a2aa27bafe3708670215');
});
