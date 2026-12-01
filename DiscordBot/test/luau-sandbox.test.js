'use strict';

/**
 * The `luau` route runs a member's chunk as a program, so it runs it without the
 * names that leave the process. This checks the two halves that matter: the
 * names are gone inside the wrapped chunk, and they are *there* in the same
 * chunk run plainly — otherwise the first half would pass for the wrong reason.
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const sandbox = require('../src/moonveil-v2/luau-sandbox');
const program = require('../src/moonveil-v2/program');

function luauPath() {
  const explicit = String(process.env.LUAU_BIN || '').trim();
  if (explicit && fs.existsSync(explicit)) return explicit;
  for (const dir of String(process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    const candidate = path.join(dir, 'luau');
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const LUAU = luauPath();
const skip = LUAU ? false : 'no `luau` interpreter on this machine';

/**
 * What a hostile decoder-shaped chunk would look for: each name by itself, then
 * the same name through `_G`, then the two `os` functions.
 */
const ESCAPE = `
local seen = {}
${sandbox.DENIED_GLOBALS.map(name => `seen[#seen + 1] = "${name}=" .. type(${name})`).join('\n')}
seen[#seen + 1] = "debug=" .. type(debug)
seen[#seen + 1] = "debug.sethook=" .. type(debug and debug.sethook)
seen[#seen + 1] = "debug.info=" .. type(debug and debug.info)
seen[#seen + 1] = "debug.traceback=" .. type(debug and debug.traceback)
seen[#seen + 1] = "viaG=require:" .. type(_G.require) .. ",debug:" .. type(_G.debug)
seen[#seen + 1] = "os.execute=" .. type(os.execute)
seen[#seen + 1] = "os.getenv=" .. type(os.getenv)
seen[#seen + 1] = "os.clock=" .. type(os.clock)
seen[#seen + 1] = "loadstring=" .. type(loadstring)
seen[#seen + 1] = "getfenv=" .. type(getfenv)
seen[#seen + 1] = "viaGetfenv.require=" .. type(getfenv().require)
seen[#seen + 1] = "viaGetfenv.debug=" .. type(getfenv().debug)
seen[#seen + 1] = "viaG.getfenv=" .. type(_G.getfenv)
print(table.concat(seen, " "))
`;

/** The same text, run by the interpreter directly, with no preamble. */
function runPlain(text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'luau-sandbox-'));
  const file = path.join(dir, 'chunk.lua');
  try {
    fs.writeFileSync(file, text, { mode: 0o600 });
    const run = spawnSync(LUAU, [file], { encoding: 'utf8', timeout: 60000 });
    return String(run.stdout || '').trim();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** `seen` pairs of a run, as an object. */
function pairs(line) {
  return Object.fromEntries(String(line).trim().split(/\s+/).filter(Boolean).map(part => {
    const at = part.indexOf('=');
    return [part.slice(0, at), part.slice(at + 1)];
  }));
}

test('the preamble comes first and the chunk is left exactly as it was', () => {
  const chunk = 'print("hello")\n';
  const wrapped = sandbox.wrap(chunk);
  assert.ok(wrapped.startsWith(sandbox.preamble()), 'the preamble is at the top');
  assert.ok(wrapped.endsWith(chunk), 'and the chunk follows it untouched');
  // Every name is denied by shadowing a local, not by writing to the global
  // table: Luau keeps that table read-only, so a write would be an error.
  const declaration = sandbox.preamble().split('\n').find(line => line.startsWith('local require,'));
  assert.ok(declaration, 'the names are declared as locals');
  for (const name of sandbox.DENIED_GLOBALS) {
    assert.ok(declaration.split(/[\s,]+/).includes(name), `${name} is shadowed`);
  }
  assert.ok(!/_G\[[^\]]*\]\s*=\s*nil/.test(sandbox.preamble()), 'nothing is written to _G');
});

test('inside a wrapped chunk every way out of the process is gone', { skip }, () => {
  const stdout = program.runChunkText(ESCAPE, { LUAU_BIN: LUAU });
  const seen = pairs(stdout);
  for (const name of ['require', 'package', 'io', 'dofile', 'loadfile', 'loadstring']) {
    assert.equal(seen[name], 'nil', `${name} is not reachable`);
  }
  // `debug` is narrowed rather than removed: Luau's library holds only `info`
  // and `traceback`, and a chunk that reads it — the 2.0.12 sample does, at
  // startup — must not be handed a different program to run.
  assert.equal(seen['debug'], 'table', 'debug answers, narrowed');
  assert.equal(seen['debug.sethook'], 'nil', 'nothing that rewrites a run is there');
  assert.equal(seen['debug.info'], 'function', 'introspection survives');
  assert.equal(seen['debug.traceback'], 'function', 'traceback survives');
  // The `_G` copy is filtered too, so the name cannot be reached around the local.
  assert.equal(seen['viaG'], 'require:nil,debug:table', '_G does not lead around the locals');
  assert.equal(seen['os.execute'], 'nil', 'os.execute is not reachable');
  assert.equal(seen['os.getenv'], 'nil', 'os.getenv is not reachable');
  // And the standard library a decoder does use is still there: the point is a
  // narrowed environment, not a broken interpreter.
  assert.equal(seen['os.clock'], 'function', 'os.clock still works');

  // `getfenv`/`setfenv` are answered instead of removed: 2.x chunks call
  // `getfenv()`, so a nil there would refuse a chunk that is doing nothing
  // wrong. The answer is the filtered table, and `getfenv().require` is gone
  // with it — plainly it is a function, which is the way around everything else.
  assert.equal(seen['getfenv'], 'function', 'getfenv still answers');
  assert.equal(seen['viaGetfenv.require'], 'nil', 'getfenv() does not carry the loader');
  assert.equal(seen['viaGetfenv.debug'], 'table', 'getfenv() carries the same narrowed debug');
  assert.equal(seen['viaG.getfenv'], 'function', '_G.getfenv is the same answer');
});

test('the same chunk run plainly does reach them, so the check is not empty', { skip }, () => {
  const seen = pairs(runPlain(ESCAPE));
  assert.ok(seen['require'] === 'function' || seen['require'] === 'table',
    'the loader exists outside the sandbox');
  assert.equal(seen['debug'], 'table', 'debug exists outside the sandbox');
  assert.equal(seen['loadstring'], 'function', 'loadstring exists outside the sandbox');
  assert.equal(seen['viaGetfenv.require'], 'function',
    'and getfenv() hands back the real environment there');
});

test('a decoder-shaped chunk still runs under the preamble', { skip }, () => {
  // The shapes the 2.x pass depends on: string.byte/format, table.concat, a
  // closure over a byte map, and print — nothing that was taken away.
  const stdout = program.runChunkText(`
local map = { [65] = "x", [66] = "y" }
local function decode(value)
  local out = {}
  for index = 1, #value do out[#out + 1] = map[string.byte(value, index)] or "?" end
  return table.concat(out)
end
print("D\\t" .. decode("AB"))
`, { LUAU_BIN: LUAU });
  assert.match(stdout, /^D\txy/);
});
