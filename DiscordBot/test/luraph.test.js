'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {runLuraph} = require('../src/luraph');
const {parseCommand} = require('../src/commands');

test('Luraph command is registered', () => {
  assert.equal(parseCommand('.lph').tool.key, 'luraph');
});
test('unsupported input is delivered unchanged, not called a deobfuscation', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    const input = path.join(dir, 'in'), output = path.join(dir, 'out');
    await fs.writeFile(input, 'print("hello")');
    const result = await runLuraph(input, output);
    assert.equal(result.luraphMode, 'unchanged');
    assert.equal(await fs.readFile(output, 'utf8'), 'print("hello")');
    await assert.rejects(runLuraph(input, output));
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});
test('failed worker output is never delivered', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    const input = path.join(dir,'in'), output = path.join(dir,'out');
    await fs.writeFile(input, 'untrusted');
    const result = await runLuraph(input, output, {runProcess: async (_cmd, args) => {
      await fs.writeFile(args.at(-2), 'unsafe partial'); throw Error('failure');
    }});
    assert.equal(result.luraphMode, 'unchanged');
    assert.equal(await fs.readFile(output, 'utf8'), 'untrusted');
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});

test('real worker extracts a synthetic envelope without executing it', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    const input = path.resolve(__dirname, '../../Luraph/synthetic-input.lua');
    const result = await runLuraph(input, path.join(dir, 'out'));
    assert.equal(result.luraphMode, 'partial_vm');
    assert.match(await fs.readFile(result.outputPath, 'utf8'), /NOT original source/);
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});

test('single-stream modes are distinguished and preserve the exact input', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    for (const [fixture, expected] of [
      ['synthetic-single-zstd.lua', 'partial_embedded_vm'],
      ['synthetic-single-unknown.lua', 'partial_encoded_blob'],
    ]) {
      const input = path.resolve(__dirname, '../../Luraph', fixture);
      const result = await runLuraph(input, path.join(dir, fixture + '.txt'));
      assert.equal(result.luraphMode, expected);
      const original = await fs.readFile(input);
      const output = await fs.readFile(result.outputPath);
      assert.notEqual(output.indexOf(original), -1);
    }
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});

test('an oversized bundle falls back to the original when it fits', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lph-test-'));
  try {
    const input = path.resolve(__dirname, '../../Luraph/synthetic-input.lua');
    const original = await fs.readFile(input);
    const result = await runLuraph(input, path.join(dir, 'out'), {maxOutputBytes: original.length + 10});
    assert.equal(result.luraphMode, 'unchanged');
    assert.deepEqual(await fs.readFile(result.outputPath), original);
  } finally { await fs.rm(dir, {recursive:true, force:true}); }
});
