'use strict';
// What the simulated environment must answer when an anti-tamper guard asks it
// to prove it is a Roblox Luau runtime.
//
// Four guard suites were captured from real outputs (Goofy 13.3, Voltfuscator
// 8.1, Centurion 26.2, SnowVeil v4) and every one of them fingerprints the
// engine rather than the script: C-function metadata, frozen-table semantics,
// setfenv on a native, Unicode normal forms, InstanceHandle identity,
// MaterialService overrides, the vector library and the debug profiling
// surface. Those are the checks below; they are asserted on the trace the way
// the other environment tests assert, by running the trusted trace in a real
// Luau VM.
//
// The suites themselves are user-supplied third-party code and are not checked
// in. Point ANTI_TAMPER_DIR at a directory holding them (see
// test/fixtures/anti-tamper/README.md) to run the two end-to-end cases.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { dumpEnvironment } = require('../src/dumper');

const PROBE = `local checks = {}
local function check(name, ok) checks[#checks + 1] = name .. "=" .. tostring(ok) end
check("native_source", debug.info(type, "s") == "[C]")
check("native_math", debug.info(math.floor, "s") == "[C]")
check("native_name", debug.info(math.floor, "n") == "floor")
check("native_what", debug.getinfo(pcall, "S").what == "C")
local frozen = {1}
table.freeze(frozen)
check("frozen", table.isfrozen(frozen))
check("frozen_write", not pcall(function() frozen[1] = 2 end))
check("setfenv_native", not pcall(setfenv, math.floor, {}))
local composed = utf8.char(233)
check("nfd", utf8.nfdnormalize(composed) == utf8.char(101, 769))
check("nfc", utf8.nfcnormalize(utf8.char(101, 769)) == composed)
local handle = InstanceHandle.new(game)
check("handle_identity", InstanceHandle.new(game) == handle)
check("handle_typeof", typeof(handle) == "InstanceHandle")
local material = game:GetService("MaterialService")
material:SetBaseMaterialOverride(Enum.Material.SmoothPlastic, "g2s")
material:SetBaseMaterialOverride(Enum.Material.SmoothPlastic, "g1xzxc")
check("material_roundtrip", material:GetBaseMaterialOverride(Enum.Material.SmoothPlastic) == "g1xzxc")
check("material_absent", material:GetBaseMaterialOverride(Enum.Material.Slate) == "")
check("vector_type", typeof(vector.create(3, 4, 0)) == "Vector3")
check("vector_magnitude", vector.create(3, 4, 0).Magnitude == 5)
check("debug_profile", type(debug.profilebegin) == "function" and type(debug.profileend) == "function")
check("debug_memory", type(debug.setmemorycategory) == "function" and type(debug.getmemorycategory()) == "string")
local text = game:GetService("TextService")
local font = Enum.Font.TitilliumWeb
local wide = text:GetTextSize("hello world", 20, font, Vector2.new(10000, 10000))
local narrow = text:GetTextSize("hello world", 20, font, Vector2.new(10, 10000))
check("text_line_height", wide.Y == 20)
check("text_wraps", narrow.Y > wide.Y)
check("text_scales", text:GetTextSize("hello", 40, font, Vector2.new(10000, 10000)).X
  > text:GetTextSize("hello", 20, font, Vector2.new(10000, 10000)).X)
print(table.concat(checks, "\\n"))`;

test('the environment answers the fingerprint every captured guard suite reads', async () => {
  const { source } = await dumpEnvironment(PROBE);
  const names = [...PROBE.matchAll(/check\("([a-z_]+)"/g)].map(match => match[1]);
  assert.ok(names.length >= 20, 'the probe lost its checks');
  for (const name of names) {
    assert.match(source, new RegExp(`${name}=true`), `${name} did not hold: ${source}`);
    assert.doesNotMatch(source, new RegExp(`${name}=false`), `${name} regressed: ${source}`);
  }
});

// End-to-end cases. Goofy runs its checks at the top level, so the trace shows
// exactly how far it got: it passes the native, metatable, freeze, handle and
// material stages and stops on its two hard-coded font measurements, which
// depend on the rasteriser of the shipped font and cannot be reproduced. The
// other three return verification functions instead of running them, so their
// traces must stay non-executing modules.
const dir = process.env.ANTI_TAMPER_DIR;
const suites = [
  { file: 'goofyscator_antitamper-v13.3.lua.txt', hash: '29d59ee6324bbf69d8a93566ee9f61a275ea8026c29719bd370809b1d5d7ecf3', kind: 'executes' },
  { file: 'voltfuscator_antitamper-8.1.lua.txt', hash: '499211311522cac5baa3618e0f48e858e3a7aa60d4ac831dd976388c63167059', kind: 'module' },
  { file: 'centurion_antitamper-26.2.txt', hash: 'c5d8ab91517a1562a32a22716c32e9850877e50374e584702a892d0f7f59561d', kind: 'module' },
  { file: 'snowveil_antitamper-v4.txt', hash: '26b6e1c79a81d24014f18045047648ec8f4510430d576b1cba34bca15448ae3c', kind: 'module' },
];

for (const suite of suites) test(`captured ${suite.file} through the environment`, { skip: !dir, timeout: 30000 }, async () => {
  const source = fs.readFileSync(path.join(dir, suite.file));
  assert.equal(crypto.createHash('sha256').update(source).digest('hex'), suite.hash);
  const { source: trace } = await dumpEnvironment(source.toString('utf8'));
  assert.doesNotMatch(trace, /tamper bypassed|tamper defeated/i);
  if (suite.kind === 'module') {
    assert.match(trace, /observed top-level return values/);
    assert.doesNotMatch(trace, /Runtime(?: error)?:/);
    return;
  }
  // Every stage before the font metrics has to hold, otherwise the failure name
  // changes: 1501 is the native fingerprint, 1301 the text measurement, 1010
  // the tamper flag. Reaching 1301 means the native, metatable, freeze, select,
  // InstanceHandle and MaterialService stages all answered correctly.
  assert.ok(trace.length > 0, 'the environment produced no trace');
  assert.match(trace, /GetService\("MaterialService"\)/);
  assert.match(trace, /Runtime: runtime error-1301/);
});
