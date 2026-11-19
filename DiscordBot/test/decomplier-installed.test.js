'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { decompile } = require('../src/decomplier');
const root = path.resolve(__dirname, '../../Decompliers');

async function paths(t, source) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'decomplier-installed-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'input.txt'), output = path.join(dir, 'out.lua');
  await fs.writeFile(input, source);
  return { input, output, options: { root, tmpDir: dir, timeoutMs: 30000 } };
}

test('installed Hercules tool returns a marked candidate, not verified source', async t => {
  const p = await paths(t, `-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.
-- Status: PARTIAL_SUCCESS
local function candidate_entry(__herc_vm_tostring)
  return function()
    local Reg1
    local __herc_pc = 0
    while true do
      if __herc_pc == 0 then
        Reg1 = print
        Reg1("trusted synthetic test")
        return
      else
        error("invalid Hercules control-flow target")
      end
    end
  end
end
`);
  const result = await decompile(p.input, p.output, p.options);
  const output = await fs.readFile(p.output, 'utf8');
  assert.equal(result.family, 'Hercules'); assert.equal(result.mode, 'candidate');
  assert.match(output, /^-- UNVERIFIED HERCULES CANDIDATE/);
  assert.match(output, /trusted synthetic test/);
  assert.doesNotMatch(output, /anti-tamper prelude removed/);
});

test('headerless Hercules candidate wrapper is routed without executing it', async t => {
  const p = await paths(t, `local function candidate_entry(__herc_vm_type)
return function()
local __herc_pc = 0
while true do
if __herc_pc == 0 then return else error("invalid") end
end
end
end`);
  const result = await decompile(p.input, p.output, p.options);
  assert.equal(result.family, 'Hercules'); assert.equal(result.mode, 'candidate');
});

test('installed Hercules rejects a constants-only report rather than inventing a program', async t => {
  const p = await paths(t, 'HERCULES CONSTANTS ONLY — NOT A DECOMPILED PROGRAM\nStatus: PARTIAL_SUCCESS\n1: "hello"\n');
  await assert.rejects(decompile(p.input, p.output, p.options), { code: 'DECOMPLIER_FAILED' });
});

test('installed Luast reports formatting as formatting, never recovered source', async t => {
  const p = await paths(t, '-- Static Luast data dump; this is NOT reconstructed source.\nreturn {\nsource_recovered = false,\nconstants = {"hello"},\n}\n');
  const result = await decompile(p.input, p.output, p.options);
  const output = await fs.readFile(p.output, 'utf8');
  assert.equal(result.family, 'Luast'); assert.equal(result.mode, 'formatted');
  assert.match(output, /source_recovered = false/);
  assert.match(output, /constants/);
});

test('Luast readable-result banner identifies its toolkit for formatting only', async t => {
  const p = await paths(t, '-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)\nif true then\nprint("synthetic")\nend\n');
  const result = await decompile(p.input, p.output, p.options);
  assert.equal(result.family, 'Luast'); assert.equal(result.mode, 'formatted');
  assert.match(await fs.readFile(p.output, 'utf8'), /  print/);
});

test('Luast keeps the original when formatting would change a multiline string', async t => {
  const p = await paths(t, '-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)\r\nlocal text = [=[line one\r\nline two]=]\r\n');
  const result = await decompile(p.input, p.output, p.options);
  assert.equal(result.mode, 'formatted');
  assert.equal(await fs.readFile(p.output, 'utf8'), await fs.readFile(p.input, 'utf8'));
});
