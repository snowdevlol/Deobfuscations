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
  assert.deepEqual(decodePayload('3O00','O'),Buffer.alloc(3));
  assert.throws(()=>decodePayload('3O00'));assert.throws(()=>decodePayload('3O00','A'));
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
  const key=Buffer.from([194,13,131,72,39]), plainXor=Buffer.from('synthetic xor value');
  const cipher=Buffer.from(plainXor.map((b,i)=>b^key[(i+1)%key.length]));
  const xorRoot={constants:[undefined,cipher,key],prototypes:[]};
  const xorHints=candidates(xorRoot);
  assert.ok(xorHints.some(x=>x.type==='xor offset 1' && x.value.equals(plainXor)));
  assert.equal(candidates({constants:[undefined,Buffer.alloc(513,1),key],prototypes:[]}).length,0);
  const xorOut=reconstruct(hex(assemble({constants:[cipher,key],code:[[0,13,0,0,0]]})),'obfuscate-v1');
  assert.match(xorOut,/Heuristic xor offset 1 candidate .*synthetic xor value/);
  assert.equal(xorOut.split('\n').filter(x=>!x.startsWith('-- Heuristic ')).join('\n'),empty);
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

test('structural VM handlers are matched by syntax, not opcode numbers or local names', async()=>{
  const {classify,classifyHandler,leaf} = require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const roles={inst:'$I',stack:'$R',globals:'$E',unpackit:'$U',packit:'$P',top:'$T',pc:'$PC',program:'$CODE'};
  const handler = code => luaparse.parse(code,{luaVersion:'5.2'}).body;
  assert.equal(classify(handler('local a=inst[2]; local value=stack[inst[3]]; stack[a+1]=value; stack[a]=value[inst[4]]'),roles),'self');
  assert.equal(classify(handler('local a=inst[2]; local value=stack[inst[3]]; stack[a]=value[inst[4]]; stack[a+1]=value'),roles),null);
  assert.equal(classify(handler('stack[inst[2]]=globals[inst[3]]'),roles),'global');
  assert.throws(()=>classify(handler('local stack=inst[2]; stack=1'),roles),/shadowed/);
  const tree=handler('if op < 4 then stack[inst[2]]=inst[3] elseif op == 9 then globals[inst[3]]=stack[inst[2]] else do return end end')[0];
  assert.equal(classify(leaf(tree,2,'op'),roles),'load');
  assert.equal(classify(leaf(tree,9,'op'),roles),'setglobal');
  assert.equal(classify(leaf(tree,50,'op'),roles),'returnNone');
  assert.throws(()=>leaf(handler('if dangerous() then do return end end')[0],2,'op'),/condition/);
  const arithmetic=handler('if (8-2)<op then do return end elseif (2<3 and op<=4+1) then stack[inst[2]]=inst[3] elseif stack[inst[2]] then pc=inst[3] else pc=pc+1 end')[0];
  assert.equal(classify(leaf(arithmetic,5,'op'),roles),'load');
  const residual=leaf(arithmetic,6,'op');
  assert.equal(residual[0].type,'IfStatement');assert.equal(residual[0].clauses[0].condition.type,'IndexExpression');
  assert.throws(()=>leaf(handler('if op/(1+0)>2 then do return end end')[0],3,'op'),/condition/);
  const superBody=handler('stack[inst[2]]=globals[inst[3]];pc=pc+1;inst=program[pc];stack[inst[2]]=inst[3]');
  assert.deepEqual(classifyHandler(superBody,roles),['global','load']);
  assert.deepEqual(classifyHandler(handler('stack[inst[2]]=globals[inst[3]];pc=pc+2;inst=program[pc];stack[inst[2]]=inst[3]'),roles),[null]);
  const p={constants:['object','method','key','one','sink'],code:[
    [18,33,0,1],[32,34,1,0,2],[18,35,3,3], [0,36,1,3,0],
    [18,33,0,5],[0,37,0,0,0],[18,35,1,4],
    [0,38,0,1,0],[18,39,0,3],[0,40,0,0,0]]};
  const map={33:['global'],34:['self'],35:['load'],36:['callFixedAll'],37:['callTopOne'],38:['setlist'],39:['setglobal'],40:['returnNone']};
  const out=reconstruct(hex(assemble(p)),'structural-plain-vm',{opcodeMap:map});
  luaparse.parse(out,{luaVersion:'5.1'});assert.doesNotMatch(out,/while true/);
  const setup='events={} object={method=function(self,k) events[#events+1]=k; return "one",nil,3 end} sink=function(...) events[#events+1]=select("#",...)..":"..tostring(select(2,...)); return setmetatable({},{__newindex=function(_,k,v) events[#events+1]=k.."="..v end}) end';
  assert.equal(await runSynthetic(out,setup),'key,3:nil,1=one');
  assert.equal(await runSynthetic(out,setup),await runSynthetic(reconstruct(hex(assemble(p)),'structural-plain-vm',{opcodeMap:map,readable:false}),setup));
});

for (const env of ['LOB_PUBLIC_VM_SAMPLE_1','LOB_PUBLIC_VM_SAMPLE_2']) test(`${env}: independent VM sample is only inspected statically`, {skip:!process.env[env]}, async t=>{
  const {analyze,findLoops}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const source=fs.readFileSync(process.env[env],'utf8'), result=analyze(source);
  assert.ok(result);assert.equal(result.kind,'structural-plain-vm');
  const candidate=deobf(source).reconstructed;luaparse.parse(candidate,{luaVersion:'5.1'});
  assert.match(candidate,/Unverified static candidate/);assert.doesNotMatch(candidate,/while true/);
  // Only a candidate generated from benign synthetic bytecode is executed.
  const payload=hex(assemble({constants:['emit','synthetic'],code:[[18,71,0,1],[18,4,1,2],[0,22,0,0,0],[0,90,0,0,0]]}));
  const ast=luaparse.parse(source,{ranges:true,luaVersion:'5.2',encodingMode:'x-user-defined'}), found=findLoops(ast)[0], loop=found.loop;
  const ins=loop.body[0].variables[0].name, op=loop.body[1].variables[0].name;
  const funcs=found.ancestors.filter(a=>a.type==='FunctionDeclaration');
  const envName=funcs.at(-2).parameters[2].name, stack=funcs.at(-1).body[10].variables[0].name;
  const dispatch=`if ${op}==71 then ${stack}[${ins}[2]]=${envName}[${ins}[3]] elseif ${op}==4 then ${stack}[${ins}[2]]=${ins}[3] elseif ${op}==22 then local a=${ins}[2]; ${stack}[a](${stack}[a+1]) elseif ${op}==90 then do return end else error("unknown") end`;
  const [start,end]=loop.body[2].range;
  const synthetic=(source.slice(0,start)+dispatch+source.slice(end)).replace(/"LOL![0-9A-FQ]+"/,`"LOL!${payload}"`);
  const alt=synthetic.replace(/\bv(\d+)\b/g,(_,n)=>`renamed_${n}`);
  for(const input of [synthetic,alt]) {
    const output=deobf(input).reconstructed;
    assert.equal(await runSynthetic(output,'events={} function emit(x) events[#events+1]=x end'),'synthetic');
    assert.match(output,/Unverified static candidate/);
  }
  const pc=funcs.at(-1).body[4].variables[0].name, program=loop.body[0].init[0].base.name;
  const fetch=`${pc}=${pc}+1;${ins}=${program}[${pc}];`;
  const combo=synthetic.replace(`${stack}[${ins}[2]]=${envName}[${ins}[3]]`,
    `${stack}[${ins}[2]]=${envName}[${ins}[3]];${fetch}${stack}[${ins}[2]]=${ins}[3]`);
  // Opcode 4 is data consumed by handler 71, not an independently dispatched instruction.
  assert.deepEqual(analyze(combo).opcodeMap[71],['global','load']);
  assert.equal(await runSynthetic(deobf(combo).reconstructed,'events={} function emit(x) events[#events+1]=x end'),'synthetic');
  assert.throws(()=>deobf(combo.replace(`${pc}=${pc}+1`,`${pc}=${pc}+2`)),/unsupported VM handler/);
  assert.throws(()=>deobf(synthetic.replace(`${stack}[a](${stack}[a+1])`,`${stack}[a](${stack}[a+2])`)),/unsupported VM handler/);
  assert.throws(()=>deobf(synthetic.replace('==22','==23')),/unsupported VM handler/);
  assert.equal(analyze(synthetic.replace(/\btonumber\b/,'tostring')),null);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-public-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'output.lua');fs.writeFileSync(input,source);
  await runTool('luaobfuscator',input,output,{tmpDir:dir,timeoutMs:30000});
  assert.match(fs.readFileSync(output,'utf8'),/Unverified static candidate/);
});

test('attached multi-prototype VM: inspect payload and candidates without executing input', {skip:!process.env.LOB_COMPLEX_VM_SAMPLE}, async t=>{
  const {parsePayload}=require('../../LuaObfuscator-Deobfuscator/basic-good');
  const {candidates}=require('../../LuaObfuscator-Deobfuscator/string-hints');
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const source=fs.readFileSync(process.env.LOB_COMPLEX_VM_SAMPLE,'utf8');
  const match=source.match(/"LOL!([0-9A-FQ]+)"/);assert.ok(match);
  const root=parsePayload(match[1]);assert.ok(root.prototypes.length);
  const hints=candidates(root);
  assert.ok(hints.some(c=>c.type==='xor offset 1'));
  const result=deobf(source);
  assert.equal(result.detection.family,'luaobfuscator-structural-assumed-vm');
  assert.equal(result.detection.valid,false);
  assert.match(result.reconstructed,/Bytecode serialization and bootstrap are assumed/);
  luaparse.parse(result.reconstructed,{luaVersion:'5.1'});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-attached-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const output=path.join(dir,'candidate.lua');
  const bot=await runTool('luaobfuscator',process.env.LOB_COMPLEX_VM_SAMPLE,output,{tmpDir:dir,timeoutMs:30000});
  assert.equal(bot.assumedSerializer,true);assert.equal(bot.syntax,'lua51');
  assert.match(fs.readFileSync(output,'utf8'),/Bytecode serialization and bootstrap are assumed/);
  // The attached source and its reconstructed output are never executed.
});

test('diagnostic inspection is explicit, bounded, and reports raw bytecode only', t=>{
  const {inspect}=require('../../LuaObfuscator-Deobfuscator/inspect');
  const {spawnSync}=require('node:child_process');
  const key=Buffer.from([194,13,131,72,39]), text=Buffer.from('diagnostic text');
  const cipher=Buffer.from(text.map((b,i)=>b^key[(i+1)%key.length]));
  const data=hex(assemble({constants:[cipher,key],code:[[0,2,0,0,0],[0,0,0,0,0]]}));
  const source=`-- not evidence of a VM\nreturn "LOL!${data}"`;
  const report=inspect(source);
  assert.match(report.warning,/not decompiled source/i);
  assert.equal(report.prototypes[0].instructions,2);
  assert.equal(report.prototypes[0].opcodes['2'],1);
  assert.ok(report.candidates.some(x=>x.type==='xor offset 1' && x.value==='diagnostic text'));
  assert.throws(()=>inspect(source+'\n'+source),/one bytecode/);
  assert.throws(()=>inspect('return "LOL!3O003Q00"'),/ambiguous run marker/);
  assert.throws(()=>inspect('x'.repeat(1024*1024+1)),/source limit/);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-inspect-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua');fs.writeFileSync(input,source);
  const cli=spawnSync(process.execPath,[path.resolve(__dirname,'../../LuaObfuscator-Deobfuscator/index.js'),input,'--inspect'],{encoding:'utf8',timeout:10000});
  assert.equal(cli.status,0,cli.stderr);assert.deepEqual(JSON.parse(cli.stdout),report);
});

test('structural primitives preserve trusted branches, concatenation and nested captures',async()=>{
  const map={1:['load'],2:['global'],3:['up'],4:['closure'],5:['move'],6:['callOneNone'],7:['returnNone'],8:['eq'],9:['jump'],10:['concat'],11:['addRR'],12:['clear']};
  const grand={constants:['emit'],code:[[18,2,1,1],[0,3,2,0,0],[0,6,1,0,0],[0,7,0,0,0]]};
  const child={constants:['checkDeep'],code:[[6,4,0,0,1],[0,99,0,0,0],[18,2,1,1],[0,5,2,0,0],[0,6,1,0,0],[0,7,0,0,0]],children:[grand]};
  const root={constants:[42,'check'],code:[[18,1,0,1],[6,4,1,0,1],[0,77,0,0,0],[18,2,2,2],[0,5,3,1,0],[0,6,2,0,0],[0,7,0,0,0]],children:[child]};
  const out=reconstruct(hex(assemble(root)),'structural-assumed-vm',{opcodeMap:map,captureLocalOp:77});
  const closureSetup='events={} function emit(v) events[#events+1]=tostring(v) end function check(f) f() end function checkDeep(f) f() end';
  assert.equal(await runSynthetic(out,closureSetup),'42');
  assert.equal(await runSynthetic(out,closureSetup),await runSynthetic(reconstruct(hex(assemble(root)),'structural-assumed-vm',{opcodeMap:map,captureLocalOp:77,readable:false}),closureSetup));
  const flow={constants:[1,2,'yes','no','emit'],code:[
    [18,1,0,1],[32,8,0,5,2],[4,9,0,5],[18,1,1,3],[4,9,0,6],
    [18,1,1,4],[18,2,2,5],[0,5,3,1,0],[0,6,2,0,0],
    [0,12,0,3,0],[0,7,0,0,0]]};
  const flowSetup='events={} function emit(v) events[#events+1]=v end';
  for(const constant of [1,2]) {
    const bytes=hex(assemble({...flow,constants:[constant,2,'yes','no','emit']}));
    const linear=reconstruct(bytes,'structural-assumed-vm',{opcodeMap:map});
    const loop=reconstruct(bytes,'structural-assumed-vm',{opcodeMap:map,readable:false});
    assert.equal(await runSynthetic(linear,flowSetup),constant===2?'yes':'no');
    assert.equal(await runSynthetic(linear,flowSetup),await runSynthetic(loop,flowSetup));
  }
  // The left-to-right concat must trigger __concat before the call.
  const cat={constants:['left','right','emit'],code:[[18,2,0,1],[18,2,1,2],[0,10,2,0,1],[18,2,3,3],[0,5,4,2,0],[0,6,3,0,0],[0,7,0,0,0]]};
  const setup='events={} left=setmetatable({},{__concat=function(a,b) events[#events+1]="concat";return "value" end}) right={} function emit(v) events[#events+1]=v end';
  const catData=hex(assemble(cat)),catOut=reconstruct(catData,'structural-assumed-vm',{opcodeMap:map});
  assert.equal(await runSynthetic(catOut,setup),'concat,value');
  assert.equal(await runSynthetic(catOut,setup),await runSynthetic(reconstruct(catData,'structural-assumed-vm',{opcodeMap:map,readable:false}),setup));
  const diamond={constants:['flag','fallback','emit'],code:[[18,2,0,1],[4,13,0,4],[4,9,0,4],[18,1,1,2],[18,2,2,3],[0,5,3,1,0],[0,6,2,0,0],[0,7,0,0,0]]};
  const branchMap={...map,13:['test']}, diamondData=hex(assemble(diamond));
  const linear=reconstruct(diamondData,'structural-assumed-vm',{opcodeMap:branchMap});
  assert.match(linear,/if not r\[0\] then/);
  for(const flag of ['true','false']) {
    const init=`events={} flag=${flag} function emit(v) events[#events+1]=tostring(v) end`;
    assert.equal(await runSynthetic(linear,init),await runSynthetic(reconstruct(diamondData,'structural-assumed-vm',{opcodeMap:branchMap,readable:false}),init));
  }
});

test('flattened handler normalization rejects ambiguous state and matches bounded superinstructions',()=>{
  const {classifyHandler,evalCondition}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const {fold,unflatten}=require('../../LuaObfuscator-Deobfuscator/handler-normalize');
  const roles={inst:'$I',stack:'$R',globals:'$E',pc:'$PC',code:'$CODE',unpackit:'$U'};
  const parse=s=>luaparse.parse(s,{luaVersion:'5.2'}).body;
  const flat='local state=0;local a;while true do if state==1 then a=inst[2];stack[a]=stack[a](unpackit(stack,a+1+0,inst[3]));break end if state==0 then stack[inst[2+0]]=globals[inst[3]];pc=pc+1+0;inst=code[pc];state=1 end end';
  assert.deepEqual(classifyHandler(parse(flat),roles),['global','callFixedOne']);
  const unsafe=flat.replace('state=1 end end','unknown(state);state=1 end end');
  assert.notDeepEqual(classifyHandler(parse(unsafe),roles),['global','callFixedOne']);
  const endless='local state=0;while true do if state==0 then stack[0]=1 end end';
  assert.equal(unflatten(fold(parse(endless)),evalCondition).some(x=>x.type==='WhileStatement'),true);
  assert.throws(()=>classifyHandler(parse('local stack;stack=inst[2]'),roles),/shadowed/);
});

test('complex VM profile handles benign independent bytecode and renamed wrapper', async t=>{
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  // A sanitized wrapper contains only a synthetic empty-return payload. Neither
  // the wrapper itself nor any attached sample is ever executed.
  const source=fs.readFileSync(path.join(__dirname,'fixtures/lob-synthetic-wrapper.lua.txt'),'utf8');
  const p={constants:['join','holder','foo','bar',1,'x','y',2],code:[
    [18,37,8,1],[18,37,3,2],
    [0,11,0,8,0],[18,999,1,3],[18,999,2,4],[0,999,0,2,0],[16,999,3,5,0],
    [0,999,0,8,0],[18,999,1,6],[18,999,2,7],[0,999,0,2,0],[16,999,3,8,0],
    [0,14,0,0,0]]};
  const payload=hex(assemble(p));
  const synthetic=source.replace(/"LOL![0-9A-FQ]+"/,`"LOL!${payload}"`);
  const renamed=synthetic.replace(/\bv(\d+)\b/g,(_,n)=>`renamed_${n}`);
  const setup='events={} holder=setmetatable({},{__newindex=function(_,k,v) events[#events+1]=k..":"..v end}) function join(a,b) return a.."-"..b end';
  for(const input of [synthetic,renamed]) {
    const result=deobf(input);assert.equal(result.detection.family,'luaobfuscator-structural-assumed-vm');
    assert.equal(result.detection.valid,false);
    // Only the candidate from hand-assembled trusted bytecode is executed.
    assert.equal(await runSynthetic(result.reconstructed,setup),'1:foo-bar,2:x-y');
  }
  const {findLoops,leaf}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const ast=luaparse.parse(synthetic,{ranges:true,luaVersion:'5.2'}), loop=findLoops(ast)[0].loop;
  const first=leaf(loop.body[2],11,loop.body[1].variables[0].name)[0].range[0];
  const modified=synthetic.slice(0,first)+'side_effect();'+synthetic.slice(first);
  assert.throws(()=>deobf(modified),/unsupported VM handler/);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-complex-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'output.lua');fs.writeFileSync(input,source);
  const bot=await runTool('luaobfuscator',input,output,{tmpDir:dir,timeoutMs:30000});
  assert.equal(bot.assumedSerializer,true);assert.match(fs.readFileSync(output,'utf8'),/Bytecode serialization and bootstrap are assumed/);
  fs.writeFileSync(input,modified);
  const partial=await runTool('luaobfuscator',input,output,{tmpDir:dir,timeoutMs:30000});
  assert.equal(partial.partialAnalysis,true);assert.equal(partial.partialKind,'luaobfuscator-analysis');
  const report=fs.readFileSync(partial.outputPath,'utf8');
  assert.match(report,/^LUAOBF STATIC ANALYSIS ONLY — NOT DECOMPILED SOURCE/);
  assert.match(report,/Unverified AST matches/);
});

test('unsupported bytecode-like data yields an explicitly partial bot report, not source',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-partial-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'out.lua');
  fs.writeFileSync(input,`return "LOL!${hex(assemble(small()))}"`);
  fs.writeFileSync(output,'stale source');fs.writeFileSync(output+'.partial.txt','stale report');
  const result=await runTool('luaobfuscator',input,output,{tmpDir:dir,timeoutMs:30000});
  assert.equal(result.partialAnalysis,true);assert.equal(result.partialKind,'luaobfuscator-analysis');
  assert.equal(fs.existsSync(output),false);
  assert.match(fs.readFileSync(result.outputPath,'utf8'),/^LUAOBF STATIC ANALYSIS ONLY — NOT DECOMPILED SOURCE\n/);
});

test('independent randomized run marker VM is inspected without execution', {skip:!process.env.LOB_PUBLIC_VM_SAMPLE_3}, async t=>{
  const {inspect}=require('../../LuaObfuscator-Deobfuscator/inspect');
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const source=fs.readFileSync(process.env.LOB_PUBLIC_VM_SAMPLE_3,'utf8'), report=inspect(source);
  assert.equal(report.inferredRunMarker,'O');
  const output=deobf(source);assert.equal(output.detection.family,'luaobfuscator-structural-assumed-vm');
  assert.equal(output.detection.valid,false);luaparse.parse(output.reconstructed,{luaVersion:'5.1'});
  assert.match(output.reconstructed,/Bytecode serialization and bootstrap are assumed/);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-alt-marker-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),out=path.join(dir,'out.lua');fs.writeFileSync(input,source);
  const result=await runTool('luaobfuscator',input,out,{tmpDir:dir,timeoutMs:30000});assert.equal(result.assumedSerializer,true);
});

test('closure handler classification extracts randomized capture selector and rejects changed behavior',()=>{
  const {classifyClosure}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const roles={I:'$I',R:'$R',UP:'$UP',E:'$E',PC:'$PC',CODE:'$CODE',CHILD:'$CHILD',OPEN:'$OPEN',META:'$META',VM:'$VM'};
  const src=`local child=CHILD[I[3]];local proxy;local refs={};
    proxy=META({},{__index=function(t,k) local ref;ref=refs[k];return ref[1][ref[2]] end,
      __newindex=function(t2,k2,value) local ref2;ref2=refs[k2];ref2[1][ref2[2]]=value end});
    for j=1,I[4] do PC=PC+1;local capt=CODE[PC];
      if capt[1]==203 then refs[j-1]={R,capt[3]} else refs[j-1]={UP,capt[3]} end;
      OPEN[#OPEN+1]=refs end;R[I[2]]=VM(child,proxy,E)`;
  const parse=s=>luaparse.parse(s,{luaVersion:'5.2'}).body;
  assert.equal(classifyClosure(parse(src),roles),203);
  assert.equal(classifyClosure(parse(src.replace('refs[j-1]={UP,capt[3]}','refs[j-1]={UP,capt[4]}')),roles),null);
});

test('bounded constant control-flow simplification agrees with VM lift on trusted varied data',async()=>{
  const map={1:['load'],2:['global'],5:['move'],6:['callOneNone'],7:['returnNone'],8:['eq'],9:['jump']};
  const setup='events={} function emit(v) events[#events+1]=v end';
  for(let n=0;n<20;n++) {
    const a=(n*17)%5,b=(n*7)%5;
    const p={constants:[a,b,'equal','different','emit'],code:[
      [18,1,0,1],[32,8,0,5,2],[4,9,0,5],[18,1,1,3],[4,9,0,6],
      [18,1,1,4],[18,2,2,5],[0,5,3,1,0],[0,6,2,0,0],[0,7,0,0,0]]};
    const input=hex(assemble(p)), fast=reconstruct(input,'structural-assumed-vm',{opcodeMap:map});
    const reference=reconstruct(input,'structural-assumed-vm',{opcodeMap:map,readable:false});
    assert.equal(await runSynthetic(fast,setup),a===b?'equal':'different');
    assert.equal(await runSynthetic(fast,setup),await runSynthetic(reference,setup));
  }
});

test('six independent public VM wrappers are analyzed statically through the bot adapter', {skip:!process.env.LOB_PUBLIC_VM_CORPUS_DIR}, async t=>{
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const corpus=process.env.LOB_PUBLIC_VM_CORPUS_DIR, files=['0010fc903b2aa00c','0031538cd999d2ff','01bcecc6180cfa2b','037da8258242b4ed','04107f1ba136086b','04a34e408bfb42e9'];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-corpus-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const name of files) {
    const input=path.join(corpus,name+'.lua'), source=fs.readFileSync(input,'utf8');
    const result=deobf(source);assert.match(result.detection.family,/^luaobfuscator-structural-/);
    assert.match(result.reconstructed,/Unverified static candidate/);luaparse.parse(result.reconstructed,{luaVersion:'5.1'});
    const output=path.join(dir,name+'.lua');const bot=await runTool('luaobfuscator',input,output,{tmpDir:dir,timeoutMs:30000});
    assert.notEqual(bot.partialAnalysis,true);assert.equal(bot.syntax,'lua51');
    // No corpus input or reconstructed corpus output is executed.
  }
});

test('structural handlers classify generalized table, call and comparison forms without opcode fingerprints',()=>{
  const {classifyHandler,classifyClosure}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const roles={I:'$I',R:'$R',PC:'$PC',E:'$E',UP:'$UP',CODE:'$CODE',CHILD:'$CHILD',OPEN:'$OPEN',META:'$META',VM:'$VM'};
  const parse=s=>luaparse.parse(s,{luaVersion:'5.2'}).body;
  const forms={
    settableKK:'R[I[2]][I[3]]=I[4]',settableRR:'R[I[2]][R[I[3]]]=R[I[4]]',
    settableRK:'R[I[2]][R[I[3]]]=I[4]',callOneOne:'local a=I[2];R[a]=R[a](R[a+1])',
    callZeroOne:'local a=I[2];R[a]=R[a]()',
    eqKR:'if I[2]==R[I[4]] then PC=PC+1 else PC=I[3] end',
    testTrue:'if R[I[2]] then PC=PC+1 else PC=I[3] end',
    testSet:'local v=R[I[4]];if not v then PC=PC+1 else R[I[2]]=v;PC=I[3] end',
    loadBool:'R[I[2]]=I[3]~=0',
  };
  for(const [kind,source] of Object.entries(forms)) assert.deepEqual(classifyHandler(parse(source),roles),[kind]);
  assert.notDeepEqual(classifyHandler(parse('R[I[2]][R[I[4]]]=R[I[3]]'),roles),['settableRR']);
  assert.notDeepEqual(classifyHandler(parse('local a=I[2];R[a]=R[a](R[a+2])'),roles),['callOneOne']);
  const closure=`local child=CHILD[I[3]];local proxy;local refs={};
    proxy=META({},{__index=function(t,k) local ref=refs[k];return ref[1][ref[2]] end,
    __newindex=function(t2,k2,v) local ref2=refs[k2];ref2[1][ref2[2]]=v end});
    for j=1,I[4] do PC=PC+1;local cap=CODE[PC];if cap[1]==88 then refs[j-1]={R,cap[3]} else refs[j-1]={UP,cap[3]} end;
    OPEN[#OPEN+1+0]=refs end;R[I[2]]=VM(child,proxy,E)`;
  assert.equal(classifyClosure(parse(closure),roles),88);
  assert.equal(classifyClosure(parse(closure.replace('ref2[1][ref2[2]]=v','ref2[1][ref2[2]]=nil')),roles),null);
  const seq='local a,b; a,b=nil; R[I[2]][I[3]]=I[4]; PC=PC+1;I=CODE[PC]; local z=I[2];R[z]=R[z]()';
  assert.deepEqual(classifyHandler(parse(seq),roles),['settableKK','callZeroOne']);
});

test('new generic VM operations preserve metamethod effects and call results on synthetic bytecode',async()=>{
  const map={1:['global'],2:['load'],3:['settableKK'],4:['settableRR'],5:['settableRK'],
    6:['gettable'],7:['callOneNone'],8:['callZeroOne'],9:['callOneOne'],10:['move'],11:['returnNone']};
  const program={constants:['subject','key','value','produce','modify','emit'],code:[
    [18,1,0,1],[48,3,0,2,3],[18,2,1,2],[18,2,2,3],
    [0,4,0,1,2],[32,5,0,1,3],[18,1,3,6],[32,6,4,0,2],[0,7,3,0,0],
    [18,1,5,4],[0,8,5,0,0],[18,1,6,5],[0,10,7,5,0],[0,9,6,0,0],
    [18,1,8,6],[0,10,9,6,0],[0,7,8,0,0],[0,11,0,0,0]]};
  const candidate=reconstruct(hex(assemble(program)),'structural-assumed-vm',{opcodeMap:map});
  const setup=`events={} local data={} subject=setmetatable({}, {__newindex=function(_,k,v) events[#events+1]='set:'..k..':'..v;data[k]=v end,__index=function(_,k) events[#events+1]='get:'..k;return data[k] end})
    function emit(x) events[#events+1]='emit:'..x end function produce() events[#events+1]='produce';return 'x' end function modify(x) events[#events+1]='modify:'..x;return x..'!' end`;
  const expected='set:key:value,set:key:value,set:key:value,get:key,emit:value,produce,modify:x,emit:x!';
  assert.equal(await runSynthetic(candidate,setup),expected);
  assert.equal(await runSynthetic(reconstruct(hex(assemble(program)),'structural-assumed-vm',{opcodeMap:map,readable:false}),setup),expected);
});

test('constant-left equality and truth branches preserve Lua values on synthetic bytecode',async()=>{
  const map={1:['load'],2:['eqKR'],3:['jump'],4:['global'],5:['move'],6:['callOneNone'],7:['returnNone'],8:['testTrue']};
  for (const [value,equal] of [['same',true],['different',false]]) {
    const p={constants:['same',value,'yes','no','emit'],code:[
      [18,1,0,2],[8,2,1,2,0],[4,3,0,5],[18,1,1,3],[4,3,0,6],
      [18,1,1,4],[18,4,2,5],[0,5,3,1,0],[0,6,2,0,0],[0,7,0,0,0]]};
    const out=reconstruct(hex(assemble(p)),'structural-assumed-vm',{opcodeMap:map});
    assert.equal(await runSynthetic(out,'events={} function emit(x) events[#events+1]=x end'),equal?'yes':'no');
  }
  for (const [value,truth] of [[false,false],[true,true],[0,true],['',true]]) {
    const p={constants:[value,'yes','no','emit'],code:[
      [18,1,0,1],[4,8,0,2],[4,3,0,5],[18,1,1,2],[4,3,0,6],
      [18,1,1,3],[18,4,2,4],[0,5,3,1,0],[0,6,2,0,0],[0,7,0,0,0]]};
    const out=reconstruct(hex(assemble(p)),'structural-assumed-vm',{opcodeMap:map});
    assert.equal(await runSynthetic(out,'events={} function emit(x) events[#events+1]=x end'),truth?'yes':'no');
  }
});

test('strict-profile limitations fall back to an explicitly experimental structural VM lift', {skip:!process.env.LOB_EXTENDED_VM_SAMPLE}, async t=>{
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const {analyze}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const source=fs.readFileSync(process.env.LOB_EXTENDED_VM_SAMPLE,'utf8');
  assert.throws(()=>analyze(source),/unsupported VM prototype/);
  const result=deobf(source);
  assert.equal(result.detection.family,'luaobfuscator-structural-assumed-vm');
  assert.equal(result.detection.valid,false);assert.match(result.reconstructed,/serialization and bootstrap are assumed/);
  luaparse.parse(result.reconstructed,{luaVersion:'5.1'});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-extended-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const bot=await runTool('luaobfuscator',process.env.LOB_EXTENDED_VM_SAMPLE,path.join(dir,'output.lua'),{tmpDir:dir,timeoutMs:30000});
  assert.equal(bot.assumedSerializer,true);assert.equal(bot.partialAnalysis,undefined);
  // Independent corpus input and its candidate are parsed only, never executed.
});

test('generic boolean conversion and conditional register assignment preserve Lua truthiness',async()=>{
  const map={1:['load'],2:['testSet'],3:['jump'],4:['global'],5:['move'],6:['callOneNone'],7:['returnNone'],8:['loadBool']};
  for (const [value,truth] of [[false,false],[true,true],[0,true],['',true]]) {
    const p={constants:[value,'false-path','emit'],code:[
      [18,1,0,1],[0,2,1,5,0],[4,3,0,6],[18,1,1,2],[4,3,0,6],
      [0,5,1,1,0],[18,4,2,3],[0,5,3,1,0],[0,6,2,0,0],[0,7,0,0,0]]};
    const out=reconstruct(hex(assemble(p)),'structural-assumed-vm',{opcodeMap:map});
    assert.equal(await runSynthetic(out,'events={} function emit(x) events[#events+1]=tostring(x) end'),truth?String(value):'false-path');
  }
  for (const [value,result] of [[0,'false'],[1,'true'],[false,'true'],['0','true']]) {
    const p={constants:[value,'emit'],code:[[18,8,1,1],[18,4,0,2],[0,6,0,0,0],[0,7,0,0,0]]};
    const out=reconstruct(hex(assemble(p)),'structural-assumed-vm',{opcodeMap:map});
    assert.equal(await runSynthetic(out,'events={} function emit(x) events[#events+1]=tostring(x) end'),result);
  }
});

test('generalized structural operations handle two additional independent VM inputs statically', {skip:!process.env.LOB_EXTENDED_CORPUS_DIR}, ()=>{
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  for (const filename of ['022e36c542f2a89e.lua','02a4adc977bb9126.lua']) {
    const source=fs.readFileSync(path.join(process.env.LOB_EXTENDED_CORPUS_DIR,filename),'utf8');
    const result=deobf(source);
    assert.equal(result.detection.family,'luaobfuscator-structural-assumed-vm');
    assert.equal(result.detection.valid,false);luaparse.parse(result.reconstructed,{luaVersion:'5.1'});
    assert.match(result.reconstructed,/Bytecode serialization and bootstrap are assumed/);
  }
  // Only trusted synthetic test programs are executed; corpus inputs are not.
});

test('concat handler accepts repeated numeric zero noise only in proven register-index expressions',()=>{
  const {classifyHandler}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const roles={I:'$I',R:'$R'};
  for (let n=0;n<12;n++) {
    const noisy='(base + 1'+ ' + 0'.repeat(n)+')';
    const source=`local base=I[3];local value=R[base];for j=${noisy},I[4] do value=value..R[j] end;R[I[2]]=value`;
    assert.deepEqual(classifyHandler(luaparse.parse(source,{luaVersion:'5.2'}).body,roles),['concat']);
  }
  const changed='local base=I[3];local value=R[base];base="not a number";for j=base+1+0,I[4] do value=value..R[j] end;R[I[2]]=value';
  assert.deepEqual(classifyHandler(luaparse.parse(changed,{luaVersion:'5.2'}).body,roles),[null]);
  const swapped='local base=I[3];local value=R[base];for j=base+1+0,I[4] do value=R[j]..value end;R[I[2]]=value';
  assert.deepEqual(classifyHandler(luaparse.parse(swapped,{luaVersion:'5.2'}).body,roles),[null]);
  const invalid={constants:['not a register'],code:[[18,4,0,1],[0,5,0,0,0]]};
  assert.throws(()=>reconstruct(hex(assemble(invalid)),'structural-assumed-vm',{opcodeMap:{4:['concat'],5:['returnNone']}}),/register expected/);
});

test('readable register lift preserves literal bytes, global snapshots and concat effects',async()=>{
  const map={1:['global'],2:['load'],3:['move'],4:['concat'],5:['callOneNone'],6:['returnNone'],7:['clear']};
  const root={constants:['emit','literal r[9] " ','subject'],code:[[0,7,0,7,0],[18,1,0,1],
    [18,2,1,2],[18,1,2,3],[0,4,1,1,2],[0,5,0,0,0],[0,6,0,0,0]]};
  const bytes=hex(assemble(root)), readable=reconstruct(bytes,'structural-assumed-vm',{opcodeMap:map}),
    reference=reconstruct(bytes,'structural-assumed-vm',{opcodeMap:map,readable:false});
  assert.doesNotMatch(readable,/while true|proto_0/);assert.match(readable,/literal r\[9\]/);
  luaparse.parse(readable,{luaVersion:'5.1'});
  const setup=`events={} function emit(x) events[#events+1]='old:'..x end
    subject=setmetatable({}, {__concat=function(a,b) events[#events+1]='concat'; emit=function(x) events[#events+1]='new:'..x end; return a..'value' end});`;
  assert.equal(await runSynthetic(readable,setup),'concat,old:literal r[9] " value');
  assert.equal(await runSynthetic(readable,setup),await runSynthetic(reference,setup));
});

test('new attached VM is classified and emitted without running the input', {skip:!process.env.LOB_NOISY_CONCAT_SAMPLE}, async t=>{
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const source=fs.readFileSync(process.env.LOB_NOISY_CONCAT_SAMPLE,'utf8');
  const result=deobf(source);
  assert.equal(result.detection.family,'luaobfuscator-structural-assumed-vm');assert.equal(result.detection.valid,false);
  assert.match(result.reconstructed,/Bytecode serialization and bootstrap are assumed/);
  assert.match(result.reconstructed,/Hellow Arena/);assert.match(result.reconstructed,/__lob_r\d+ \+ __lob_r\d+/);
  assert.doesNotMatch(result.reconstructed,/while true|proto_0/);luaparse.parse(result.reconstructed,{luaVersion:'5.1'});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-concat-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const output=path.join(dir,'result.lua');const bot=await runTool('luaobfuscator',process.env.LOB_NOISY_CONCAT_SAMPLE,output,{tmpDir:dir,timeoutMs:30000});
  assert.equal(bot.assumedSerializer,true);assert.equal(bot.partialAnalysis,undefined);
  assert.match(fs.readFileSync(output,'utf8'),/Hellow Arena/);
  // The attached input and its generated candidate are never executed.
});

test('reachable VM analysis skips unreachable instructions without guessing reachable handlers',async()=>{
  const {parsePayload}=require('../../LuaObfuscator-Deobfuscator/basic-good');
  const {traceReachable}=require('../../LuaObfuscator-Deobfuscator/vm-reachability');
  const ops={1:['global'],2:['load'],3:['callOneNone'],4:['jump'],5:['returnNone']};
  const p={constants:['emit','safe'],code:[[18,1,0,1],[18,2,1,2],[0,3,0,0,0],[4,4,0,5],[0,999,0,0,0],[0,5,0,0,0]],
    children:[{constants:[],code:[[0,999,0,0,0]]}]};
  const input=hex(assemble(p)),root=parsePayload(input),calls=[];
  const trace=traceReachable(root,op=>{calls.push(op);return {operations:ops[op]};});
  assert.deepEqual([...trace.paths.keys()],['0']);assert.ok(!calls.includes(999));
  assert.deepEqual([...trace.paths.get('0')].sort((a,b)=>a-b),[1,2,3,4,6]);
  const result=reconstruct(input,'structural-assumed-vm',{opcodeMap:trace.opcodeMap,reachable:trace.paths});
  luaparse.parse(result,{luaVersion:'5.1'});
  assert.equal(await runSynthetic(result,'events={} function emit(v) events[#events+1]=v end'),'safe');
  const actual={...p,code:p.code.map(x=>x.slice())};actual.code[3][3]=4;
  assert.throws(()=>traceReachable(parsePayload(hex(assemble(actual))),op=>({operations:ops[op]})),/unsupported VM handler 999/);
});

test('reachable VM analysis checks both arms and rejects jumps into a superinstruction',()=>{
  const {parsePayload}=require('../../LuaObfuscator-Deobfuscator/basic-good');
  const {traceReachable}=require('../../LuaObfuscator-Deobfuscator/vm-reachability');
  const ops={1:['load'],2:['eq'],3:['returnNone'],4:['load','load']};
  const p={constants:[true],code:[[18,1,0,1],[32,2,0,2,1],[0,999,0,0,0],[0,3,0,0,0]]};
  assert.throws(()=>traceReachable(parsePayload(hex(assemble(p))),op=>({operations:ops[op]})),/unsupported VM handler 999/);
  const overlap={constants:[true],code:[[18,1,0,1],[32,2,0,2,1],[18,4,1,1],[18,1,2,1],[0,3,0,0,0]]};
  assert.throws(()=>traceReachable(parsePayload(hex(assemble(overlap))),op=>({operations:ops[op]})),/overlapping superinstruction|branch into superinstruction/);
  const badJump={constants:[],code:[[4,10,0,99]]};
  assert.throws(()=>traceReachable(parsePayload(hex(assemble(badJump))),()=>({operations:['jump']})),/invalid jump/);
});

test('reachable VM analysis follows closures but not unused child prototypes',async()=>{
  const {parsePayload}=require('../../LuaObfuscator-Deobfuscator/basic-good');
  const {traceReachable}=require('../../LuaObfuscator-Deobfuscator/vm-reachability');
  const p={constants:['emit',42],code:[[18,1,0,2],[6,8,1,0,1],[0,77,0,0,0],[18,2,2,1],[0,3,3,1,0],[0,4,2,0,0],[0,5,0,0,0]],
    children:[{constants:[],code:[[0,6,0,0,0],[0,5,0,0,0]]},{constants:[],code:[[0,999,0,0,0]]}]};
  const map={1:['load'],2:['global'],3:['move'],4:['callOneNone'],5:['returnNone'],6:['up'],8:['closure']};
  const input=hex(assemble(p)),root=parsePayload(input),trace=traceReachable(root,op=>({operations:map[op],localCaptureOpcode:77}));
  assert.deepEqual([...trace.paths.keys()].sort(),['0','0.0']);assert.equal(trace.captureLocalOp,77);
  const out=reconstruct(input,'structural-assumed-vm',{opcodeMap:trace.opcodeMap,reachable:trace.paths,captureLocalOp:77});
  luaparse.parse(out,{luaVersion:'5.1'});
  assert.equal(await runSynthetic(out,'events={} function emit(f) events[#events+1]=type(f) end'),'function');
  const broken=structuredClone(p);broken.children[0].code[0][1]=999;
  assert.throws(()=>traceReachable(parsePayload(hex(assemble(broken))),op=>({operations:map[op],localCaptureOpcode:77})),/unsupported VM handler 999/);
});

test('wrapper lift is not blocked by many unreachable operand opcodes or truncated diagnostic reports',()=>{
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const {inspect}=require('../../LuaObfuscator-Deobfuscator/inspect');
  const template=fs.readFileSync(path.join(__dirname,'fixtures/lob-synthetic-wrapper.lua.txt'),'utf8');
  const p={constants:[],code:[[0,14,0,0,0],...Array.from({length:150},(_,i)=>[0,200+i,0,0,0])]};
  const source=template.replace(/"LOL![0-9A-FQ]+"/,`"LOL!${hex(assemble(p))}"`);
  assert.notEqual(source,template);
  assert.equal(inspect(source).handlers.truncated,true);
  const result=deobf(source);
  assert.equal(result.detection.family,'luaobfuscator-structural-assumed-vm');assert.equal(result.detection.valid,false);
  assert.match(result.reconstructed,/serialization and bootstrap are assumed/);
  luaparse.parse(result.reconstructed,{luaVersion:'5.1'});
});

test('integer register offsets normalize without assuming arbitrary variables are numeric',()=>{
  const {classifyHandler}=require('../../LuaObfuscator-Deobfuscator/structural-vm');
  const roles={I:'$I',R:'$R',PC:'$PC'};
  const source=`local a=I[2];local step=R[a+2];local current=R[a]+step;R[a]=current;
    if step>0 then if current<=R[(a+1)+0] then PC=I[3];R[(a+2)+1]=current end
    elseif current>=R[a+1] then PC=I[3];R[a+3]=current end`;
  const parse=s=>luaparse.parse(s,{luaVersion:'5.2'}).body;
  assert.deepEqual(classifyHandler(parse(source),roles),['forLoop']);
  assert.deepEqual(classifyHandler(parse(source.replace('a+2)+1','a+2)+2')),roles),[null]);
  assert.deepEqual(classifyHandler(parse(source.replace('local a=I[2]','local a=unknown')),roles),[null]);
});

test('numeric loop handlers snapshot operands and compare a dynamic step only once',async()=>{
  const setup=`events={} step=setmetatable({}, {__lt=function(a,b) events[#events+1]='compare';return false end,
    __add=function(a,b) events[#events+1]='add';return 2 end});`;
  for (const [kind,expected] of [['forPrep','compare'],['forLoop','add,compare']]) {
    const p={constants:[1,99,'step'],code:[[18,1,0,1],[18,1,1,2],[18,2,2,3],[4,3,0,5],[0,4,0,0,0],[0,4,0,0,0]]};
    const input=hex(assemble(p)),out=reconstruct(input,'structural-assumed-vm',{opcodeMap:{1:['load'],2:['global'],3:[kind],4:['returnNone']},readable:false});
    luaparse.parse(out,{luaVersion:'5.1'});assert.equal(await runSynthetic(out,setup),expected);
  }
});

test('independent VM numeric-loop handler is lifted without executing the input', {skip:!process.env.LOB_LOOP_VM_SAMPLE},()=>{
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  const source=fs.readFileSync(process.env.LOB_LOOP_VM_SAMPLE,'utf8'),result=deobf(source);
  assert.equal(result.detection.family,'luaobfuscator-structural-assumed-vm');assert.equal(result.detection.valid,false);
  assert.match(result.reconstructed,/Bytecode serialization and bootstrap are assumed/);
  luaparse.parse(result.reconstructed,{luaVersion:'5.1'});
});

test('bot reports an overlapping VM control-flow graph as a partial analysis',async t=>{
  const template=fs.readFileSync(path.join(__dirname,'fixtures/lob-synthetic-wrapper.lua.txt'),'utf8');
  const p={constants:[true],code:[[18,27,0,1],[32,22,0,2,1],[18,19,1,1],[0,14,0,0,0],
    [0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,14,0,0,0]]};
  const source=template.replace(/"LOL![0-9A-FQ]+"/,`"LOL!${hex(assemble(p))}"`);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lob-overlap-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const input=path.join(dir,'input.lua'),output=path.join(dir,'output.lua');fs.writeFileSync(input,source);
  const {deobf}=require('../../LuaObfuscator-Deobfuscator/deobf');
  assert.throws(()=>deobf(source),/overlapping superinstruction|branch into superinstruction/);
  const result=await runTool('luaobfuscator',input,output,{tmpDir:dir,timeoutMs:30000});
  assert.equal(result.partialKind,'luaobfuscator-analysis');assert.equal(fs.existsSync(output),false);
  assert.match(fs.readFileSync(result.outputPath,'utf8'),/^LUAOBF STATIC ANALYSIS ONLY/);
});
