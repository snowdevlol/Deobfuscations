'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const download = require('../src/download');
let source = '';
download.downloadFromUrl = async () => ({ buffer: Buffer.from(source), name: 'input.txt' });
const { handleMessage } = require('../src/index');

async function submit(id) {
  const sends = [], edits = [];
  const status = {
    editable: true, edit: async p => edits.push(p), delete: async () => {},
    channel: { send: async p => { sends.push({ ...p, contents: fs.readFileSync(p.files[0].attachment, 'utf8') }); return { attachments: { size: 1 } }; } },
  };
  await handleMessage({ content: '.decomplier https://example.org/a.txt', attachments: { values: () => [] },
    author: { id, bot: false }, guildId: '1562196937506295928', channelId: 'channel', reply: async () => status });
  // The processing message is edited as the pipeline advances: every edit is a progress
  // card, and the result is the one message that is sent.
  assert.ok(edits.every(p => p.flags === (1 << 15) && p.content === undefined));
  assert.equal(sends.length, 1);
  return sends[0];
}

test('Discord labels installed Hercules output as an unverified text candidate', async () => {
  source = `-- PARTIAL, UNVERIFIED CODE CANDIDATE; NOT THE ORIGINAL PROGRAM.
local function candidate_entry(__herc_vm_type)
 return function()
  local Reg1
  local __herc_pc=0
  while true do
   if __herc_pc==0 then Reg1=print; Reg1("synthetic"); return else error("invalid") end
  end
 end
end`;
  const result = await submit('installed-hercules-message');
  assert.equal(result.files[0].name, 'input.candidate.txt');
  assert.match(JSON.stringify(result.components), /Unverified reconstruction; behavior may differ/);
  assert.match(result.contents, /^-- UNVERIFIED HERCULES CANDIDATE/);
});

test('Discord labels Luast output as formatted data, not recovered code', async () => {
  source = '-- Static Luast data dump; this is NOT reconstructed source.\nreturn {source_recovered = false}\n';
  const result = await submit('installed-luast-message');
  assert.equal(result.files[0].name, 'input.formatted.txt');
  assert.match(JSON.stringify(result.components), /No dispatcher recovered/);
  assert.match(result.contents, /source_recovered = false/);
});

test('Discord sends reconstructed Luast source with a partial-equivalence warning', async () => {
  source = `-- Deobfuscated by Arena Deobfuscations (Luast Deobfuscation)
local Arena1 = 0
while true do
  Arena1 += 10
  if Arena1 == 10 then
    print("synthetic")
    Arena1 = 1
  else
    break
  end
end`;
  const result = await submit('installed-luast-decompiled');
  assert.equal(result.files[0].name, 'input.luast.deobfuscated.luau');
  assert.match(JSON.stringify(result.components), /Partial control-flow reconstruction/);
  assert.match(result.contents, /print\("synthetic"\)/);
  assert.doesNotMatch(result.contents, /while true/);
});

test('Discord Goofy decompiler returns Lua with an unverified candidate warning', async () => {
  source = '-- Arena Goofy v11 reconstructed source; behavior not verified.\n' +
    'local unpack_values=table.unpack or unpack\nlocal function pack_values(...) return {n=select("#",...),...} end\n' +
    'local function f() local p=pack_values(compute()) return unpack_values(p,1,p.n) end\npack_values(print("synthetic"))\nreturn f\n';
  const result=await submit('installed-goofy-decompiled');
  assert.equal(result.files[0].name,'input.goofy.readable-candidate.lua');
  assert.match(result.contents,/NOT THE ORIGINAL PROGRAM/);
  assert.match(result.contents,/return compute\(\)/);
  assert.match(JSON.stringify(result.components),/Unverified candidate/);
});
