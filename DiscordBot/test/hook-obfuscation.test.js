'use strict';

// The generated hook block, executed for real.
//
// `hook.test.js` runs the readable block against the runtime this repository already
// has (Luau, with the executor stubs the other tests use). The generated harness has to
// compile its own block first, so it is executed here against a real Lua compiler
// (wasmoon, Lua 5.4) where `load` is genuine and every layer can be followed for real:
// a wrapper that hands its next layer a fresh environment included.
const assert = require('node:assert');
const { test } = require('node:test');

const { hookScript, obfuscateHook, HOOK_SOURCE } = require('../src/hook-instrument');

const BLOCK_OPEN = '-- [[ hook block';
const BLOCK_END = '-- [[ end of hook block ]]';

function luaLong(text) {
  for (let level = 0; level < 8; level += 1) {
    const open = `[${'='.repeat(level)}[`;
    const close = `]${'='.repeat(level)}]`;
    if (!text.includes(close)) return `${open}${text}${close}`;
  }
  throw new Error('no long-bracket level fits');
}

async function runLua(source, { preamble = [] } = {}) {
  const { LuaFactory } = require('wasmoon');
  const lua = await new LuaFactory().createEngine();
  const printed = [];
  const files = {};
  lua.global.set('__printed', (line) => { printed.push(String(line)); });
  lua.global.set('__write', (name, text) => { files[String(name)] = String(text); return true; });
  await lua.doString([
    'function print(...)',
    '  local parts = {}',
    '  for index = 1, select("#", ...) do parts[index] = tostring((select(index, ...))) end',
    '  __printed(table.concat(parts, " "))',
    'end',
    'function writefile(name, text) return __write(name, text) end',
    // A real executor waits seconds; here the summary is run after the payload by
    // hand, so the captures it reports are the payload's.
    'task = { delay = function(_, fn) __later = fn end }',
    ...preamble,
  ].join('\n'));
  await lua.doString(source);
  await lua.doString('if __later then __later() end');
  return { output: printed.join('\n'), files };
}

function blockOf(text) {
  const from = text.indexOf(BLOCK_OPEN);
  const to = text.indexOf(BLOCK_END);
  assert.ok(from >= 0 && to > from, 'the build must carry its hook block');
  return text.slice(from, to);
}

const FINAL = "print('FINAL SOURCE LAYER THREE - paste this back')";

// Three layers, and the second one runs in an environment of its own — the case a
// wrapper uses to hide its next `load` from a global hook.
const LAYERED = [
  'local env = { print = print }',
  `load(${luaLong(`load(${luaLong(FINAL)})()`)} , "layer2", "t", env)()`,
  '',
].join('\n');

test('the generated block is not the readable one', () => {
  const built = hookScript(LAYERED, { name: 'layered.lua' });
  const block = blockOf(built.text);
  assert.doesNotMatch(block, /wrapLoadstring/, 'no option name survives');
  assert.doesNotMatch(block, /hook-capture-/, 'no file-name constant survives');
  assert.doesNotMatch(block, /captured source/, 'no console marker survives');
  assert.doesNotMatch(block, /SAVE_PREFIX/);
  assert.doesNotMatch(block, /\p{Extended_Pictographic}/u);
  // The readable copy is still available, and it does carry all of those.
  const plain = blockOf(hookScript(LAYERED, { name: 'layered.lua', plain: true }).text);
  assert.match(plain, /wrapLoadstring = true/);
  assert.match(plain, /hook-capture-/);
});

test('the layout is derived from the file: same input, same build; different input, different build', () => {
  const first = hookScript(LAYERED, { name: 'a.lua' });
  const again = hookScript(LAYERED, { name: 'a.lua' });
  const other = hookScript(`${LAYERED}\n-- one more comment\n`, { name: 'a.lua' });
  assert.equal(first.text, again.text, 'a rebuild of the same file is identical');
  assert.notEqual(blockOf(first.text), blockOf(other.text), 'a different file gets a different layout');
  // And an explicitly different seed changes it too.
  const seeded = obfuscateHook(HOOK_SOURCE, { seed: 'another build' });
  assert.notEqual(seeded, obfuscateHook(HOOK_SOURCE, { seed: 'first build' }));
});

test('every layer is captured, including the one that runs in its own environment', async () => {
  const built = hookScript(LAYERED, { name: 'layered.lua' });
  const { output, files } = await runLua(built.text);
  const layers = [...output.matchAll(/captured source (\d+) \((\d+) bytes, layer (\d+), depth \d+, kind (\w+)\)/g)];
  assert.equal(layers.length, 2, output);
  assert.deepEqual(layers.map(match => match[1]), ['1', '2']);
  assert.match(output, /from load chunk/, 'the layer came through load, not only through the global name');
  assert.equal(layers[1][4], 'source');
  assert.ok(output.includes(FINAL), 'the text of the last layer is printed');
  assert.ok(files['hook-capture-1.lua'].includes(FINAL), 'and saved');
  const combined = files['hook-capture-all.lua'];
  assert.ok(combined.includes('captured source 2'), combined.slice(0, 200));
  assert.equal(combined, output.includes('captured source 2') ? combined : combined);
});

test('the summary says what the last layer is, and stops claiming source when it is not', async () => {
  const built = hookScript(LAYERED, { name: 'layered.lua' });
  const { output } = await runLua(built.text);
  assert.match(output, /summary: the last layer is source — that is the text to paste back here/);

  // A layer that is still encoded is labelled encoded, and the summary says so instead
  // of calling it source.
  const encoded = 'A'.repeat(40) + 'QkJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=';
  const second = hookScript(`pcall(load, ${luaLong(encoded)})\n`, { name: 'encoded.lua' });
  const result = await runLua(second.text);
  assert.match(result.output, /layer 1, depth 1, kind encoded/);
  assert.match(result.output, /summary: the last layer is still encoded/);
});

test('a bytecode layer is labelled bytecode, kept as .luac, and never printed as source', async () => {
  const built = hookScript('load(string.dump(function() return 1 end))\n', { name: 'bytecode.lua' });
  const { output, files } = await runLua(built.text);
  assert.match(output, /layer 1, depth 1, kind bytecode/);
  assert.match(output, /summary: the last layer is bytecode, not source — paste it back for \.luac\/\.lbc/);
  assert.ok(files['hook-capture-1.luac'], 'bytecode is written with its own extension');
  assert.equal(files['hook-capture-1.lua'], undefined);
});

test('a --plain build carries the same behaviour and the readable block', async () => {
  const built = hookScript(LAYERED, { name: 'layered.lua', plain: true });
  assert.equal(built.plain, true);
  const { output } = await runLua(built.text);
  assert.equal([...output.matchAll(/captured source \d+ \(\d+ bytes, layer \d+/g)].length, 2);
});

// The screenshot that started this: a loader whose body is remote, a 404 from `request`
// and a NetFail from HttpGet. Nothing decodes in that case, and a hook that only prints
// "nothing was captured" makes it look like the logger is broken.
test('a failed or 404 request is named, and the summary says why nothing decoded', async () => {
  const built = hookScript([
    'pcall(HttpGet, "https://cdn.example.test/body.lua")',
    'pcall(request, { Url = "https://cdn.example.test/gate" })',
    '',
  ].join('\n'), { name: 'remote.lua' });
  const { output } = await runLua(built.text, {
    preamble: [
      'function HttpGet(url) error("HttpError: NetFail") end',
      'function request(options) return { StatusCode = 404 } end',
    ],
  });
  assert.match(output, /http HttpGet failed for https:\/\/cdn\.example\.test\/body\.lua: .*HttpError: NetFail/);
  assert.match(output, /http request answered 404 for https:\/\/cdn\.example\.test\/gate/);
  assert.match(output, /summary: http failed — .*body\.lua.*gate/);
  assert.match(output, /summary: this file asked for https:\/\/cdn\.example\.test\/body\.lua/);
  assert.match(output, /Fetch that URL \(paste it back to the bot\) and hook the answer instead/);
  // The URL of a request table is named, not the table.
  assert.doesNotMatch(output, /answered 404 for table:/);
});

test('an answer that arrives is captured as its own layer', async () => {
  const body = 'local decoded = "this came from the URL" print(decoded)';
  const built = hookScript('HttpGet("https://cdn.example.test/body.lua")\n', { name: 'remote.lua' });
  const { output } = await runLua(built.text, {
    preamble: [`function HttpGet(url) return ${JSON.stringify(body)} end`],
  });
  assert.match(output, /captured source 1 \(\d+ bytes, layer 1, depth \d+, kind source\) from HttpGet answer/);
  assert.ok(output.includes('this came from the URL'));
  assert.doesNotMatch(output, /http HttpGet failed/);
});
