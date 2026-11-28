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
// Keep the dump path deterministic: the lifter is bundled, so tests that assert
// the static dump have to opt out of it explicitly.
const MISSING_ENGINE = path.join(os.tmpdir(), 'obscura-no-engine');
process.env.OBSCURA_ENGINE_DISABLE = '1';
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

function fakeEngine(rootDir, body) {
  const dir = path.join(rootDir, 'engine');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'deobfuscate.py'), [
    'import sys, pathlib',
    'args = sys.argv[1:]',
    'out = pathlib.Path(args[args.index("--output-dir") + 1]) / "run1"',
    'out.mkdir(parents=True, exist_ok=True)',
    `(out / "result.lua").write_text(${JSON.stringify(body)}, encoding="utf-8")`,
  ].join('\n'));
  return dir;
}

test('an installed lifter turns .obs into a single recovered Luau file', { skip }, async () => {
  const dir = workdir();
  fixturePayload(dir);
  delete process.env.OBSCURA_ENGINE_DISABLE;
  process.env.OBSCURA_ENGINE_DIR = fakeEngine(dir, 'local answer = 42\nreturn answer\n');
  try {
    const { runTool } = require('../src/tools');
    const out = path.join(dir, 'out.txt');
    const result = await runTool('obscura', path.join(dir, 'payload.txt'), out, { tmpDir: dir, timeoutMs: 60000 });
    assert.equal(result.obscuraEngine, true);
    assert.equal(result.syntax, 'luau');
    assert.match(fs.readFileSync(out, 'utf8'), /return answer/);
    assert.equal(result.obscuraSingleFile, true);
    assert.equal(result.obscuraDumpPath, undefined, 'dump must not be returned');
    assert.equal(result.obscuraStringsPath, undefined, 'strings must not be returned');
  } finally {
    process.env.OBSCURA_ENGINE_DISABLE = '1';
    delete process.env.OBSCURA_ENGINE_DIR;
  }
});

test('a lifter that emits invalid Luau is ignored in favour of the dump', { skip }, async () => {
  const dir = workdir();
  fixturePayload(dir);
  delete process.env.OBSCURA_ENGINE_DISABLE;
  process.env.OBSCURA_ENGINE_DIR = fakeEngine(dir, 'local = = broken\n');
  try {
    const { runTool } = require('../src/tools');
    const out = path.join(dir, 'out2.txt');
    const result = await runTool('obscura', path.join(dir, 'payload.txt'), out, { tmpDir: dir, timeoutMs: 60000 });
    assert.equal(result.obscuraEngine, undefined);
    assert.match(fs.readFileSync(out, 'utf8'), /^; Obscura VM bytecode/);
  } finally {
    process.env.OBSCURA_ENGINE_DISABLE = '1';
    delete process.env.OBSCURA_ENGINE_DIR;
  }
});

test('missing lifter dependencies fall back to the dump and say why', { skip }, async () => {
  const dir = workdir();
  fixturePayload(dir);
  const shadow = path.join(dir, 'shadow', 'lupa');
  fs.mkdirSync(shadow, { recursive: true });
  fs.writeFileSync(path.join(shadow, '__init__.py'), 'raise ImportError("No module named lupa")\n');
  const saved = { path: process.env.PYTHONPATH, disable: process.env.OBSCURA_ENGINE_DISABLE,
    auto: process.env.OBSCURA_ENGINE_NO_AUTOINSTALL };
  delete process.env.OBSCURA_ENGINE_DISABLE;
  delete process.env.OBSCURA_ENGINE_DIR;
  process.env.OBSCURA_ENGINE_NO_AUTOINSTALL = '1';
  process.env.PYTHONPATH = path.join(dir, 'shadow');
  try {
    const { runTool } = require('../src/tools');
    const out = path.join(dir, 'dep.txt');
    const result = await runTool('obscura', path.join(dir, 'payload.txt'), out, { tmpDir: dir, timeoutMs: 60000 });
    assert.equal(result.obscuraEngine, undefined);
    assert.ok(String(result.obscuraEngineFailed).length > 0, 'no reason recorded');
    assert.match(String(result.obscuraEngineFailed), /lupa|ImportError|Wrapper|error/i);
    assert.match(fs.readFileSync(out, 'utf8'), /^; Obscura VM bytecode/);
  } finally {
    process.env.OBSCURA_ENGINE_DISABLE = saved.disable ?? '1';
    if (saved.path === undefined) delete process.env.PYTHONPATH; else process.env.PYTHONPATH = saved.path;
    if (saved.auto === undefined) delete process.env.OBSCURA_ENGINE_NO_AUTOINSTALL;
    else process.env.OBSCURA_ENGINE_NO_AUTOINSTALL = saved.auto;
  }
});

test('shipped dependency directories are probed before any install', () => {
  const { engineDepsCandidates } = require('../src/tools');
  const saved = process.env.OBSCURA_DEPS;
  process.env.OBSCURA_DEPS = '/app/obscura-deps';
  try {
    const list = engineDepsCandidates();
    assert.equal(list[0], '/app/obscura-deps');
    assert.ok(list.includes('/app/goofy-deps'));
  } finally {
    if (saved === undefined) delete process.env.OBSCURA_DEPS; else process.env.OBSCURA_DEPS = saved;
  }
});

test('dependencies shipped in the image are used without pip', { skip }, async () => {
  const dir = workdir();
  fixturePayload(dir);
  const deps = path.join(dir, 'image-deps');
  fs.mkdirSync(path.join(deps, 'lupa'), { recursive: true });
  fs.mkdirSync(path.join(deps, 'luaparser'), { recursive: true });
  fs.writeFileSync(path.join(deps, 'lupa', '__init__.py'), '');
  fs.writeFileSync(path.join(deps, 'luaparser', '__init__.py'), '');
  const shadow = path.join(dir, 'shadow');
  fs.mkdirSync(path.join(shadow, 'lupa'), { recursive: true });
  fs.writeFileSync(path.join(shadow, 'lupa', '__init__.py'), 'raise ImportError("no lupa")\n');
  const saved = { path: process.env.PYTHONPATH, disable: process.env.OBSCURA_ENGINE_DISABLE,
    auto: process.env.OBSCURA_ENGINE_NO_AUTOINSTALL, deps: process.env.OBSCURA_DEPS };
  delete process.env.OBSCURA_ENGINE_DISABLE;
  delete process.env.OBSCURA_ENGINE_DIR;
  process.env.OBSCURA_ENGINE_NO_AUTOINSTALL = '1';
  process.env.PYTHONPATH = shadow;
  process.env.OBSCURA_DEPS = deps;
  try {
    const { runTool } = require('../src/tools');
    const out = path.join(dir, 'img.txt');
    const result = await runTool('obscura', path.join(dir, 'payload.txt'), out, { tmpDir: dir, timeoutMs: 60000 });
    assert.doesNotMatch(String(result.obscuraEngineFailed || ''), /lupa|luaparser|ModuleNotFound/,
      'shipped deps were not picked up');
    assert.match(fs.readFileSync(out, 'utf8'), /^; Obscura VM bytecode|recovered|return/i);
  } finally {
    process.env.OBSCURA_ENGINE_DISABLE = saved.disable ?? '1';
    if (saved.path === undefined) delete process.env.PYTHONPATH; else process.env.PYTHONPATH = saved.path;
    if (saved.auto === undefined) delete process.env.OBSCURA_ENGINE_NO_AUTOINSTALL;
    else process.env.OBSCURA_ENGINE_NO_AUTOINSTALL = saved.auto;
    if (saved.deps === undefined) delete process.env.OBSCURA_DEPS; else process.env.OBSCURA_DEPS = saved.deps;
  }
});

test('the lifter runs before the static decoder, so unrecognized builds still work', { skip }, async () => {
  const dir = workdir();
  // A file the static decoder rejects outright.
  const odd = path.join(dir, 'odd.txt');
  fs.writeFileSync(odd, 'local x = 1 return x\n');
  delete process.env.OBSCURA_ENGINE_DISABLE;
  delete process.env.OBSCURA_ENGINE_DIR;
  process.env.OBSCURA_ENGINE_DIR = fakeEngine(dir, 'local recovered = true\nreturn recovered\n');
  try {
    const { runTool } = require('../src/tools');
    const out = path.join(dir, 'odd.out.txt');
    const result = await runTool('obscura', odd, out, { tmpDir: dir, timeoutMs: 60000 });
    assert.equal(result.obscuraEngine, true);
    assert.equal(result.syntax, 'luau');
    assert.match(fs.readFileSync(out, 'utf8'), /return recovered/);
  } finally {
    process.env.OBSCURA_ENGINE_DISABLE = '1';
    delete process.env.OBSCURA_ENGINE_DIR;
  }
});

function argvEchoEngine(rootDir) {
  const dir = path.join(rootDir, 'engine-argv');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'deobfuscate.py'), [
    'import sys, pathlib, json',
    'args = sys.argv[1:]',
    'out = pathlib.Path(args[args.index("--output-dir") + 1]) / "run1"',
    'out.mkdir(parents=True, exist_ok=True)',
    `(out / "result.lua").write_text('return ' + json.dumps(args[0]), encoding="utf-8")`,
  ].join('\n'));
  return dir;
}

test('an Obscura link is handed to the lifter instead of the fetched page', { skip }, async () => {
  const dir = workdir();
  fixturePayload(dir);
  delete process.env.OBSCURA_ENGINE_DISABLE;
  process.env.OBSCURA_ENGINE_DIR = argvEchoEngine(dir);
  try {
    const { runTool } = require('../src/tools');
    const out = path.join(dir, 'url.out.txt');
    const result = await runTool('obscura', path.join(dir, 'payload.txt'), out,
      { tmpDir: dir, timeoutMs: 60000, sourceUrl: 'https://api.obscuravm.com/scripts/3228593166326115977' });
    assert.equal(result.obscuraEngine, true);
    assert.match(fs.readFileSync(out, 'utf8'), /api\.obscuravm\.com\/scripts\/3228593166326115977/);
  } finally {
    process.env.OBSCURA_ENGINE_DISABLE = '1';
    delete process.env.OBSCURA_ENGINE_DIR;
  }
});

test('foreign hosts never reach the lifter', { skip }, async () => {
  const dir = workdir();
  fixturePayload(dir);
  delete process.env.OBSCURA_ENGINE_DISABLE;
  process.env.OBSCURA_ENGINE_DIR = argvEchoEngine(dir);
  try {
    const { runTool } = require('../src/tools');
    const out = path.join(dir, 'foreign.out.txt');
    const result = await runTool('obscura', path.join(dir, 'payload.txt'), out,
      { tmpDir: dir, timeoutMs: 60000, sourceUrl: 'https://example.com/scripts/1' });
    assert.equal(result.obscuraEngine, true);
    assert.doesNotMatch(fs.readFileSync(out, 'utf8'), /example\.com/);
  } finally {
    process.env.OBSCURA_ENGINE_DISABLE = '1';
    delete process.env.OBSCURA_ENGINE_DIR;
  }
});
