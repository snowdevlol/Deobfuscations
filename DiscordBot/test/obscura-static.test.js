'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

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
  assert.deepEqual(invocation.args, [ADAPTER, 'in.txt', 'out.txt']);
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
    assert.deepEqual(invocation.args, [ADAPTER, 'in.txt', 'out.txt']);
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
