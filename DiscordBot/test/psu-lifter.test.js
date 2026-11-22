'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const load = name => import(pathToFileURL(path.join(root,'PSU/src',name)).href);

// Synthetic canonical VM handlers and instruction records only. No Lua input,
// output or bytecode is ever executed in these tests.
function handlers(extra) {
  const segments = [
    'R[I["dst"]]=I["value"]',
    'IP=I["value"]',
    'R[I["dst"]]=R[I["value"]][I["key"]]',
    ...extra,
  ];
  return new Map(segments.map((segment,index) => [index,{opcode:index,segments:[segment]}]));
}
function chunk(instructions, constants = []) {
  return {parameterCount:0, stackSize:8, constants, instructions, protos:[]};
}

test('a proven instruction-table alias becomes MOVE with actual mapped fields', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES} = await load('ir/lua51Opcodes.js');
  const analysis = classifyHandlers({handlers:handlers([
    'local t7=I;local t9=R[t7["value"]];local t3=t7["dst"];R[t3]=t9',
  ])});
  assert.deepEqual(analysis.fields,{a:'"dst"',b:'"value"',c:'"key"'});
  const op = analysis.handlers.get(3).microOps[0];
  assert.equal(op.kind,'move');
  assert.equal(op.sourceField,'b');
  assert.equal(op.destinationField,'a');
  const expanded = expandSuperinstructions(chunk([{pc:0,op:3,type:0,a:3,b:5,c:0}]),analysis);
  const instruction = lowerToLua51(expanded).instructions[0];
  assert.deepEqual(instruction,{mode:'ABC',opcode:LUA51_OPCODES.MOVE,a:3,b:5,c:0});
});

test('unknown field writes are not converted to no-ops or guessed by recovery', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const unknownCases = [
    'local t0=I["value"];local t1=I["unknown"];R[t1]=t0',
    'local t0=ENV;local t1=t0[I["value"]];local t2=I["unknown"];R[t2]=t1',
    'local t0=I;local t1=R[t0["value"]];local t2=t0["unknown"];R[t2]=t1',
  ];
  for (const segment of unknownCases) {
    const analysis = classifyHandlers({handlers:handlers([segment])});
    assert.equal(analysis.fields.c, '"key"');
    const instruction = {pc:0,op:3,type:1,a:2,b:0,c:0,constantB:true};
    const expanded = expandSuperinstructions(chunk([instruction],['constant']),analysis);
    assert.equal(expanded.instructions[0].kind,'unknown');
    assert.equal(expanded.instructions[0].unresolved,true);
    assert.throws(() => lowerToLua51(expanded),/Unsupported PSU instruction kind unknown/);
  }
});

test('resolved direct aliases still produce load and getglobal instructions', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES} = await load('ir/lua51Opcodes.js');
  const analysis = classifyHandlers({handlers:handlers([
    'local t0=I["value"];local t1=I["dst"];R[t1]=t0',
    'local t0=ENV;local t1=t0[I["value"]];local t2=I["dst"];R[t2]=t1',
  ])});
  const ins = [3,4].map((op,pc)=>({pc,op,type:1,a:2,b:0,c:0,constantB:true}));
  const lowered = lowerToLua51(expandSuperinstructions(chunk(ins,['example']),analysis));
  assert.equal(lowered.instructions[0].opcode,LUA51_OPCODES.LOADK);
  assert.equal(lowered.instructions[1].opcode,LUA51_OPCODES.GETGLOBAL);
});

test('tail calls are not mistaken for regular returns', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES} = await load('ir/lua51Opcodes.js');
  const analysis = classifyHandlers({handlers:handlers(['local t0=I["dst"];return R[t0]()'])});
  const expanded = expandSuperinstructions(chunk([{pc:0,op:3,type:0,a:2,b:0,c:0}]),analysis);
  assert.equal(expanded.instructions[0].kind,'tailcall');
  const instruction = lowerToLua51(expanded).instructions[0];
  assert.deepEqual(instruction,{mode:'ABC',opcode:LUA51_OPCODES.TAILCALL,a:2,b:1,c:0});
});

test('unknown instructions are not guessed from opcode encoding or partial handler text', async () => {
  const {recoverUnknownInstruction} = await load('ir/semanticRecovery.js');
  for (const instruction of [
    {kind:'unknown',type:0,normalized:'R[I.A]=helper(I.B)',a:0,b:1,c:0},
    {kind:'unknown',type:1,constantB:true,normalized:'R[t0]=I.B',a:0,b:1,c:0},
    {kind:'unknown',type:2,normalized:'external()',a:0,b:1,c:0},
    {kind:'unknown',normalized:'',a:0,b:1,c:0},
    {kind:'unknown',normalized:'ENV[I.B]=R[I.A];external()',a:0,b:1,c:0},
  ]) assert.equal(recoverUnknownInstruction(instruction).kind,'unknown');
  assert.equal(recoverUnknownInstruction({kind:'unknown',normalized:'ENV[I.B]=R[I.A]'}).kind,'setglobal');
});

test('a missing handler stays unknown rather than silently emitting a fake NOP', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const analysis = classifyHandlers({handlers:handlers([])});
  const expanded = expandSuperinstructions(chunk([{pc:0,op:99,type:0,a:0,b:0,c:0}]),analysis);
  assert.equal(expanded.instructions[0].kind,'unknown');
  assert.throws(()=>lowerToLua51(expanded),/Unsupported PSU instruction kind unknown/);
});

test('incomplete or incompatible superinstructions remain unknown instead of dropping operations', async () => {
  const {expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const analysis = {handlers:new Map([[7,{microOps:[{kind:'move'}, {kind:'loadk'}]}]])};
  for (const instructions of [
    [{pc:0,op:7,type:0,a:0,b:1,c:0}],
    [{pc:0,op:7,type:0,a:0,b:1,c:0},{pc:1,op:5,type:2,a:0,b:0,c:0}],
  ]) {
    const expanded = expandSuperinstructions(chunk(instructions),analysis);
    assert.equal(expanded.instructions[0].kind,'unknown');
    assert.equal(expanded.instructions[0].unresolved,true);
    assert.throws(()=>lowerToLua51(expanded),/Unsupported PSU instruction kind unknown/);
  }
  const empty = expandSuperinstructions(chunk([{pc:0,op:7,type:0,a:0,b:1,c:0}]),
    {handlers:new Map([[7,{microOps:[]}]])});
  assert.equal(empty.instructions.length,1);
  assert.equal(empty.instructions[0].kind,'unknown');
});

test('explicitly skipped instruction remains a NOP', async () => {
  const {expandSuperinstructions} = await load('core/handlerClassifier.js');
  const expanded = expandSuperinstructions(chunk([{pc:0,skipped:true,op:0,a:0,b:0,c:0}]),{handlers:new Map()});
  assert.equal(expanded.instructions[0].kind,'nop');
});

test('mapped non-default constant fields survive lowering without substitution', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES} = await load('ir/lua51Opcodes.js');
  const analysis = classifyHandlers({handlers:handlers([
    'local t0=I["key"];local t1=I["dst"];R[t1]=t0',
    'local t0=ENV;local t1=t0[I["key"]];local t2=I["dst"];R[t2]=t1',
  ])});
  const instructions=[3,4].map((op,pc)=>({pc,op,type:1,a:2,b:0,c:1,constantC:true}));
  const lowered=lowerToLua51(expandSuperinstructions(chunk(instructions,['unrelated','original']),analysis));
  assert.deepEqual(lowered.instructions.slice(0,2).map(i=>[i.opcode,i.a,i.bx]),
    [[LUA51_OPCODES.LOADK,2,1],[LUA51_OPCODES.GETGLOBAL,2,1]]);
  assert.deepEqual(lowered.constants,['unrelated','original']);
});

test('tailcall argument modes lower to Lua 5.1 call operands', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const analysis = classifyHandlers({handlers:handlers([
    'local t0=I["dst"];return R[t0](v_args(R,(t0+1),TOP))',
    'local t0=I["dst"];return R[t0](v_args(R,(t0+1),I["value"]))',
  ])});
  const expanded=expandSuperinstructions(chunk([
    {pc:0,op:3,type:0,a:2,b:0,c:0},
    {pc:1,op:4,type:0,a:2,b:4,c:0},
  ]),analysis);
  assert.deepEqual(expanded.instructions.map(i=>[i.kind,i.args]),[['tailcall','top'],['tailcall','b']]);
  assert.deepEqual(lowerToLua51(expanded).instructions.slice(0,2).map(i=>i.b),[0,3]);
});

test('call arguments are classified from the actual call, not unrelated TOP or I.B', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const analysis = classifyHandlers({handlers:handlers([
    'local t0=I["dst"];R[t0]=R[t0](R[(t0+1)]);TOP=I["value"]',
    'local t0=I["dst"];R[t0](R[(t0+1)],R[(t0+2)])',
  ])});
  assert.equal(analysis.handlers.get(3).microOps[0].kind,'call');
  assert.equal(analysis.handlers.get(3).microOps[0].args,'one');
  const call = expandSuperinstructions(chunk([{pc:0,op:3,type:0,a:2,b:5,c:0}]),analysis);
  assert.equal(lowerToLua51(call).instructions[0].b,2);
  const unknown = expandSuperinstructions(chunk([{pc:0,op:4,type:0,a:2,b:5,c:0}]),analysis);
  assert.equal(unknown.instructions[0].kind,'unknown');
  assert.throws(()=>lowerToLua51(unknown),/Unsupported PSU instruction kind unknown/);
});

test('unconditional testset is lowered as a move and jump, not a conditional TESTSET', async () => {
  const {classifyHandlers,expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES:OP} = await load('ir/lua51Opcodes.js');
  const analysis = classifyHandlers({handlers:handlers([
    'local t0=R[I["key"]];R[I["dst"]]=t0;IP=I["value"]',
    'return ',
  ])});
  const expanded = expandSuperinstructions(chunk([
    {pc:0,op:3,type:3,a:2,b:2,c:4,jump:1},
    {pc:1,op:4,type:0,a:0,b:0,c:0},
    {pc:2,op:4,type:0,a:0,b:0,c:0},
  ]),analysis);
  const instructions=lowerToLua51(expanded).instructions;
  assert.deepEqual(instructions[0],{mode:'ABC',opcode:OP.MOVE,a:2,b:4,c:0});
  assert.equal(instructions[1].opcode,OP.JMP);
  assert.equal(instructions[1].sbx,1);
  assert.equal(instructions[2].opcode,OP.RETURN);
});

test('bytecode writer rejects operands and metadata that would be silently truncated', async () => {
  const {writeLua51Chunk} = await load('bytecode/lua51Writer.js');
  const base = {parameterCount:0, stackSize:2, upvalueCount:0, isVararg:false, constants:[], instructions:[], protos:[]};
  assert.ok(writeLua51Chunk(base).subarray(0,4).equals(Buffer.from([0x1b,0x4c,0x75,0x61])));
  for (const instruction of [
    {mode:'ABC',opcode:0,a:-1,b:0,c:0}, {mode:'ABC',opcode:0,a:256,b:0,c:0},
    {mode:'ABC',opcode:0,a:0,b:512,c:0}, {mode:'ABC',opcode:undefined,a:0,b:0,c:0},
    {mode:'ABx',opcode:1,a:0,bx:262144}, {mode:'AsBx',opcode:22,a:0,sbx:-131072},
    {mode:'bad',opcode:0,a:0,b:0,c:0},
  ]) assert.throws(()=>writeLua51Chunk({...base,instructions:[instruction]}),/Invalid Lua 5\.1/);
  assert.throws(()=>writeLua51Chunk({...base,stackSize:256}),/Invalid Lua 5\.1/);
  assert.throws(()=>writeLua51Chunk({...base,parameterCount:3}),/Invalid Lua 5\.1/);
  assert.throws(()=>writeLua51Chunk({...base,constants:[undefined]}),/Invalid Lua 5\.1/);
});

test('closure captures reject invalid sources, nonexistent upvalues and inconsistent counts', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const child = () => chunk([]);
  const closure = (pc,captures) => ({pc,kind:'closure',a:0,b:0,c:captures.length,captures});
  for (const captures of [[{source:2,index:0}],[{source:1,index:0}],[{source:0,index:-1}]]) {
    assert.throws(()=>lowerToLua51({...chunk([closure(0,captures)]),protos:[child()]}),/Invalid PSU closure capture/);
  }
  assert.throws(()=>lowerToLua51({...chunk([closure(0,[]),closure(1,[{source:0,index:0}])]),protos:[child()]}),/Inconsistent PSU closure upvalue count/);
  const valid=lowerToLua51({...chunk([closure(0,[{source:0,index:1}])]),protos:[child()]});
  assert.equal(valid.protos[0].upvalueCount,1);
  assert.equal(valid.instructions[1].b,1);
});

test('duplicate RK source constants do not exhaust the distinct constant limit', async () => {
  const {rebuildConstantPool} = await load('ir/constantPool.js');
  const constants=Array(257).fill('same');
  const instructions=constants.map((_,i)=>({pc:i,kind:'binary',b:i,c:0,constantB:true}));
  const pool=rebuildConstantPool(chunk(instructions,constants));
  assert.deepEqual(pool.constants,['same']);
  assert.equal(pool.rk(256),256);
  assert.throws(()=>rebuildConstantPool(chunk([],[undefined,null])),/Invalid PSU constant value/);
});

test('SETLIST with a zero block is not emitted without its required data word', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const instruction={pc:0,kind:'setlist',mode:'fixed',a:0,b:2,c:0};
  assert.throws(()=>lowerToLua51(chunk([instruction])),/Unsupported PSU SETLIST block/);
  const valid=lowerToLua51(chunk([{...instruction,c:1}]));
  assert.equal(valid.instructions[0].c,1);
});

test('RK operands do not turn unpooled immediate values into register reads', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES:OP} = await load('ir/lua51Opcodes.js');
  const base={pc:0,kind:'binary',operator:'+',a:0,b:1,c:2,left:'register',right:'immediate'};
  const raw=lowerToLua51(chunk([base]));
  assert.deepEqual(raw.constants,[2]);
  assert.deepEqual(raw.instructions[0],{mode:'ABC',opcode:OP.ADD,a:0,b:1,c:256});
  assert.throws(()=>lowerToLua51(chunk([{...base,b:0,left:'register',right:'register',constantB:true}],['value'])),/Unsupported PSU RK operand representation/);
  const lowered=lowerToLua51(chunk([{...base,c:0,constantC:true}],['value']));
  assert.deepEqual(lowered.instructions[0],{mode:'ABC',opcode:OP.ADD,a:0,b:1,c:256});
});

test('raw numeric immediates survive gettable, settable and comparison lowering', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES:OP} = await load('ir/lua51Opcodes.js');
  const source=chunk([
    {pc:0,kind:'gettable',a:1,b:0,c:42,key:'immediate'},
    {pc:1,kind:'settable',a:0,b:42,c:17,key:'immediate',value:'immediate'},
    {pc:2,kind:'branch',operator:'==',a:42,b:3,c:17,left:{type:'immediate',field:'a'},right:{type:'immediate',field:'c'}},
    {pc:3,kind:'return',mode:'none',a:0,b:0,c:0},
  ]);
  const lowered=lowerToLua51(source);
  assert.deepEqual(lowered.constants,[42,17]);
  assert.deepEqual(lowered.instructions[0],{mode:'ABC',opcode:OP.GETTABLE,a:1,b:0,c:256});
  assert.deepEqual(lowered.instructions[1],{mode:'ABC',opcode:OP.SETTABLE,a:0,b:256,c:257});
  assert.deepEqual(lowered.instructions[2],{mode:'ABC',opcode:OP.EQ,a:1,b:256,c:257});
});

test('RK limit counts distinct raw immediates and pooled constants together', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const make=count=>chunk(Array.from({length:count},(_,pc)=>({pc,kind:'binary',operator:'+',a:0,b:0,c:pc,left:'register',right:'immediate'})));
  assert.equal(lowerToLua51(make(256)).constants.length,256);
  assert.throws(()=>lowerToLua51(make(257)),/more than 256 RK constants/);
});

test('register indices encoded as constants are resolved to numeric registers only', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES:OP} = await load('ir/lua51Opcodes.js');
  const instruction={pc:0,kind:'binary',operator:'+',a:0,b:0,c:9,constantB:true,left:'register',right:'immediate'};
  const lowered=lowerToLua51(chunk([instruction],[3]));
  assert.deepEqual(lowered.instructions[0],{mode:'ABC',opcode:OP.ADD,a:0,b:3,c:256});
  assert.deepEqual(lowered.constants,[9,3]);
  assert.equal(lowered.stackSize,4);
  for (const invalid of ['x',-1,255,1.5]) assert.throws(()=>lowerToLua51(chunk([instruction],[invalid])),/Unsupported PSU RK operand representation/);
});

test('LOADK raw numeric fields do not become unrelated pre-existing constants', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES:OP} = await load('ir/lua51Opcodes.js');
  const code=[{pc:0,kind:'loadk',a:1,b:0,c:0},{pc:1,kind:'loadk',a:1,b:0,c:0,constantB:true}];
  const lowered=lowerToLua51(chunk(code,['original']));
  assert.deepEqual(lowered.constants,['original',0]);
  assert.deepEqual(lowered.instructions.slice(0,2),[
    {mode:'ABx',opcode:OP.LOADK,a:1,bx:1},
    {mode:'ABx',opcode:OP.LOADK,a:1,bx:0},
  ]);
});

test('MOVE and LOADK resolve constant-encoded register indices without guessing', async () => {
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES:OP} = await load('ir/lua51Opcodes.js');
  const code=[{pc:0,kind:'move',a:0,b:1,c:0,constantA:true,constantB:true},
    {pc:1,kind:'loadk',a:0,b:2,c:0,constantA:true,constantB:true}];
  const lowered=lowerToLua51(chunk(code,[3,5,'hello']));
  assert.deepEqual(lowered.instructions[0],{mode:'ABC',opcode:OP.MOVE,a:3,b:5,c:0});
  assert.deepEqual(lowered.instructions[1],{mode:'ABx',opcode:OP.LOADK,a:3,bx:2});
  assert.equal(lowered.stackSize,6);
  assert.throws(()=>lowerToLua51(chunk([code[0]],['x',5])),/Unsupported PSU RK operand representation/);
});

test('superinstruction register bounds use constant-encoded register values', async () => {
  const {expandSuperinstructions} = await load('core/handlerClassifier.js');
  const {lowerToLua51} = await load('ir/lua51Lowerer.js');
  const {LUA51_OPCODES:OP} = await load('ir/lua51Opcodes.js');
  const constants=Array(10).fill('unused'); constants[9]=3;
  const instructions=[{pc:0,op:7,type:0,a:0,b:1,c:0},{pc:1,op:0,type:0,a:1,b:9,c:0,constantB:true}];
  const analysis={handlers:new Map([[7,{microOps:[{kind:'move'}, {kind:'move'}]}]])};
  const expanded=expandSuperinstructions(chunk(instructions,constants),analysis);
  assert.deepEqual(expanded.instructions.map(i=>i.kind),['move','move']);
  assert.deepEqual(lowerToLua51(expanded).instructions[1],{mode:'ABC',opcode:OP.MOVE,a:1,b:3,c:0});
});

test('bytecode strings are not silently truncated to unrelated Latin-1 bytes', async () => {
  const {writeLua51Chunk} = await load('bytecode/lua51Writer.js');
  const base={parameterCount:0,stackSize:2,upvalueCount:0,isVararg:false,constants:[],instructions:[],protos:[]};
  assert.ok(writeLua51Chunk({...base,constants:['a\u00e9z']}).includes(Buffer.from([0x61,0xe9,0x7a,0])));
  assert.throws(()=>writeLua51Chunk({...base,constants:['\u6f22']}),/Invalid Lua 5\.1 byte string/);
});
