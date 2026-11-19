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
    author: { id, bot: false }, guildId: null, channelId: 'channel', reply: async () => status });
  assert.equal(edits.length, 0); assert.equal(sends.length, 1);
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
  assert.match(JSON.stringify(result.components), /Unverified Hercules candidate/);
  assert.match(result.contents, /^-- UNVERIFIED HERCULES CANDIDATE/);
});

test('Discord labels Luast output as formatted data, not recovered code', async () => {
  source = '-- Static Luast data dump; this is NOT reconstructed source.\nreturn {source_recovered = false}\n';
  const result = await submit('installed-luast-message');
  assert.equal(result.files[0].name, 'input.formatted.txt');
  assert.match(JSON.stringify(result.components), /only adjusted indentation/);
  assert.match(result.contents, /source_recovered = false/);
});
