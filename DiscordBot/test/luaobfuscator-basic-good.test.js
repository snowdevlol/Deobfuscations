'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const luaparse = require('luaparse');
const {LuaFactory} = require('wasmoon');
const {decodePayload,reconstruct,identify} = require('../../LuaObfuscator-Deobfuscator/basic-good');
const {runTool} = require('../src/tools');

// Tiny trusted bytecode assembler for test programs; never executes user input.
function assemble(root) {
  const chunks=[];
  const u8=n=>chunks.push(Buffer.from([n])), u16=n=>{const b=Buffer.alloc(2);b.writeUInt16LE(n);chunks.push(b);}, u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n>>>0);chunks.push(b);};
  function proto(p) {
    u32(p.constants.length);
    for (const value of p.constants) {
      if (typeof value === 'string' || Buffer.isBuffer(value)) {const b=Buffer.from(value);u8(3);u32(b.length);chunks.push(b);}
      else if (typeof value === 'number') {u8(2);const b=Buffer.alloc(8);b.writeDoubleLE(value);chunks.push(b);}
      else {u8(1);u8(value?1:0);}
    }
    u8(p.params||0);u32(p.code.length);
    for(const [flag,op,a,b,c] of p.code) {u8(flag);u16(op);u16(a);const mode=(flag>>1)&3;
      if(mode===0){u16(b);u16(c);}else {u32(mode>=2?b+65536:b);if(mode===3)u16(c);}}
    u32((p.children||[]).length);for(const child of p.children||[])proto(child);
  }
  proto(root);return Buffer.concat(chunks);
}
const hex = b=>b.toString('hex').toUpperCase();
function small() {return {constants:['emit','first','second'],code:[[18,3,0,1],[18,1,1,2],[0,2,0,0,0],[18,1,1,3],[0,2,0,0,0],[0,0,0,0,0]]};}
async function runSynthetic(source, setup) {
  const engine=await new LuaFactory().createEngine();
  try { return await engine.doString(`${setup}\n(function(...)\n${source}\nend)()\nreturn table.concat(events, ",")`); }
  finally { engine.global.close(); }
}
test('BASIC GOOD handles more than one four-instruction payload, including binary strings',async()=>{
  const data=assemble(small()), out=reconstruct(hex(data)); luaparse.parse(out,{luaVersion:'5.1'});
  assert.equal(await runSynthetic(out, 'events={} function emit(x) events[#events+1]=x end'), 'first,second');
  assert.doesNotMatch(out,/while true|proto_0/);
  // A call may change the global binding: the register still holds the first function.
  const setup='events={} function emit(x) events[#events+1]="old:"..x; emit=function(y) events[#events+1]="new:"..y end end';
  assert.equal(await runSynthetic(out,setup), 'old:first,old:second');
  assert.equal(await runSynthetic(out,setup),await runSynthetic(reconstruct(hex(data),'basic-good',{readable:false}),setup));
  const s=small();s.constants[1]=Buffer.from([0,34,92,255]);
  assert.match(reconstruct(hex(assemble(s))),/\\000\\034\\092\\255/);
  assert.deepEqual(decodePayload('3Q00'),Buffer.alloc(3));
  assert.equal(identify('return "LOL!1234"'),null);
});
test('BASIC GOOD decompiles a whole simple call and does not collapse other programs',async()=>{
  const p={constants:['emit','trusted synthetic'],code:[[18,3,0,1],[18,1,1,2],[0,2,0,0,0],[0,0,0,0,0]]};
  const out=reconstruct(hex(assemble(p)));
  assert.match(out,/^emit\("trusted synthetic"\)$/m);assert.doesNotMatch(out,/while true/);
  assert.equal(await runSynthetic(out,'events={} function emit(x) events[#events+1]=x end'),'trusted synthetic');
  const reserved={...p,constants:['end','trusted synthetic']};
  assert.match(reconstruct(hex(assemble(reserved))),/__lob_env\["end"\]/);
  const other={...p,code:[[18,3,0,1],[18,1,2,2],[0,2,0,0,0],[0,0,0,0,0]]};
  assert.doesNotMatch(reconstruct(hex(assemble(other))),/^emit\("trusted synthetic"\)$/m);
  const bytes={...p,constants:['emit',Buffer.from([0,34,92,255])]};
  assert.match(reconstruct(hex(assemble(bytes))),/emit\("\\000\\034\\092\\255"\)/);
});
test('OBFUSCATE V1 lifts closures and upvalues for a trusted synthetic program',async()=>{
  const child={constants:['emit'],code:[[0,15,0,0,0],[18,19,1,1],[0,22,2,0,0],[0,28,1,0,0],[0,13,0,0,0]]};
  const root={constants:[42,'check'],code:[[18,0,0,1],[6,20,1,0,1],[0,22,0,0,0],[18,19,2,2],[0,22,3,1,0],[0,28,2,0,0],[0,13,0,0,0]],children:[child]};
  const out=reconstruct(hex(assemble(root)),'obfuscate-v1');luaparse.parse(out,{luaVersion:'5.1'});
  assert.equal(await runSynthetic(out, 'events={} function emit(x) events[#events+1]=tostring(x) end function check(f) f() end'), '42');
});
test('OBFUSCATE V1 expands a superinstruction and skips its embedded opcodes',async()=>{
  // Handler 11: create table, read globals and fields, then branch on the last global.
  const root={constants:['holder','x','hit','yes','miss'],code:[
    [0,11,0,0,0],[18,999,1,1],[32,999,1,1,2],[18,999,2,1],[32,999,2,2,2],
    [18,999,3,1],[32,999,3,3,2],[18,999,4,3],[6,999,4,11,1],
    [4,14,0,12],[18,19,4,5],[18,0,5,4],[0,28,4,0,0],[0,13,0,0,0]]};
  const out=reconstruct(hex(assemble(root)),'obfuscate-v1');
  const setup='events={} holder={x=1} function hit(x) events[#events+1]="hit:"..x end function miss(x) events[#events+1]="miss:"..x end';
  assert.equal(await runSynthetic(out,setup),'hit:yes');
  assert.equal(await runSynthetic(out,setup+' hit=nil'),'miss:yes');
});
test('trusted synthetic superinstruction 1 preserves calls and table writes',async()=>{
  const root={constants:['identity','hello',1,'emit'],code:[[0,21,0,0,0],[18,19,8,1],
    [0,1,9,8,0],[18,0,10,2],[18,0,11,3],[0,0,9,11,0],[16,0,0,3,9],
    [18,0,9,4],[32,0,10,0,3],[0,0,9,0,0],[0,0,0,0,0]]};
  const out=reconstruct(hex(assemble(root)),'obfuscate-v1');
  assert.equal(await runSynthetic(out,'events={} function identity(a,b) return a..b end function emit(x) events[#events+1]=x end'),'hello1');
});
test('trusted synthetic loops and multi-return calls preserve execution order and nils',async()=>{
  const loop={constants:[1,3,'emit'],code:[[18,0,0,1],[18,0,1,2],[18,0,2,1],
    [4,6,0,8],[18,19,4,3],[0,22,5,3,0],[0,28,4,0,0],[4,16,0,4],[0,13,0,0,0]]};
  const loopOut=reconstruct(hex(assemble(loop)),'obfuscate-v1');
  assert.equal(await runSynthetic(loopOut,'events={} function emit(x) events[#events+1]=tostring(x) end'),'1,2,3');
  const calls={constants:['produce','record',123],code:[[18,19,0,1],[18,0,1,3],[0,18,0,0,0],
    [18,19,4,2],[0,22,5,0,0],[0,22,6,1,0],[0,22,7,2,0],[0,25,4,7,0],[0,13,0,0,0]]};
  const callOut=reconstruct(hex(assemble(calls)),'obfuscate-v1');
  assert.equal(await runSynthetic(callOut,'events={} function produce(x) return x,nil,7 end function record(a,b,c) events[1]=a..":"..tostring(b)..":"..c end'),'123:nil:7');
});
test('Base64 and hex candidates are bounded, labeled, and never change executable code',()=>{
  const {decodeBase64,decodeHex,candidates}=require('../../LuaObfuscator-Deobfuscator/string-hints');
  const plain=Buffer.from('hello from base64');
  const base=plain.toString('base64'), double=Buffer.from(base).toString('base64');
  const hexText=Buffer.from('hello hex string').toString('hex');
  assert.deepEqual(decodeBase64(Buffer.from(base)),plain);
  const url=Buffer.from('hello 🦄🦄🦄🦄').toString('base64url');
  assert.deepEqual(decodeBase64(Buffer.from(url)),Buffer.from('hello 🦄🦄🦄🦄'));
  assert.equal(decodeBase64(Buffer.from(base+'=')),null);
  assert.equal(decodeBase64(Buffer.from('QUFBQUFBQUFBQU@@')),null);
  assert.equal(decodeBase64(Buffer.alloc(2050,65)),null);
  assert.equal(decodeBase64(Buffer.from(Buffer.alloc(32,255).toString('base64'))),null);
  assert.deepEqual(decodeHex(Buffer.from(hexText)),Buffer.from('hello hex string'));
  assert.equal(decodeHex(Buffer.from('666f6f00deadbeef')),null);
  const root={constants:[base,double,hexText],code:[[0,13,0,0,0]]};
  const out=reconstruct(hex(assemble(root)),'obfuscate-v1');
  assert.match(out,/Heuristic base64 candidate .*hello from base64/);
  assert.match(out,/Heuristic base64 -> base64 candidate .*hello from base64/);
  assert.match(out,/Heuristic hex candidate .*hello hex string/);
  const empty=reconstruct(hex(assemble({...root,constants:[]})),'obfuscate-v1');
  assert.equal(out.split('\n').filter(x=>!x.startsWith('-- Heuristic ')).join('\n'),empty);
  assert.ok(candidates({constants:[Buffer.from(base)],prototypes:[]},Buffer.from(base)).some(x=>x.type==='xor -> base64'));
});
test('bounded parser and lifter reject malformed and unsupported input',()=>{
  const data=assemble(small());
  for(let n=0;n<data.length;n++) assert.throws(()=>reconstruct(hex(data.subarray(0,n))));
  assert.throws(()=>reconstruct(hex(Buffer.concat([data,Buffer.from([0])]))));
  for(const bad of ['3Q','3Q4Q00','0X','F','A'.repeat(524290)]) assert.throws(()=>decodePayload(bad));
  const bad=small();bad.code[0][1]=42;assert.throws(()=>reconstruct(hex(assemble(bad))),/unsupported opcode/);
  const invalidJump={constants:[],code:[[4,14,0,100],[0,13,0,0,0]]};assert.throws(()=>reconstruct(hex(assemble(invalidJump)),'obfuscate-v1'));
  const inside={constants:['x'],code:[[0,11,0,0,0],[18,0,1,1],[32,0,1,1,1],[18,0,2,1],[32,0,2,2,1],[18,0,3,1],[32,0,3,3,1],[18,0,4,1],[6,0,4,1,1],[0,13,0,0,0],[0,13,0,0,0]]};
  assert.throws(()=>reconstruct(hex(assemble(inside)),'obfuscate-v1'),/branch into/);
});
for (const [env,expected,term] of [
  ['LOB_BASIC_GOOD_SAMPLE','916c35ac0ff82ca1867bd9b061b357b0d61d5bf6a24534038952ce74b17bd331',/Arena devs the gods of Deobfuscations/],
  ['LOB_OBFUSCATE_V1_SAMPLE','8e6465c7b62177a92f45740bfd77a401bce8c47a7a8ab94b2263ea12f18f0181',/^print\(" Arena Devs The Gods Of Deobfuscations "\)$/m],
]) test(`${env}: static .lob candidate without executing the sample`,{skip:!process.env[env]},async t=>{
  const input=process.env[env];assert.equal(crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex'),expected);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-vm-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'out.lua'), result=await runTool('luaobfuscator',input,out,{tmpDir:dir,timeoutMs:30000});
  const source=fs.readFileSync(out,'utf8');assert.equal(result.syntax,'lua51');luaparse.parse(source,{luaVersion:'5.1'});
  assert.match(source,/Unverified (?:static|readable) candidate/);assert.match(source,term);
  if (env === 'LOB_BASIC_GOOD_SAMPLE') {
    assert.match(source,/^print\(" Arena devs the gods of Deobfuscations "\)$/m);
    assert.doesNotMatch(source,/while true|proto_0/);
  }
  const original=fs.readFileSync(input,'utf8');
  assert.ok(identify(original)); assert.equal(identify(original+'\n'),null);
  const payload=identify(original).payload, decoded=decodePayload(payload);
  // A recognized wrapper must not bypass unsupported-opcode rejection.
  const unsupported=small(); unsupported.code[0][1]=123;
  const forged=original.replace(/"LOL![0-9A-FQ]+"/, `"LOL!${hex(assemble(unsupported))}"`);
  assert.throws(()=>require('../../LuaObfuscator-Deobfuscator/deobf').deobf(forged));
  assert.ok(decoded.length);
  if (env === 'LOB_OBFUSCATE_V1_SAMPLE') {
    assert.match(source,/Assumes standard string, table and bit libraries/);
    assert.doesNotMatch(source,/proto_1|while true|unpackValues/);
    const rawSource=fs.readFileSync(input,'utf8'), match=identify(rawSource);
    const raw=decodePayload(match.payload), parsed=require('../../LuaObfuscator-Deobfuscator/basic-good').parsePayload(match.payload);
    const cipher=parsed.constants[12], key=parsed.constants[13];
    const expectedHint=Buffer.from([...cipher].map((c,i)=>c^key[(i+1)%key.length]));
    const escaped='"'+[...expectedHint].map(c=>c>=32&&c<=126&&c!==34&&c!==92?String.fromCharCode(c):'\\'+String(c).padStart(3,'0')).join('')+'"';
    assert.ok(reconstruct(match.payload,match.family).includes(`print(${escaped})`));
    assert.ok(reconstruct(match.payload,match.family,{readable:false}).includes(`-- Static XOR-decoded literal (unverified; assumes standard library functions): ${escaped}`));
    // Change only the literal bytes, keeping the matched decoder structure.
    // No attachment or reconstructed attachment is executed.
    const encoded=Buffer.from('t'.repeat(29)).toString('base64').replace(/=+$/,'');
    assert.equal(encoded.length,cipher.length);
    const alternate=Buffer.from(raw), cipherAt=alternate.indexOf(cipher);
    assert.notEqual(cipherAt,-1);
    for(let i=0;i<cipher.length;i++) alternate[cipherAt+i]=encoded.charCodeAt(i)^key[(i+1)%key.length];
    assert.match(reconstruct(hex(alternate),match.family),/Heuristic xor -> base64 candidate .*tttttttttt/);
    // Differential test executes only a synthetic payload with controlled data
    // and mocks; the attached input and its reconstructed output are not run.
    const safeText='synthetic '.repeat(4).slice(0,cipher.length).padEnd(cipher.length,'!');
    const synthetic=Buffer.from(raw);
    for(let i=0;i<cipher.length;i++) synthetic[cipherAt+i]=safeText.charCodeAt(i)^key[(i+1)%key.length];
    const syntheticHex=hex(synthetic), setup='events={} bit32={bxor=function(a,b) return a ~ b end} function print(x) events[#events+1]=x end';
    const clean=reconstruct(syntheticHex,match.family);
    const lifted=reconstruct(syntheticHex,match.family,{readable:false});
    assert.equal(await runSynthetic(clean,setup),safeText);
    assert.equal(await runSynthetic(lifted,setup),safeText);
    const at=raw.indexOf(Buffer.from('print'));
    assert.notEqual(at,-1); raw[at]=0x50;
    const changed=reconstruct(hex(raw),match.family);
    assert.doesNotMatch(changed,/Static XOR-decoded literal/);
  }
});
