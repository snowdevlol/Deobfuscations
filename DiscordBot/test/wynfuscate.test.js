'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  runWynFuscate,
  inspectStructure,
  identifyVariant,
  decodeBase85Groups,
  describeContainer,
  entropyOf,
  longestLiteral,
  classifyTables,
  detectTaps,
  collectTextStrings,
  stringCharOutOfRange,
  stringCharCalls,
  findSemanticDamage,
  foldNumber,
  decodeLuaString,
  byteProfile,
  describeIndexMap,
} = require('../src/wynfuscate');
const luaparse = require('luaparse');

function scratch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wyn-test-'));
  return dir;
}

function parse(source) {
  return luaparse.parse(source, { luaVersion: '5.1', locations: true });
}

// A minimal guard in the shape wYnFuscate v4 emits. Written by hand so the tests
// do not depend on a sample file being present in the checkout.
const GUARD = `-- wynfuscate v4 anti tamper
local CFG = {
  a = 1664525,
  b = 1013904223,
  m = 4294967296,
  n = 2147483647,
  k = (317 - 3) * 100 + 16,
  f = 55716,
  g = 30663,
  h = 963964684,
  i = 994037733 + 50085,
  j = 43 - 17,
  n2 = (64 - 7) * 1000 + 151,
  o2 = 106548678,
  s = "\\000688855495",
  ix = { u = 0, v = 1, w = 2 },
}

local bytes = {
"\\001\\002\\003\\004\\005\\006\\007\\008\\009\\010\\011\\012\\013\\014\\015\\016",
"\\017\\018\\019\\020\\021\\022\\023\\024\\025\\026\\027\\028\\029\\030\\031\\032",
}

local function tick(state)
  state = state + 1
  return state
end

return function() end
`;

test('decodeLuaString reverses decimal, simple and long-bracket escapes', () => {
  assert.deepStrictEqual(decodeLuaString({ raw: '"a\\65\\066"' }).bytes, [97, 65, 66]);
  assert.strictEqual(decodeLuaString({ raw: '"a\\65\\066"' }).text, 'aAB');
  assert.deepStrictEqual(decodeLuaString({ raw: '"\\000x"' }).bytes, [0, 120]);
  assert.strictEqual(decodeLuaString({ raw: '"\\n\\t"' }).text, '\n\t');
  assert.strictEqual(decodeLuaString({ raw: '[[plain]]' }).text, 'plain');
  assert.strictEqual(decodeLuaString({ raw: 'not a string' }), null);
});

test('decodeLuaString handles luaparse returning a null value for escape-heavy strings', () => {
  const ast = parse('local x = "\\001\\002"');
  const literal = ast.body[0].init[0];
  // If luaparse ever starts filling `value` itself, the raw path must still win.
  assert.strictEqual(literal.value, null);
  assert.deepStrictEqual(decodeLuaString(literal).bytes, [1, 2]);
});

test('foldNumber folds literals, parentheses and nested arithmetic', () => {
  const ast = parse('local x = (317 - 3) * 100 + 16');
  assert.strictEqual(foldNumber(ast.body[0].init[0]), 31416);
  assert.strictEqual(foldNumber(parse('local x = 43 - 17').body[0].init[0]), 26);
  assert.strictEqual(
    foldNumber(parse('local x = ((2086603307 - 2309737967) % 4294967296 + 270544960) % 4294967296 - 270544960').body[0].init[0]),
    -223134660,
  );
});

test('foldNumber refuses to invent a value it cannot prove', () => {
  assert.strictEqual(foldNumber(parse('local x = y + 1').body[0].init[0]), undefined);
  assert.strictEqual(foldNumber(parse('local x = 1 / 0').body[0].init[0]), undefined);
  assert.strictEqual(foldNumber(parse('local x = "abc"').body[0].init[0]), undefined);
});

test('findSemanticDamage reports duplicate locals, self-shadow, degenerate maths and collapsed calls', () => {
  const ast = parse([
    'local a, a = pcall(f)',
    'local b = b',
    'local c = (c - c) / 2',
    'g(h, h)',
  ].join('\n'));
  const { byKind } = findSemanticDamage(ast);
  const kinds = byKind.map(k => k.kind).sort();
  assert.deepStrictEqual(kinds, ['collapsed-arguments', 'degenerate-arithmetic', 'duplicate-local', 'self-shadow']);
  const dup = byKind.find(k => k.kind === 'duplicate-local');
  assert.strictEqual(dup.count, 1);
  assert.match(dup.samples[0].detail, /1 result\(s\) are discarded/);
});

test('findSemanticDamage stays quiet on clean code', () => {
  const { findings } = findSemanticDamage(parse('local a, b = f()\nlocal x = a - b\ng(x, y)'));
  assert.deepStrictEqual(findings, []);
});

test('describeIndexMap exposes reused offsets instead of hiding them', () => {
  const ast = parse('local t = { a = 0, b = 1, c = 0 }');
  const map = describeIndexMap({ key: 't', node: ast.body[0].init[0] });
  assert.strictEqual(map.entries.length, 3);
  assert.deepStrictEqual(map.collisions, [{ value: 0, count: 2 }]);
  assert.strictEqual(map.ascending, false);
});

test('byteProfile calls high-entropy noise what it is', () => {
  const random = [];
  for (let i = 0; i < 512; i += 1) random.push((i * 137 + 41) % 256);
  const profile = byteProfile(random);
  assert.strictEqual(profile.length, 512);
  assert.ok(profile.entropy > 7);
  assert.match(profile.verdict, /high-entropy/);
});

test('byteProfile recognises plain text', () => {
  const text = Buffer.from('the quick brown fox jumps over the lazy dog '.repeat(8), 'latin1');
  const profile = byteProfile([...text]);
  assert.ok(profile.printableShare > 0.95);
  assert.match(profile.verdict, /plain text/);
});

test('runWynFuscate emits a report and keeps the body verbatim', async () => {
  const dir = scratch();
  const input = path.join(dir, 'in.lua');
  const output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, GUARD);

  const result = await runWynFuscate(input, output, { wynClean: false });

  assert.strictEqual(result.status, 'ok');
  assert.strictEqual(result.guardOnly, true);
  assert.ok(fs.existsSync(output));

  const text = fs.readFileSync(output, 'utf8');
  // the folded constant table is in the report
  assert.match(text, /31416/);
  // the 2^32 modulus is called out by meaning, not just printed
  assert.match(text, /2\^32 wrap modulus/);
  // the body is present unchanged
  assert.ok(text.includes(GUARD));
  // and the report says plainly that there is no payload
  assert.match(text, /no protected payload/i);
});

test('runWynFuscate refuses to overwrite and refuses in-place output', async () => {
  const dir = scratch();
  const input = path.join(dir, 'in.lua');
  const output = path.join(dir, 'out.lua');
  fs.writeFileSync(input, GUARD);
  fs.writeFileSync(output, 'existing');

  await assert.rejects(() => runWynFuscate(input, output), /WYN_OUTPUT_EXISTS/);
  await assert.rejects(() => runWynFuscate(input, input), /WYN_OUTPUT_(?:SAME_AS_INPUT|EXISTS)/);
});

test('runWynFuscate rejects an empty or unparsable input', async () => {
  const dir = scratch();
  const empty = path.join(dir, 'empty.lua');
  const broken = path.join(dir, 'broken.lua');
  fs.writeFileSync(empty, '');
  fs.writeFileSync(broken, 'local x = ');

  await assert.rejects(() => runWynFuscate(empty, path.join(dir, 'o1.lua')), /WYN_INPUT_EMPTY/);
  await assert.rejects(() => runWynFuscate(broken, path.join(dir, 'o2.lua')), /WYN_PARSE_FAILED/);
});

test('runWynFuscate never executes the sample', async () => {
  const dir = scratch();
  const input = path.join(dir, 'boom.lua');
  const marker = path.join(dir, 'executed');
  fs.writeFileSync(input, `
    local f = io and io.open and io.open("${marker.replace(/\\/g, '/')}", "w")
    if f then f:write("x") f:close() end
    return function() end
  `);
  await runWynFuscate(input, path.join(dir, 'out.lua'));
  assert.strictEqual(fs.existsSync(marker), false, 'the engine must not run the input');
});

test('the .wyn command is registered, dispatched and reachable from the menu', () => {
  const root = path.join(__dirname, '..');
  const commands = fs.readFileSync(path.join(root, 'src/commands.js'), 'utf8');
  const tools = fs.readFileSync(path.join(root, 'src/tools.js'), 'utf8');
  const components = fs.readFileSync(path.join(root, 'src/components.js'), 'utf8');
  const i18n = fs.readFileSync(path.join(root, 'src/i18n.js'), 'utf8');

  assert.match(commands, /'\.wyn':\s*\{\s*key:\s*'wynfuscate'/);
  assert.match(commands, /\\\.wyn/); // the dispatch regex must accept it
  assert.match(tools, /toolKey === 'wynfuscate'/);
  assert.match(components, /\['wynfuscate',\s*'wYnFuscate'/);
  assert.match(components, /help_cmd_wyn/);
  assert.match(i18n, /help_cmd_wyn:/);
});

test('every dispatchable engine appears in the .deobf menu', () => {
  const root = path.join(__dirname, '..', 'src');
  const index = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
  const components = fs.readFileSync(path.join(root, 'components.js'), 'utf8');
  const mapped = [...index.matchAll(/\['([a-z0-9]+)', '(\.[a-z0-9]+)'\]/g)].map(match => match[1]);
  const buttons = new Set([...components.matchAll(/\['([a-z0-9]+)', '/g)].map(match => match[1]));
  const missing = mapped.filter(key => !buttons.has(key));
  assert.deepStrictEqual(missing, [], `engines missing from .deobf: ${missing.join(', ')}`);
  assert.ok(buttons.has('wynfuscate'), 'wYnFuscate must be selectable');
});


// ---------------------------------------------------------------------------
// Variant detection
//
// The shapes below are reduced from real files in terrorlua/obfuscator-samples.
// They are tiny on purpose: the detector keys on structure, not on size, so a
// sample that classifies correctly in 200 bytes classifies the same at 1 MB.
// ---------------------------------------------------------------------------

// A closure-VM shaped sample that also carries a dispatch table and readable
// strings, so the recovered-data path has something to report.
const RICH = '-- Protected by wYnFuscate: https://wynfuscate.com\n'
  + 'return(function(Ja,...)if not Ja then Ja=getfenv end '
  + 'local t = {'
  + Array.from({ length: 104 }, (_, i) => `[${4 + i * 2}]=${i < 3 ? 9 : 8}`).join(',')
  + '} '
  + 'local d = {'
  + Array.from({ length: 91 }, (_, i) => `[${i + 33}]=${i}`).join(',')
  + '} '
  + 'local a = "Players" local b = "GetService" local c = "Instance" '
  + 'local e = getfenv() local f = rawget(_G,"x") '
  + 'return a,b,c end)(...)';

const CLOSURE_VM = `-- Protected by wYnFuscate: https://wynfuscate.com
return(function(Ja,JB,JW,...)if not Ja then Ja=getfenv end if not Ja then Ja=(function()local Js=getfenv;return Js end)()end
if not JB then JB=setmetatable end
local function q1(a,b) local t={} for i=1,#a do t[i]=a[i] end return t end
local function q2(s) local o={} for i=1,#s do o[i]=string.byte(s,i) end return o end
local body=q2("\\027\\076\\117\\097")
return q1(body) end)(...)`;

const BASE85 = `-- Protected by wYnFuscate: https://wynfuscate.com
return(function()local e9=loadstring or load if not e9 then error("\\101\\110\\104\\097\\110\\099\\101\\100")end
local m2,C6,h0,M7=string.byte,string.char,string.sub,math.floor
local L3=table.unpack or unpack
local G7=table.concat
local N2=[[0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#]]
local l4={}for a0=1,#N2 do l4[m2(N2,a0)]=a0-1 end
local function Z8(y7)local d1,n9={},1 local i4,q4=#y7,1 while q4<=i4 do local x3=0 for I1=0,4 do local Z5=m2(y7,q4+I1)if not Z5 then break end x3=x3*85+(l4[Z5]or 0)end q4=q4+5 d1[n9]=M7(x3/16777216)%256;n9=n9+1 end return G7(d1)end
local function a1(E4)local y5=1 local B4=m2(E4,1)or 0 if B4<0 then error("bad")end y5=5 local m3=4294967295 local T9=0 for S6=1,5 do T9=T9*256+m2(E4,y5)or 0 end local E2=16777216 local J9={}for M9=1,8128 do J9[M9]=1024 end local function s5(i)local k1=J9[i]local X6=M7(m3/2048)*k1 if T9<X6 then m3=X6 J9[i]=k1+M7((2048-k1)/32)return 0 else m3=m3-X6 T9=T9-X6 return 1 end end return a1 end
local U1=a1(Z8("blob"))
local E5=(getfenv and getfenv(0))or _ENV or _G
local M1=[[=wynfuscate]]
do local E9=debug;local v2=E9 and E9.info;if v2 then local g2,J2=pcall(v2,2,"\\115") end end
local L7,A0=e9(U1,M1)if not L7 then error("failed")end return L7()end)()`;

test('variant: a guard with no payload is named as such', () => {
  const ast = parse(GUARD);
  const features = inspectStructure(GUARD, ast);
  const { best } = identifyVariant(GUARD, ast, features);
  assert.strictEqual(best.id, 'guard-anti-tamper');
});

test('variant: a getfenv-bootstrap closure VM is recognised', () => {
  const ast = parse(CLOSURE_VM);
  const features = inspectStructure(CLOSURE_VM, ast);
  assert.strictEqual(features.getfenvBootstrap, true);
  assert.strictEqual(identifyVariant(CLOSURE_VM, ast, features).best.id, 'closure-vm');
});

test('variant: a base85 bytecode loader is recognised', () => {
  const ast = parse(BASE85);
  const features = inspectStructure(BASE85, ast);
  assert.strictEqual(features.base85Alphabet, true);
  assert.strictEqual(features.streamDecode, true);
  assert.strictEqual(features.chunknameMarker, true);
  assert.strictEqual(identifyVariant(BASE85, ast, features).best.id, 'base85-bytecode');
});

test('variant: a long blob VM is recognised without a getfenv bootstrap', () => {
  const blob = 'A'.repeat(3000);
  const source = `return(function(...)local b="${blob}" for i=1,100 do end return b end)(...)`;
  const ast = parse(source);
  const features = inspectStructure(source, ast);
  assert.strictEqual(features.getfenvBootstrap, false);
  assert.ok(features.longBlob >= 3000);
  assert.strictEqual(identifyVariant(source, ast, features).best.id, 'string-blob-vm');
});

test('a real protected sample is not called a guard, and its body is not echoed', async () => {
  const dir = scratch();
  const input = path.join(dir, 'vm.lua');
  const output = path.join(dir, 'vm.out.lua');
  fs.writeFileSync(input, CLOSURE_VM);

  const result = await runWynFuscate(input, output, { wynClean: false });

  assert.strictEqual(result.guardOnly, false);
  assert.strictEqual(result.variant, 'closure-vm');
  const text = fs.readFileSync(output, 'utf8');
  // Policy changed: a protected sample is ciphertext, so echoing it produced a
  // result file that was just the encrypted input. It is no longer appended.
  assert.ok(!text.includes(CLOSURE_VM), 'ciphertext must not be appended');
  assert.match(text, /protected sample/i);
});

test('a Luau-only sample reports its banner instead of failing outright', async () => {
  const dir = scratch();
  const input = path.join(dir, 'luau.lua');
  const output = path.join(dir, 'luau.out.lua');
  // `continue` is Luau-only and luaparse cannot parse it.
  fs.writeFileSync(input, '-- Protected by wYnFuscate: https://wynfuscate.com\nfor i = 1, 3 do if i > 1 then continue end end\n');

  const result = await runWynFuscate(input, output, { wynClean: false });

  assert.strictEqual(result.parseMode, 'unparsed');
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /Luau-only syntax/);
});

test('an unparsable file with no wYnFuscate banner is still rejected', async () => {
  const dir = scratch();
  const input = path.join(dir, 'junk.lua');
  fs.writeFileSync(input, 'local x = ');
  await assert.rejects(() => runWynFuscate(input, path.join(dir, 'o.lua')), /WYN_PARSE_FAILED/);
});


// ---------------------------------------------------------------------------
// base85 payload layer
//
// Verified against the real corpus: 8 samples carry this layer, 4 of them with a
// real 0xFFFFFFFF container header. The layer is arithmetic only, so it can be
// asserted exactly.
// ---------------------------------------------------------------------------

const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#';

function encodeBase85(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length; i += 4) {
    const chunk = [bytes[i], bytes[i + 1] ?? 0, bytes[i + 2] ?? 0, bytes[i + 3] ?? 0];
    let value = ((chunk[0] << 24) | (chunk[1] << 16) | (chunk[2] << 8) | chunk[3]) >>> 0;
    const digits = new Array(5);
    for (let j = 4; j >= 0; j -= 1) { digits[j] = ALPHA[value % 85]; value = Math.floor(value / 85); }
    out.push(digits.join(''));
  }
  return out.join('');
}

test('base85: a round trip returns the original bytes', () => {
  const original = Uint8Array.from([0xff, 0xff, 0xff, 0xff, 8, 0x18, 0xde, 0xe6, 0x92, 0x25]);
  const { bytes, rejected } = decodeBase85Groups(encodeBase85(original));
  assert.strictEqual(rejected, 0);
  assert.deepStrictEqual([...bytes.subarray(0, original.length)], [...original]);
});

test('base85: the real container header decodes to the sentinel size', () => {
  // the exact prefix measured in ClosedBeta/cde8f71df0c232d4.lua
  const text = encodeBase85(Uint8Array.from([0xff, 0xff, 0xff, 0xff, 0x08, 0x18, 0xde, 0xe6]));
  const { bytes } = decodeBase85Groups(text);
  const container = describeContainer(bytes);
  assert.strictEqual(container.declaredSize, 4294967295);
  assert.strictEqual(container.declaredIsSentinel, true);
  assert.strictEqual(container.plausible, false);
  assert.match(container.head, /^ff ff ff ff/);
});

test('base85: a plausible size is not reported as a sentinel', () => {
  const container = describeContainer(Uint8Array.from([0x00, 0x03, 0xb0, 0x00, 1, 2, 3, 4]));
  assert.strictEqual(container.declaredSize, 241664);
  assert.strictEqual(container.declaredIsSentinel, false);
  assert.strictEqual(container.plausible, true);
});

test('base85: characters outside the alphabet abort the group instead of inventing bytes', () => {
  // NOTE: '!' and '#' are part of the alphabet, so they are not "invalid".
  // Tilde and space genuinely are not.
  const allBad = decodeBase85Groups('~~~~~');
  assert.strictEqual(allBad.bytes.length, 0);
  assert.strictEqual(allBad.rejected, 1);
  const trailing = decodeBase85Groups(`${encodeBase85(Uint8Array.from([1, 2, 3, 4]))}~~~~~`);
  assert.strictEqual(trailing.bytes.length, 4);
  assert.strictEqual(trailing.rejected, 1);
});

test('entropy separates an encoded blob from plain text', () => {
  const noise = Uint8Array.from(Array.from({ length: 2048 }, (_, i) => (i * 137 + 41) % 256));
  assert.ok(entropyOf(noise) > 7.5);
  const text = Uint8Array.from(Buffer.from('the quick brown fox '.repeat(64), 'latin1'));
  assert.ok(entropyOf(text) < 5);
});

test('longestLiteral picks the payload, not the first string', () => {
  const ast = parse('local a = "small" local b = "' + 'x'.repeat(400) + '" local c = "mid"');
  assert.strictEqual(longestLiteral(ast).byteLength, 400);
});

test('the engine decodes the base85 layer and says the next one is left alone', async () => {
  const dir = scratch();
  const input = path.join(dir, 'layer.lua');
  const output = path.join(dir, 'layer.out.lua');
  // a reduced base85 wrapper with a sentinel container header
  const payload = encodeBase85(Uint8Array.from([0xff, 0xff, 0xff, 0xff, ...Array.from({ length: 600 }, (_, i) => (i * 7) % 256)]));
  fs.writeFileSync(input, `-- Protected by wYnFuscate: https://wynfuscate.com
local N2=[[0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#]]
local function Z8(y7) local d1,n9={},1 local i4,q4=#y7,1 while q4<=i4 do local x3=0 for I1=0,4 do local Z5=string.byte(y7,q4+I1)if not Z5 then break end x3=x3*85 end q4=q4+5 end return d1 end
local function a1(E4) local m3=4294967295 local J9={} for M9=1,8128 do J9[M9]=1024 end local function s5(i) local k1=J9[i] local X6=math.floor(m3/2048)*k1 if 0<X6 then m3=X6 return 0 end return 1 end return a1 end
local J3="${payload}"
local e9=loadstring or load
return function() end`);

  const result = await runWynFuscate(input, output, { wynClean: false });

  assert.strictEqual(result.variant, 'base85-bytecode');
  assert.ok(result.report.payloadDecoded > 600, 'the base85 layer must be decoded');
  const text = fs.readFileSync(output, 'utf8');
  assert.match(text, /base85 payload layer/);
  assert.match(text, /0xFFFFFFFF sentinel/);
  assert.match(text, /not stock LZMA1/);
  assert.match(text, /left encoded on purpose/);
});

test('a sample without a base85 layer reports no decoded payload', async () => {
  const dir = scratch();
  const input = path.join(dir, 'vm.lua');
  const output = path.join(dir, 'vm.out.lua');
  fs.writeFileSync(input, CLOSURE_VM);
  const result = await runWynFuscate(input, output);
  assert.strictEqual(result.report.payloadDecoded, 0);
  assert.doesNotMatch(fs.readFileSync(output, 'utf8'), /base85 payload layer/);
});


// ---------------------------------------------------------------------------
// Router registration
//
// The previous test suite only searched the source text for strings, so it
// passed while \`.wyn\` was absent from TOOL_COMMANDS and the bot silently
// ignored the command. These checks run the router instead of reading it.
// ---------------------------------------------------------------------------

test('every command in commands.js is accepted by the router', () => {
  const fs2 = require('node:fs');
  const path2 = require('node:path');
  const src = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'commands.js'), 'utf8');
  const index = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'index.js'), 'utf8');

  // every key in the TOOL_COMMANDS set
  const setBlock = /const TOOL_COMMANDS = new Set\(\[([\s\S]*?)\]\)/.exec(index);
  assert.ok(setBlock, 'TOOL_COMMANDS set not found');
  const registered = new Set([...setBlock[1].matchAll(/'(\.[a-z0-9]+)'/gi)].map(m => m[1]));

  // every command literal defined in commands.js
  const defined = new Set([...src.matchAll(/^\s*'(\.\w+)':\s*\{/gm)].map(m => m[1]));

  const missing = [...defined].filter(cmd => !registered.has(cmd));
  assert.deepStrictEqual(missing, [], `commands defined but not routed: ${missing.join(', ')}`);
});

test('the router accepts .wyn and maps it to the engine key', () => {
  const fs2 = require('node:fs');
  const path2 = require('node:path');
  const index = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'index.js'), 'utf8');

  const setBlock = /const TOOL_COMMANDS = new Set\(\[([\s\S]*?)\]\)/.exec(index)[1];
  assert.match(setBlock, /'\.wyn'/, '.wyn must be in TOOL_COMMANDS or the bot ignores it');

  const mapBlock = /const TOOL_COMMAND_FOR_KEY = new Map\(\[([\s\S]*?)\]\)/.exec(index)[1];
  assert.match(mapBlock, /\['wynfuscate', '\.wyn'\]/);
});

test('every engine key in commands.js is reachable from tools.js dispatch', () => {
  const fs2 = require('node:fs');
  const path2 = require('node:path');
  const src = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'commands.js'), 'utf8');
  const tools = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'tools.js'), 'utf8');

  const keys = [...new Set([...src.matchAll(/key:\s*'([a-z0-9-]+)'/g)].map(m => m[1]))];
  // Several engines are dispatched through a script map or a plugin table rather
  // than a `toolKey ===` branch, so the check is "mentioned in tools.js at all",
  // which is the property that actually matters.
  // meta-commands are handled before dispatch and have no engine of their own
  const meta = new Set(['deobf', 'detect', 'decomplier', 'get']);
  const missing = keys.filter(key => !meta.has(key) && !new RegExp(`'${key}'`).test(tools));
  assert.deepStrictEqual(missing, [], `engine keys never referenced by tools.js: ${missing.join(', ')}`);
});


test('the router parses and accepts .wyn end to end', () => {
  // This is the check that was missing: the previous suite only searched source
  // text, so it passed while the command was silently dropped at routing.
  const { parseCommand } = require('../src/commands');
  const { isToolCommand } = require('../src/index');

  const parsed = parseCommand('.wyn https://example.com/a.lua');
  assert.strictEqual(parsed.kind, 'tool');
  assert.strictEqual(parsed.command, '.wyn');
  assert.strictEqual(isToolCommand('.wyn'), true);
});

test('every tool command parses and is accepted by the router', () => {
  const fs2 = require('node:fs');
  const path2 = require('node:path');
  const { parseCommand } = require('../src/commands');
  const { isToolCommand } = require('../src/index');
  const src = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'commands.js'), 'utf8');

  const commands = [...new Set([...src.matchAll(/^\s*'(\.\w+)':\s*\{/gm)].map(m => m[1]))];
  const broken = commands.filter((cmd) => {
    const parsed = parseCommand(`${cmd} https://example.com/a.lua`);
    return parsed.kind !== 'tool' || !isToolCommand(cmd);
  });
  assert.deepStrictEqual(broken, [], `commands that parse or route incorrectly: ${broken.join(', ')}`);
});


// ---------------------------------------------------------------------------
// Constants, environment surface, and the body-echo policy
// ---------------------------------------------------------------------------

test('a byte-keyed table is reported as an index table, not a decoy', () => {
  // This is the real 91-entry table shape: keys are printable ASCII bytes and
  // values are a permutation of 0..90. An earlier version of this engine called
  // it a decoy because it compared values against field order instead of the
  // key, which is a bug that made a real table look worthless.
  const pairs = [];
  const alphabet = 'w2}qca4QuGh=0JimWUy!zfkVt&oD59sL6>pKgIe%H1SYP<R]:nA7Ovx[F$C(.#@/)NBrE3*{ldb-X?Mj8+^TZ|;, _`~';
  for (let i = 0; i < 91; i++) pairs.push(`[${alphabet.charCodeAt(i)}]=${i}`);
  const tables = classifyTables(parse(`local t = {${pairs.join(',')}}`));

  assert.strictEqual(tables.length, 1);
  assert.strictEqual(tables[0].kind, 'byte-index-table');
  assert.strictEqual(tables[0].entries, 91);
  assert.strictEqual(tables[0].asciiKeys, 91);
});

test('a table with two distinct values is reported as shape, never as a handler map', () => {
  // 104 opcode keys, value 8 except three that are 9. Calling this "104 opcodes
  // with 2 distinct handler ids" contradicted itself: a per-opcode map cannot
  // have two distinct values. The report must state the shape and stop.
  // keys chosen to include 94, 95 and 96, matching the measured sample
  const keys = [94, 95, 96];
  for (let k = 4; keys.length < 104; k++) if (!keys.includes(k)) keys.push(k);
  const pairs = keys.map(k => `[${k}]=${[94, 95, 96].includes(k) ? 9 : 8}`);
  const [table] = classifyTables(parse(`local t = {${pairs.join(',')}}`));

  assert.strictEqual(table.kind, 'numeric-table');
  assert.strictEqual(table.dominantValue, 8);
  // 101 of 104 keys carry the value 8; the three that differ are reported by key,
  // which is the only claim the data supports.
  assert.strictEqual(table.dominantCount, 101);
  assert.deepStrictEqual(table.exceptions.sort((a, b) => a - b), [94, 95, 96]);
});

test('the environment log names the builtins the wrapper re-derives', () => {
  const source = 'local a = getfenv() local b = setmetatable({},{}) local c = rawget(_G,"x") local d = string.char(103,101,116,102,101,110,118)';
  const taps = detectTaps(parse(source)).map(t => t.name);
  assert.ok(taps.some(t => t.startsWith('getfenv')), 'getfenv must be reported');
  assert.ok(taps.some(t => t.startsWith('setmetatable')), 'setmetatable must be reported');
  assert.ok(taps.some(t => t.startsWith('rawget')), 'rawget must be reported');
  assert.ok(taps.some(t => t.includes('string.char')), 'string.char spelling must be decoded');
});

test('plain strings are extracted without the encoded payload', () => {
  const payload = 'x'.repeat(4000);
  const ast = parse(`local p = "${payload}" local a = "Players" local b = "GetService"`);
  const strings = collectTextStrings(ast);
  assert.ok(strings.includes('Players'));
  assert.ok(strings.includes('GetService'));
  assert.ok(!strings.includes(payload), 'the payload must not be listed as a plain string');
});

test('a protected sample does NOT get its body appended', async () => {
  const dir = scratch();
  const input = path.join(dir, 'vm.lua');
  const output = path.join(dir, 'vm.out.lua');
  fs.writeFileSync(input, CLOSURE_VM);

  const result = await runWynFuscate(input, output, { wynClean: false });
  const text = fs.readFileSync(output, 'utf8');

  assert.strictEqual(result.guardOnly, false);
  assert.strictEqual(result.report.bodyEchoed, false);
  assert.ok(!text.includes(CLOSURE_VM), 'ciphertext must not be echoed into the result');
  assert.match(text, /protected body is NOT appended/);
  assert.match(text, /ciphertext, not source/);
  // the result is a report, not a payload carrier
  assert.ok(text.length < 100 * 1024);
});

test('a small guard-only sample is still echoed so the report can be checked', async () => {
  const dir = scratch();
  const input = path.join(dir, 'guard.lua');
  const output = path.join(dir, 'guard.out.lua');
  fs.writeFileSync(input, GUARD);

  const result = await runWynFuscate(input, output, { wynClean: false });
  const text = fs.readFileSync(output, 'utf8');

  assert.strictEqual(result.guardOnly, true);
  assert.strictEqual(result.report.bodyEchoed, true);
  assert.ok(text.includes(GUARD));
});

test('the report always carries an environment log section', async () => {
  const dir = scratch();
  const input = path.join(dir, 'vm.lua');
  const output = path.join(dir, 'vm.out.lua');
  fs.writeFileSync(input, CLOSURE_VM);

  await runWynFuscate(input, output, { wynClean: false });
  const text = fs.readFileSync(output, 'utf8');

  assert.match(text, /environment log \(simulated, static\)/);
  assert.match(text, /Not an interpreter run/);
  assert.match(text, /wrapper entry/);
});


// ---------------------------------------------------------------------------
// Dialect diagnostics
//
// Verified in wasmoon (Lua 5.4): string.char(300) raises "value out of range",
// while Lua 5.1 wraps it. That difference is why a 5.1-targeted wrapper aborts
// inside the simulator with "attempt to perform arithmetic on a nil value".
// ---------------------------------------------------------------------------

test('string.char bytes above 255 are flagged as a 5.1/5.4 divergence', () => {
  const bad = stringCharOutOfRange(parse('local a = string.char(103,101,300)'));
  assert.strictEqual(bad.length, 1);
  assert.deepStrictEqual(bad[0].bad, [300]);

  const good = stringCharOutOfRange(parse('local a = string.char(103,101,116)'));
  assert.deepStrictEqual(good, []);
});

test('string.char calls are counted, including the ones that spell out builtins', () => {
  assert.strictEqual(stringCharCalls(parse('local a = string.char(1) local b = string.char(2)')), 2);
  assert.strictEqual(stringCharCalls(parse('local a = 1')), 0);
});

test('the environment log explains the 5.4 abort instead of only printing it', async () => {
  const dir = scratch();
  const input = path.join(dir, 'vm.lua');
  fs.writeFileSync(input, CLOSURE_VM);
  const output = path.join(dir, 'vm.out.lua');

  await runWynFuscate(input, output);
  const text = fs.readFileSync(output, 'utf8');

  assert.match(text, /Dialect note/);
  assert.match(text, /Lua 5\.4/);
  assert.match(text, /attempt to perform arithmetic on a nil value/);
});

test('an out-of-range constant is reported as reproducible, not hypothetical', async () => {
  const dir = scratch();
  const input = path.join(dir, 'badchar.lua');
  fs.writeFileSync(input, '-- Protected by wYnFuscate: https://wynfuscate.com\nreturn(function(Ja,...)if not Ja then Ja=getfenv end local x = string.char(103,101,300) local y = x * 2 return y end)(...)');
  const output = path.join(dir, 'badchar.out.lua');

  await runWynFuscate(input, output, { wynClean: false });
  const text = fs.readFileSync(output, 'utf8');

  assert.match(text, /1 string\.char call\(s\) with an out-of-range byte/);
  assert.match(text, /reproducible rather than hypothetical/);
});


// ---------------------------------------------------------------------------
// Default output is data, not a comment wall
// ---------------------------------------------------------------------------

test('by default the result is a Lua table, not a wall of comments', async () => {
  const dir = scratch();
  const input = path.join(dir, 'vm.lua');
  const output = path.join(dir, 'vm.out.lua');
  fs.writeFileSync(input, RICH);

  await runWynFuscate(input, output);
  const text = fs.readFileSync(output, 'utf8');

  // valid Lua 5.1 the caller can actually consume
  const ast = luaparse.parse(text, { luaVersion: '5.1' });
  assert.ok(ast.body.length > 0);

  assert.match(text, /return recovered/);
  assert.match(text, /recovered\.variant = "closure-vm"/);
  assert.match(text, /recovered\.strings = \{/);
  assert.match(text, /recovered\.numericTables = \{/);
  // comments are a minority of the file, not all of it
  const lines = text.split('\n').filter(l => l.trim());
  const commentLines = lines.filter(l => l.trim().startsWith('--'));
  assert.ok(commentLines.length < lines.length / 2, 'the result must not be mostly comments');
});

test('the clean result carries the recovered values, not prose about them', async () => {
  const dir = scratch();
  const input = path.join(dir, 'vm.lua');
  const output = path.join(dir, 'vm.out.lua');
  fs.writeFileSync(input, RICH);

  await runWynFuscate(input, output);
  const text = fs.readFileSync(output, 'utf8');

  assert.match(text, /"Players"/);
  assert.match(text, /recovered\.environment = \{/);
  assert.ok(!text.includes('return(function('), 'no ciphertext');
  assert.ok(!text.includes('z-7z'), 'no repository name in the output');
  assert.ok(!/generated by/.test(text), 'no attribution banner');
});


// ---------------------------------------------------------------------------
// Command surface
// ---------------------------------------------------------------------------

test('.wyn defaults to recovered data and --report asks for the prose form', () => {
  const { parseCommand } = require('../src/commands');

  const plain = parseCommand('.wyn');
  assert.strictEqual(plain.kind, 'tool');
  assert.ok(!plain.wynReport, 'the default must be the data form');

  const report = parseCommand('.wyn --report');
  assert.strictEqual(report.kind, 'tool');
  assert.strictEqual(report.wynReport, true);

  assert.strictEqual(parseCommand('.wyn --bogus').kind, 'invalid');
  assert.strictEqual(parseCommand('.wyn --report --report').kind, 'invalid');
});

test('the router forwards --report as wynClean:false, and nothing else', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
  assert.match(source, /wynClean:\s*parsed\.command === '\.wyn' \? parsed\.wynReport !== true : undefined/);
});
