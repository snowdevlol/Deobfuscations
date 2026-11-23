'use strict';
// Diagnostic extraction only; neither this module nor its output is a Lua VM.
const {parsePayload} = require('./basic-good');
const {candidates} = require('./string-hints');
const {parse} = require('luaparse');
const {findLoops,leaf,classifyHandler,classifyClosure,evalCondition} = require('./structural-vm');
const {fold,unflatten} = require('./handler-normalize');

// Diagnostic hypotheses only. In particular, neither these guessed frame
// roles nor the independent payload parser establish the serializer semantics.
function createHandlerLookup(source, normalizedAst) {
  try {
    const ast=normalizedAst || unflatten(fold(parse(source,{luaVersion:'5.2',encodingMode:'x-user-defined'})),evalCondition), matches=findLoops(ast);
    if (matches.length!==1) return null;
    const {loop,ancestors}=matches[0], funcs=ancestors.filter(n=>n.type==='FunctionDeclaration');
    const vm=funcs.at(-2),inner=funcs.at(-1), setup=inner?.body;
    const rolePairs=[
      [loop.body[0].variables[0].name,'$I'], [loop.body[0].init[0].base.name,'$CODE'],
      [vm.parameters[1].name,'$UP'],[vm.parameters[2].name,'$E'],[vm.identifier.name,'$VM'],
      [setup[1].variables[0].name,'$CHILD'],[setup[3].variables[0].name,'$P'],
      [setup[4].variables[0].name,'$PC'],[setup[5].variables[0].name,'$T'],
      [setup[9].variables[0].name,'$OPEN'],[setup[10].variables[0].name,'$R'],
    ];
    const alias=(predicate)=>ast.body.find(n=>n.type==='LocalStatement' && n.variables.length===1 && n.init.length===1 && predicate(n.init[0]))?.variables[0]?.name;
    const unpack=alias(n=>n.type==='LogicalExpression' && n.operator==='or' && n.left?.name==='unpack' && n.right?.base?.name==='table' && n.right?.identifier?.name==='unpack');
    const meta=alias(n=>n.type==='Identifier' && n.name==='setmetatable');
    if (!unpack || !meta || rolePairs.some(([name])=>!name) || new Set([...rolePairs.map(x=>x[0]),unpack,meta]).size!==rolePairs.length+2) return null;
    const roles=Object.fromEntries([...rolePairs,[unpack,'$U'],[meta,'$META']]);
    const opcode=loop.body[1].variables[0].name, cache=new Map();
    return op=>{
      if (cache.has(op)) return cache.get(op);
      let result;
      try {
        const body=leaf(loop.body[2],op,opcode), kinds=classifyHandler(body,roles);
        if (kinds.every(Boolean)) result={opcode:op,operations:kinds};
        else {
          const localCaptureOpcode=classifyClosure(body,roles);
          result=localCaptureOpcode!==null ? {opcode:op,operations:['closure'],localCaptureOpcode} : {opcode:op,operations:null};
        }
      } catch {result={opcode:op,operations:null};}
      cache.set(op,result);return result;
    };
  } catch {return null;}
}
function inspectHandlers(source,root) {
  const resolve=createHandlerLookup(source);
  if (!resolve) return null;
  const used=new Set();
  function collect(p){ for(const i of p.instructions) if(i) used.add(i.op);p.prototypes.forEach(collect); }
  collect(root);
  const all=[...used].sort((a,b)=>a-b);
  return {warning:'Unverified AST matches, assuming the frame roles and bytecode format. Raw opcode values may be embedded operands rather than dispatched instructions.',
    handlers:all.slice(0,96).map(resolve),truncated:all.length>96};
}

function inferSentinel(payload) {
  if (!/^[0-9A-Z]+$/.test(payload)) throw Error('unsupported payload alphabet');
  const letters=new Set(payload.match(/[G-Z]/g) || []);
  if (letters.size>1) throw Error('ambiguous run marker');
  return letters.values().next().value || 'Q';
}
function inspect(source) {
  source=String(source);
  if (Buffer.byteLength(source,'utf8') > 1024*1024) throw Error('source limit');
  const matches=[...source.matchAll(/"LOL!([0-9A-Z]+)"/g)];
  if (matches.length !== 1) throw Error('expected one bytecode-like payload');
  const sentinel=inferSentinel(matches[0][1]);
  const root=parsePayload(matches[0][1],{sentinel});
  const prototypes=[];
  function visit(proto,path) {
    const opcodes={};
    for (const ins of proto.instructions) if (ins) opcodes[ins.op]=(opcodes[ins.op]||0)+1;
    prototypes.push({path,params:proto.params,constants:proto.constants.length-1,
      instructions:proto.instructions.length-1,opcodes});
    proto.prototypes.forEach((child,i)=>visit(child,`${path}.${i}`));
  }
  visit(root,'0');
  return {
    warning:'Static payload inspection only: wrapper and opcode semantics are not verified. XOR and encoding candidates can be unrelated or false positives. This is not decompiled source.',
    inferredRunMarker:sentinel,
    prototypes,
    handlers:inspectHandlers(source,root),
    candidates:candidates(root).map(({source,type,value})=>({source,type,value:value.toString('utf8')})),
  };
}
module.exports = {inspect,inferSentinel,createHandlerLookup};
