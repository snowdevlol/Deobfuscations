'use strict';
// Candidate reconstruction with a structurally matched VM frame and handlers.
// The payload serializer and bootstrap are NOT proven: this is deliberately
// separate from the stricter wrapper-profile path and must be labeled as such.
const {parse} = require('luaparse');
const {parsePayload} = require('./basic-good');
const {inspect,inferSentinel} = require('./inspect');
const {canonical,findLoops,evalCondition} = require('./structural-vm');
const {fold,unflatten,simplifyNumericTemps} = require('./handler-normalize');
const MAX_SOURCE=1024*1024;
const frameTemplate=`local function vm(proto, up, env)
  local code=proto[1];local children=proto[2];local params=proto[3]
  return function(...)
    local c=code;local ch=children;local param=params;local pk=PACK_FN;
    local pc=1;local top=-1;local vargs={};local args={...};local n=SELECT_FN("#",...)-1;local open={};local stack={}
    for i=0,n do if i>=param then vargs[i-param]=args[i+1] else stack[i]=args[i+1] end end
    local vn=(n-param)+1;local inst;local op
    while true do inst=c[pc];op=inst[1];if op==0 then return end;pc=pc+1 end
  end
end`;
function frameSignature(ast,pack,select) {
  let found=findLoops(ast);if(found.length!==1) throw Error('ambiguous VM');
  let {loop,ancestors}=found[0],inner=ancestors.filter(x=>x.type==='FunctionDeclaration').at(-1);
  const setup=inner.body,pc=setup[4].variables[0].name,n=setup[8].variables[0].name,param=setup[2].variables[0].name;
  const argumentIndex=setup[11]?.type==='ForNumericStatement' ? setup[11].variable.name : null;
  if (!argumentIndex) throw Error('missing argument-copy loop');
  // Parameter counts and the argument counter are bounded nonnegative integers
  // for a standard deserializer and Lua call; these simplifications affect only
  // +0 noise in the VM setup, never arbitrary program expressions.
  const simplified=simplifyNumericTemps(ast,{[pc]:'$PC',[n]:'$NUMERIC',[param]:'$NUMERIC',[argumentIndex]:'$NUMERIC'});
  found=findLoops(simplified);loop=found[0].loop;
  const vm=found[0].ancestors.filter(x=>x.type==='FunctionDeclaration').at(-2);
  return canonical(vm,{ignore:loop.body[2],roles:{[pack]:'$PACK',[select]:'$SELECT'}});
}
const templateAst=unflatten(fold(parse(frameTemplate,{luaVersion:'5.2',encodingMode:'x-user-defined'})),evalCondition);
const FRAME_SIGNATURE=frameSignature(templateAst,'PACK_FN','SELECT_FN');
function analyze(source) {
  if (Buffer.byteLength(source,'utf8')>MAX_SOURCE || !source.includes('LOL!')) return null;
  let ast;try {ast=unflatten(fold(parse(source,{luaVersion:'5.2',encodingMode:'x-user-defined'})),evalCondition);} catch {return null;}
  const found=findLoops(ast);if(found.length!==1) return null;
  const {loop,ancestors}=found[0], funcs=ancestors.filter(x=>x.type==='FunctionDeclaration');
  const outer=funcs.at(-3),vm=funcs.at(-2),inner=funcs.at(-1);
  if (!outer?.identifier?.name || !vm?.identifier?.name || !inner || outer.parameters.length!==3 || vm.parameters.length!==3) return null;
  // Ensure the literal is supplied to this wrapper and the wrapper's return
  // actually invokes this VM using a zero-argument local deserializer.
  const entry=ast.body.at(-1)?.arguments?.[0],ret=outer.body.at(-1)?.arguments?.[0], invoke=ret?.base;
  if (ast.body.at(-1)?.type!=='ReturnStatement' || entry?.type!=='CallExpression' || entry.base?.name!==outer.identifier.name ||
      entry.arguments.length!==3 || entry.arguments[0]?.type!=='StringLiteral' || !entry.arguments[0].value?.startsWith('LOL!') ||
      entry.arguments[2]?.type!=='VarargLiteral' || ret?.type!=='CallExpression' || ret.arguments.length!==1 || ret.arguments[0]?.type!=='VarargLiteral' ||
      invoke?.type!=='CallExpression' || invoke.base?.name!==vm.identifier.name || invoke.arguments.length!==3 ||
      invoke.arguments[0]?.type!=='CallExpression' || invoke.arguments[0].arguments.length ||
      invoke.arguments[1]?.type!=='TableConstructorExpression' || invoke.arguments[1].fields.length ||
      invoke.arguments[2]?.name!==outer.parameters[1].name ||
      !outer.body.some(n=>n.type==='FunctionDeclaration' && n.isLocal && n.identifier?.name===invoke.arguments[0].base?.name)) return null;
  const pack=inner.body[3]?.init?.[0]?.name;
  const selectDecl=ast.body.find(n=>n.type==='LocalStatement' && n.variables.length===1 && n.init.length===1 && n.init[0]?.type==='Identifier' && n.init[0].name==='select');
  const select=selectDecl?.variables?.[0]?.name;
  const packFn=outer.body.find(n=>n.type==='FunctionDeclaration' && n.isLocal && n.identifier?.name===pack);
  if(!pack||!select||!packFn) return null;
  const packPattern=parse('local function p(...) return {...}, SEL("#",...) end',{luaVersion:'5.2',encodingMode:'x-user-defined'}).body[0];
  try {
    if(canonical(packFn,{roles:{[select]:'$SELECT'}})!==canonical(packPattern,{roles:{SEL:'$SELECT'}})) return null;
    const normalized=unflatten(fold(ast),evalCondition);
    if(frameSignature(normalized,pack,select)!==FRAME_SIGNATURE) return null;
  } catch {return null;}
  const payload=entry.arguments[0].value.slice(4);
  if(!/^[0-9A-Z]+$/.test(payload)) return null;
  const sentinel=inferSentinel(payload),root=parsePayload(payload,{sentinel}), diagnostic=inspect(source);
  if (!diagnostic.handlers || diagnostic.handlers.truncated) throw Error('unsupported VM handler analysis');
  const handlers=new Map(diagnostic.handlers.handlers.map(h=>[h.opcode,h])),opcodeMap={};let captureLocalOp=null;
  function collect(p) {
    for(let pc=1;pc<p.instructions.length;) {
      const inst=p.instructions[pc],h=handlers.get(inst.op);
      if (!h?.operations?.length) throw Error(`unsupported VM handler ${inst.op}`);
      opcodeMap[inst.op]=h.operations;
      let extra=0;
      for(let index=0;index<h.operations.length;index++) {
        const kind=h.operations[index],slot=p.instructions[pc+index+extra];
        if(!slot) throw Error('truncated superinstruction');
        if (kind==='closure') {
          if(index!==h.operations.length-1 || !Number.isInteger(h.localCaptureOpcode)) throw Error('unsupported closure handler');
          if(captureLocalOp!==null && captureLocalOp!==h.localCaptureOpcode) throw Error('inconsistent capture handlers');
          captureLocalOp=h.localCaptureOpcode;
          if((slot.kFlags & 4) || !Number.isInteger(slot.c) || slot.c<0 || slot.c>64) throw Error('unsupported closure captures');
          extra+=slot.c;
        }
      }
      pc+=h.operations.length+extra;if(pc>p.instructions.length) throw Error('truncated handler');
    }
    p.prototypes.forEach(collect);
  }
  collect(root);
  return {kind:'structural-assumed-vm',payload,sentinel,opcodeMap,captureLocalOp};
}
module.exports={analyze,frameSignature};
