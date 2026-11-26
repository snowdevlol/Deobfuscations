'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {specializeDispatcher} = require('../src/luraph-dispatch-static');

const synthetic = `local opcodes={}
while true do
 local op=opcodes[pc];
 if op < 128 then
   if not (op >= 64) then x = 1 else x = 2 end
 else
   if unknown then x = 3 else x = 4 end
 end;
 pc += 1
end`;

test('specializes opcode comparisons, retaining unknown conditions and fallback', () => {
  const {output, simplified} = specializeDispatcher(synthetic);
  assert.equal(simplified, 256);
  assert.match(output, /if op == 0 then\s+do do x = 1 end end/);
  assert.match(output, /elseif op == 64 then\s+do do x = 2 end end/);
  assert.match(output, /elseif op == 128 then\s+do if unknown then x = 3 else x = 4 end end/);
  assert.match(output, /else\s+if op < 128 then/);
  assert.match(output, /pc \+= 1/);
});

test('stops before statements that can mutate the opcode', () => {
  const source = `local t={}; while true do local op=t[pc]; if op < 128 then op = 2; if op == 2 then f() end else g() end; pc += 1 end`;
  const {output} = specializeDispatcher(source);
  assert.match(output, /if op == 0 then\s+do op = 2; if op == 2 then f\(\) end end/);
});

test('distinguishes small reader tags and supports repeat-until dispatch', () => {
  const reader = 'while true do local tag=data[pc]; if tag<7 then f() else g() end; pc+=1 end';
  assert.throws(() => specializeDispatcher(reader), /unsupported/);
  const repeated = 'repeat local op=(code[pc]); if op < 128 then f() else g() end; pc+=1 until false';
  const result = specializeDispatcher(reader + '\n' + repeated);
  assert.equal(result.simplified, 256);
  assert.ok(result.output.startsWith(reader));
  assert.match(result.output, /if op == 0 then/);
  assert.match(result.output, /until false/);
});

test('rejects ambiguous and invalid dispatchers', () => {
  assert.throws(() => specializeDispatcher(synthetic + '\n' + synthetic), /ambiguous/);
  assert.throws(() => specializeDispatcher('this is not valid syntax!'), /syntax/);
  assert.throws(() => specializeDispatcher('return 1'), /unsupported/);
});

const small = process.env.LURAPH_SAMPLE_DIR, large = process.env.LURAPH_REAL_SAMPLE_DIR;
test('specializes VMs from hash-pinned real Luraph samples without execution', {skip:!small || !large}, () => {
  const root = path.resolve(__dirname, '../..');
  const sets = [
    [small, require('../../Luraph/corpus-manifest.json'), [
      '071ece4a4f154e4a.lua','28510f8fae914853.lua',
      '59df62dcfd851ab8.lua','b4c2f23acc55c062.lua'
    ]],
    [large, require('../../Luraph/real-large-corpus.json'), [
      '033c04faccea08b2.lua','38a8df5e16a097d7.lua','46532a1c22ae1572.lua',
      '5f800855954c8458.lua','6c0198df091d53c7.lua','6e5d76f7bb7fd31f.lua',
      '6ee6bdb96f23e47b.lua','8c7924e61ccebd80.lua','a27488578e92a4a0.lua',
      'ba557c6bf499444e.lua','cb3d26a429a7a0ee.lua','cdbb16ff96992e59.lua',
      'cf2a61284ff5c85b.lua','ea267bb2b7df8bdb.lua','f5dd8ca120212581.lua',
      'fdc0e98d5f7b3121.lua'
    ]]
  ];
  for (const [dir, manifest, names] of sets) for (const name of names) {
    const file = path.join(dir, name), item = manifest.samples.find(x => x.file === name);
    const input = fs.readFileSync(file);
    assert.equal(crypto.createHash('sha256').update(input).digest('hex'), item.input_sha256 || item.sha256);
    const extract = spawnSync('python3', ['-c', 'import sys; from unpack_147 import extract_parts; sys.stdout.buffer.write(extract_parts(open(sys.argv[1],"rb").read())[0])', file],
      {cwd:path.join(root, 'Luraph'), maxBuffer:4*1024*1024, timeout:30000});
    assert.equal(extract.status, 0, String(extract.stderr));
    const original = extract.stdout.toString('utf8');
    // Large output ASTs can accumulate substantial native parser memory.
    // Isolate each sample and release the entire process between iterations.
    const runner = `const fs=require('fs');const {specializeDispatcher}=require(${JSON.stringify(path.join(root,'DiscordBot/src/luraph-dispatch-static.js'))});const s=fs.readFileSync(0,'utf8');const a=specializeDispatcher(s);process.stdout.write(JSON.stringify({simplified:a.simplified,bytes:a.output.length}));`;
    const result = spawnSync(process.execPath, ['--max-old-space-size=256', '-e', runner],
      {input:original, maxBuffer:4096, timeout:30000});
    assert.equal(result.status, 0, String(result.stderr));
    const info = JSON.parse(result.stdout);
    assert.equal(info.simplified, 256);
    assert.ok(info.bytes > original.length);
  }
});
