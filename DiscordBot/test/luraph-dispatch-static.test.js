'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {specializeDispatcher, liftKnownInstruction, inferPrototypeLayout, liftKnownInstructionByFields, liftInstructionBatch} = require('../src/luraph-dispatch-static');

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

test('lifts explicitly supplied instruction operands without evaluating code', () => {
  const source = 'repeat local op=code[pc]; if op<128 then R[a[pc]]=b[pc] else R[a[pc]]=true end; pc+=1 until false';
  const got = liftKnownInstruction(source, 20, {a:5,b:'A\0é'});
  assert.equal(got.replacements, 2);
  assert.match(got.code, /R\[\(5\)\]=\("\\065\\000\\195\\169"\)/);
  assert.throws(() => liftKnownInstruction(source, 20, {a:5}), /program counter/);
  assert.throws(() => liftKnownInstruction(source.replace('R[a[pc]]=b[pc]', 'pc=pc+1;R[a[pc]]=b[pc]'), 20, {a:5,b:3}), /mutates/);
  assert.throws(() => liftKnownInstruction(source.replace('R[a[pc]]=b[pc]', 'a[pc]=b[pc]'), 20, {a:5,b:3}), /mutates/);
  assert.throws(() => liftKnownInstruction(source.replace('R[a[pc]]=b[pc]', '(a)[pc]=b[pc]'), 20, {a:5,b:3}), /mutates/);
  assert.throws(() => liftKnownInstruction(source.replace('R[a[pc]]=b[pc]', 'local a=2;R[a[pc]]=b[pc]'), 20, {a:5,b:3}), /shadows/);
  assert.throws(() => liftKnownInstruction(source, 20, {a:1,b:{}}), /unsupported operand/);
  assert.throws(() => liftKnownInstruction(source, 20, {a:-0,b:1}), /unsupported operand/);
  const unicode = source.replace('R[a[pc]]=b[pc]', '-- 😀\n R[a[pc]]=b[pc]');
  assert.match(liftKnownInstruction(unicode, 20, {a:5,b:3}).code, /R\[\(5\)\]=\(3\)/);
});

test('maps sample-local prototype fields to explicitly supplied cells', () => {
  const vm = 'return function(proto) local a,b,code=proto[7],proto[5],proto[10]; return function() repeat local op=code[pc]; if op<128 then R[a[pc]]=b[pc] else R[a[pc]]=true end; pc+=1 until false end end';
  const layout = inferPrototypeLayout(vm);
  assert.equal(layout.opcodeField, 10);
  assert.deepEqual(layout.mappings, [{array:'a',field:7},{array:'b',field:5},{array:'code',field:10}]);
  assert.match(liftKnownInstructionByFields(vm, 20, {7:9,5:3}).code, /R\[\(9\)\]=\(3\)/);
  assert.throws(() => liftKnownInstructionByFields(vm, 20, {10:4}), /prototype field/);
  assert.throws(() => liftKnownInstructionByFields(vm, 20, {99:4}), /unmapped/);
  const shadowed = vm.replace('return function() repeat', 'return function() local a=other; repeat');
  assert.throws(() => liftKnownInstructionByFields(shadowed, 20, {7:9,5:3}), /unmapped/);
  assert.throws(() => inferPrototypeLayout(vm.replace('proto[5]', 'proto[7]')), /duplicate/);
});

const small = process.env.LURAPH_SAMPLE_DIR, large = process.env.LURAPH_REAL_SAMPLE_DIR;
test('lifts a real VM handler with explicitly synthetic operand values', {skip:!small}, () => {
  const root = path.resolve(__dirname, '../..');
  const file = path.join(small, '071ece4a4f154e4a.lua');
  const item = require('../../Luraph/corpus-manifest.json').samples.find(x => x.file === path.basename(file));
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), item.input_sha256);
  const extract = spawnSync('python3', ['-c', 'import sys; from unpack_147 import extract_parts; sys.stdout.buffer.write(extract_parts(open(sys.argv[1],"rb").read())[0])', file],
    {cwd:path.join(root, 'Luraph'), maxBuffer:4*1024*1024, timeout:30000});
  assert.equal(extract.status, 0, String(extract.stderr));
  // The opcode is sample-local. Values below are test inputs, not recovered
  // application instructions; no application prototype has been decoded.
  const vm = extract.stdout.toString('utf8');
  const layout = inferPrototypeLayout(vm);
  assert.equal(layout.opcodeField, 10);
  assert.deepEqual(layout.mappings.filter(x => ['g','d','v'].includes(x.array)), [
    {array:'v',field:8}, {array:'g',field:7}, {array:'d',field:5}
  ]);
  const lifted = liftKnownInstructionByFields(vm, 20, {7:9,5:7,8:3});
  assert.equal(lifted.replacements, 3);
  assert.match(lifted.code, /P\[\(9\)\]=\(P\[\(7\)\]-\(3\)\)/);
});

test('links the real sample first serialized opcode to its VM branch without execution', () => {
  const root = path.resolve(__dirname, '../..');
  const sample = path.join(root, 'Luraph/attachments/protected.lua');
  const script = 'import json,sys; from unpack_147 import extract_parts; from read_071 import decode_program,follow_unconditional_jumps,trace_root_prefix; v,d,_=extract_parts(open(sys.argv[1],"rb").read()); p=decode_program(v,d); x=p.prototypes[0].instructions[0]; y=p.prototypes[0].instructions[8]; path,_=follow_unconditional_jumps(p); root=p.prototypes[p.root_index-1]; z=root.instructions[path[-1]-1]; tr=trace_root_prefix(p); seq=[{"opcode":root.instructions[i-1].opcode,"fields":dict(root.instructions[i-1].candidate_fields)} for i in (217,218,219)]; print(json.dumps({"opcode":x.opcode,"operands":x.encoded_operands,"fields":x.candidate_fields,"pc9":{"opcode":y.opcode,"fields":dict(y.candidate_fields)},"root_path":path,"root_next":{"opcode":z.opcode,"fields":dict(z.candidate_fields)},"trace":[s.pc for s in tr.steps],"seq":seq})); sys.stdout.flush(); sys.stdout.buffer.write(v)';
  const result = spawnSync('python3', ['-c', script, sample],
    {cwd:path.join(root, 'Luraph'), maxBuffer:4*1024*1024, timeout:30000});
  assert.equal(result.status, 0, String(result.stderr));
  const text = result.stdout.toString('utf8'), newline = text.indexOf('\n');
  const decoded = JSON.parse(text.slice(0, newline));
  assert.equal(decoded.opcode, 175);
  assert.deepEqual(decoded.operands, [[0,1],[49,5],[0,1]]);
  assert.deepEqual(decoded.fields, [[4,50],[5,0],[7,0]]);
  const vm = text.slice(newline + 1);
  assert.deepEqual(inferPrototypeLayout(vm).mappings.find(item => item.field === 4), {array:'F',field:4});
  const output = specializeDispatcher(vm).output;
  const start = output.indexOf('elseif W == 175 then');
  const end = output.indexOf('elseif W == 176 then', start);
  assert.ok(start > -1 && end > start);
  assert.match(output.slice(start, end), /o=\(F\[o\]\)/);
  // This uses the real serialized operand cells rather than synthetic values.
  // It is a VM-register fragment, not restored or proven-reachable app code.
  assert.equal(decoded.pc9.opcode, 25);
  const candidate = liftKnownInstructionByFields(vm, decoded.pc9.opcode, decoded.pc9.fields);
  assert.match(candidate.code, /P\[\(15\)\]=P\[\(15\)\]-P\[\(45\)\]/);
  assert.deepEqual(decoded.root_path, [1,474,217]);
  assert.equal(decoded.root_next.opcode, 32);
  const rootCandidate = liftKnownInstructionByFields(vm, decoded.root_next.opcode, decoded.root_next.fields);
  assert.match(rootCandidate.code, /P\[\(23\)\]=F/);
  const batch = liftInstructionBatch(vm, [decoded.root_next, decoded.pc9, null, {opcode:20,fields:{999:1}}]);
  assert.equal(batch[0].code, rootCandidate.code);
  assert.equal(batch[1].code, candidate.code);
  assert.match(batch[2].error, /invalid instruction/);
  assert.match(batch[3].error, /unmapped/);
  assert.throws(() => liftInstructionBatch(vm, Array(50001)), /batch/);
  assert.deepEqual(decoded.trace, [1,474,217,218,219]);
  const fragments = decoded.seq.map(i => liftKnownInstructionByFields(vm, i.opcode, i.fields).code);
  assert.match(fragments[0], /P\[\(23\)\]=F/);
  assert.match(fragments[1], /P\[\(18\)\]=e/);
  assert.match(fragments[2], /P\[\(24\)\]=d/);
});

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
  const expectedFields = {
    '071ece4a4f154e4a.lua':10, '28510f8fae914853.lua':9,
    '59df62dcfd851ab8.lua':5, 'b4c2f23acc55c062.lua':2,
    '033c04faccea08b2.lua':3, '38a8df5e16a097d7.lua':6, '46532a1c22ae1572.lua':8,
    '5f800855954c8458.lua':3, '6c0198df091d53c7.lua':4, '6e5d76f7bb7fd31f.lua':8,
    '6ee6bdb96f23e47b.lua':7, '8c7924e61ccebd80.lua':10, 'a27488578e92a4a0.lua':8,
    'ba557c6bf499444e.lua':9, 'cb3d26a429a7a0ee.lua':4, 'cdbb16ff96992e59.lua':2,
    'cf2a61284ff5c85b.lua':11, 'ea267bb2b7df8bdb.lua':11, 'f5dd8ca120212581.lua':5,
    'fdc0e98d5f7b3121.lua':5
  };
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
    const runner = `const fs=require('fs');const {specializeDispatcher,inferPrototypeLayout}=require(${JSON.stringify(path.join(root,'DiscordBot/src/luraph-dispatch-static.js'))});const s=fs.readFileSync(0,'utf8');const layout=inferPrototypeLayout(s);const a=specializeDispatcher(s);process.stdout.write(JSON.stringify({simplified:a.simplified,bytes:a.output.length,opcodeField:layout.opcodeField}));`;
    const result = spawnSync(process.execPath, ['--max-old-space-size=256', '-e', runner],
      {input:original, maxBuffer:4096, timeout:30000});
    assert.equal(result.status, 0, String(result.stderr));
    const info = JSON.parse(result.stdout);
    assert.equal(info.simplified, 256);
    assert.equal(info.opcodeField, expectedFields[name], name);
    assert.ok(info.bytes > original.length);
  }
});
