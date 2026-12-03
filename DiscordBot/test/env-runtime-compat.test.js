'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { dumpEnvironment } = require('../src/dumper');

async function run(source, options = {}) {
  return dumpEnvironment(source, { runtime: 'luau', ...options });
}

test('standard Lua behaviour is untouched', async () => {
  const result = await run('print(string.format("%s-%d", "a", 2), table.concat({1,2,3}, "+"), select("#", 1, nil, 3))');
  assert.match(result.source, /print\("a-2", "1\+2\+3", 3\)/);
});

test('Luau syntax runs: compound assignment, continue and string interpolation', async () => {
  const source = [
    'local total = 0',
    'for i = 1, 5 do',
    '  if i == 3 then continue end',
    '  total += i',
    'end',
    'local name = "arena"',
    'print(`total={total} name={name}`)',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /total=12 name=arena/);
});

test('the Roblox mock answers services, instances and lifecycle', async () => {
  const source = [
    'local rs = game:GetService("ReplicatedStorage")',
    'local folder = Instance.new("Folder")',
    'folder.Name = "Holder"',
    'folder.Parent = rs',
    'local part = Instance.new("Part")',
    'part.Parent = folder',
    'print("children", #folder:GetChildren(), part:IsA("BasePart"))',
    'part:Destroy()',
    'print("after", #folder:GetChildren())',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /print\("children", 1, true\)/);
  assert.match(result.source, /print\("after", 0\)/);
});

test('Players, RunService and Workspace answer their documented shape', async () => {
  const source = [
    'local players = game:GetService("Players")',
    'print("local player", players.LocalPlayer ~= nil)',
    'local run = game:GetService("RunService")',
    'if run:IsClient() then print("client") end',
    'print("gravity", workspace.Gravity)',
    'print("storage", typeof(game:GetService("ReplicatedStorage")))',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /print\("local player", true\)/);
  assert.match(result.source, /print\("client"\)/);
  assert.match(result.source, /print\("gravity", 196\.19/);
  assert.match(result.source, /print\("storage", "Instance"\)/);
});

test('typed core properties are numbers and strings, not proxies', async () => {
  const source = [
    'print("place", type(game.PlaceId), game.PlaceId)',
    'print("job", type(game.JobId))',
    'print("gravity", type(workspace.Gravity), workspace.Gravity + 0.8)',
    'print("max", game:GetService("Players").MaxPlayers)',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /print\("place", "number", 1682398744\)/);
  assert.match(result.source, /print\("job", "string"\)/);
  assert.match(result.source, /print\("gravity", "number", 197\)/);
  assert.match(result.source, /print\("max", 12\)/);
});

test('Enum items carry their real numeric value and name', async () => {
  const source = [
    'print("key", Enum.KeyCode.A.Value, Enum.KeyCode.A.Name)',
    'print("material", Enum.Material.Plastic.Value)',
    'print("same", Enum.KeyCode.A == Enum.KeyCode.A)',
    'print("different", Enum.KeyCode.A == Enum.KeyCode.B)',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /print\("key", 97, "A"\)/);
  assert.match(result.source, /print\("material", 256\)/);
  assert.match(result.source, /print\("same", true\)/);
  assert.match(result.source, /print\("different", false\)/);
});

test('Vector3 and CFrame statics and arithmetic work', async () => {
  const source = [
    'print("zero", Vector3.zero.X, Vector3.zero.Y, Vector3.zero.Z)',
    'print("axes", Vector3.xAxis.X, Vector3.yAxis.Y, Vector3.zAxis.Z)',
    'print("mag", Vector3.new(3, 4, 0).Magnitude)',
    'local cf = CFrame.new(1, 2, 3)',
    'print("cf", cf.Position.X, cf.Position.Y, cf.Position.Z)',
    'print("mul", (cf * Vector3.new(0, 0, 1)).Z)',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /print\("zero", 0, 0, 0\)/);
  assert.match(result.source, /print\("axes", 1, 1, 1\)/);
  assert.match(result.source, /print\("mag", 5\)/);
  assert.match(result.source, /print\("cf", 1, 2, 3\)/);
  assert.match(result.source, /print\("mul", 4\)/);
});

test('task scheduling is simulated and cancellable', async () => {
  const source = [
    'local ran = 0',
    'local thread = task.delay(0.1, function() ran += 1 end)',
    'task.cancel(thread)',
    'task.spawn(function() print("spawn ran") end)',
    'task.wait(0.2)',
    'print("ran", ran)',
  ].join('\n');
  const result = await run(source, { scheduler: 'deterministic' });
  assert.match(result.source, /print\("spawn ran"\)/);
  assert.match(result.source, /task\.cancel marked a simulated task/);
  assert.match(result.source, /print\("ran", 0\)/);
});

test('TweenInfo, collectgarbage and Vector2 statics exist', async () => {
  const source = [
    'local info = TweenInfo.new(0.25, Enum.EasingStyle.Quart, Enum.EasingDirection.Out)',
    'print("tween", info.Time, info.Reverses)',
    'print("gc", type(collectgarbage("count")))',
    'print("v2", Vector2.zero.X, Vector2.one.Y)',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /print\("tween", 0\.25, false\)/);
  assert.match(result.source, /print\("gc", "number"\)/);
  assert.match(result.source, /print\("v2", 0, 1\)/);
});

test('EncodingService computes Base64 and refuses what it cannot do', async () => {
  const source = [
    'local encoding = game:GetService("EncodingService")',
    'print("encode", encoding:Base64Encode("hello"))',
    'print("decode", encoding:Base64Decode("aGVsbG8="))',
    'local ok, err = pcall(function() return encoding:DecompressBuffer(buffer.create(4), Enum.CompressionAlgorithm.Zstd) end)',
    'print("decompress", tostring(ok), tostring(err):find("not simulated", 1, true) ~= nil)',
    'local ok2 = pcall(function() return encoding:ComputeStringHash("x") end)',
    'print("hash", tostring(ok2))',
  ].join('\n');
  const result = await run(source);
  assert.match(result.source, /print\("encode", "aGVsbG8="\)/);
  assert.match(result.source, /print\("decode", "hello"\)/);
  assert.match(result.source, /print\("decompress", "false", true\)/);
  assert.match(result.source, /print\("hash", "false"\)/);
});

test('invented answers are counted instead of hidden', async () => {
  const clean = await run('local part = Instance.new("Part") print(part.Name)');
  assert.deepEqual(clean.stats.diagnostics.fabricated, { services: 0, classes: 0, members: 0 });

  const invented = await run([
    'game:GetService("QuantumFluxService")',
    'Instance.new("NotARealClass")',
    'local value = workspace.ImaginaryThing',
  ].join('\n'));
  assert.equal(invented.stats.diagnostics.fabricated.services, 1);
  assert.equal(invented.stats.diagnostics.fabricated.classes, 1);
  assert.ok(invented.stats.diagnostics.fabricated.members >= 1);
});

test('a large input still runs and completes', { timeout: 180000 }, async () => {
  const lines = [];
  for (let i = 0; i < 40000; i += 1) lines.push(`local value${i} = ${i}`);
  lines.push('print("large done")');
  const source = lines.join('\n');
  assert.ok(Buffer.byteLength(source) > 900000, 'the sample should be about 1 MiB');
  const result = await run(source, { timeoutMs: 120000 });
  assert.match(result.source, /large done/);
  assert.equal(result.stats.diagnostics.status, 'completed');
  assert.equal(result.stats.diagnostics.outputLimit, false);
});
