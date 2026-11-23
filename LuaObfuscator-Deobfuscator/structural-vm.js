'use strict';
// Static analysis only: Lua source is parsed as data, never evaluated.
const {createHash} = require('node:crypto');
const parse = require('luaparse').parse;
const {parsePayload} = require('./basic-good');
const {fold,normalizeLocals,staticNumber,simplifyNumericTemps,unflatten} = require('./handler-normalize');
const MAX_SOURCE = 1024 * 1024;

function bindings(node, ignored) {
  const names = new Set(), duplicate = new Set();
  function add(id) { if (id?.type !== 'Identifier') return; if (names.has(id.name)) duplicate.add(id.name); names.add(id.name); }
  function visit(n) {
    if (!n || typeof n !== 'object' || n === ignored) return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    if (n.type === 'LocalStatement') n.variables.forEach(add);
    if (n.type === 'FunctionDeclaration') { if (n.isLocal) add(n.identifier); n.parameters.forEach(add); }
    if (n.type === 'ForNumericStatement') add(n.variable);
    if (n.type === 'ForGenericStatement') n.variables.forEach(add);
    for (const [k,v] of Object.entries(n)) if (!['range','loc','comments'].includes(k)) visit(v);
  }
  visit(node); return {names, duplicate};
}
function canonical(node, {ignore, roles = {}, wrapper = false} = {}) {
  const {names, duplicate} = bindings(node, ignore);
  if (duplicate.size || [...names].some(name => Object.hasOwn(roles, name))) throw Error('shadowed variables');
  const renames = new Map();
  function transform(n, parent, key) {
    if (Array.isArray(n)) return n.map(x => transform(x, parent, key));
    if (!n || typeof n !== 'object') return n;
    if (n === ignore) return {type:'DispatchPlaceholder'};
    if (wrapper && n.type === 'StringLiteral' && n.value?.startsWith('LOL!')) return {type:'PayloadPlaceholder'};
    const result = {};
    for (const k of Object.keys(n).sort()) {
      if (['range','loc','raw','comments'].includes(k)) continue;
      let v = n[k];
      // Field names in t.name and {name=...} are not lexical references.
      if (k === 'name' && n.type === 'Identifier' && !(parent?.type === 'MemberExpression' && key === 'identifier') && !(parent?.type === 'TableKeyString' && key === 'key')) {
        if (Object.hasOwn(roles, v)) v = roles[v];
        else if (names.has(v)) { if (!renames.has(v)) renames.set(v, `local${renames.size}`); v = renames.get(v); }
      }
      result[k] = transform(v, n, k);
    }
    return result;
  }
  return JSON.stringify(transform(node));
}
function findLoops(ast) {
  const out=[];
  function walk(n, ancestors=[]) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {n.forEach(x => walk(x,ancestors)); return;}
    if (n.type === 'WhileStatement' && n.condition?.type === 'BooleanLiteral' && n.condition.value === true && n.body?.length === 4 &&
        n.body[0]?.type === 'AssignmentStatement' && n.body[1]?.type === 'AssignmentStatement' && n.body[2]?.type === 'IfStatement' && n.body[3]?.type === 'AssignmentStatement') out.push({loop:n,ancestors});
    for (const [k,v] of Object.entries(n)) if (!['range','loc','comments'].includes(k)) walk(v,ancestors.concat(n));
  }
  walk(ast); return out;
}
function wrapperDigest(ast, dispatch) { return createHash('sha256').update(canonical(ast,{ignore:dispatch,wrapper:true})).digest('hex'); }
// Fingerprint of a complete, normalized serializer + VM setup profile; the
// bytecode payload and dispatch tree are excluded. This is NOT an input hash:
// bytecode, opcode numbers, Lua formatting and local variable names may vary.
// Any change to the serializer or initialization must be independently audited.
const PLAIN_SERIALIZER = 'be095162bea7206160b18acdd726c448f46a23322a51c7e5d87bcff4198f55ec';
const TEMPLATES = {
  load:'R[I[2]]=I[3]', loadBool:'R[I[2]]=I[3]~=0', global:'R[I[2]]=E[I[3]]', setglobal:'E[I[3]]=R[I[2]]',
  table:'R[I[2]]={}', move:'R[I[2]]=R[I[3]]', gettable:'R[I[2]]=R[I[3]][I[4]]',
  settable:'R[I[2]][I[3]]=R[I[4]]',
  settableKK:'R[I[2]][I[3]]=I[4]', settableRR:'R[I[2]][R[I[3]]]=R[I[4]]',
  settableRK:'R[I[2]][R[I[3]]]=I[4]',
  callZeroNone:'R[I[2]]()', callZeroOne:'local a=I[2]; R[a]=R[a]()',
  callOneNone:'local a=I[2]; R[a](R[a+1])',
  callOneOne:'local a=I[2]; R[a]=R[a](R[a+1])',
  callFixedNone:'local a=I[2]; R[a](U(R,a+1,I[3]))',
  callFixedOne:'local a=I[2]; R[a]=R[a](U(R,a+1,I[3]))',
  callTopOne:'local a=I[2]; R[a]=R[a](U(R,a+1,T))',
  self:'local a=I[2];local x=R[I[3]];R[a+1]=x;R[a]=x[I[4]]',
  setlist:'local a=I[2];local x=R[a];local n=I[3];for k=1,n do x[k]=R[a+k] end',
  callFixedAll:'local a=I[2];local x,n=P(R[a](U(R,a+1,I[3])));T=(n+a)-1;local j=0;for k=a,T do j=j+1;R[k]=x[j] end',
  returnNone:'do return end',
  returnTop:'local a=I[2];do return U(R,a,T) end',
  up:'R[I[2]]=UP[I[3]]',
  clear:'for j=I[2],I[3] do R[j]=nil end',
  addRR:'R[I[2]]=R[I[3]]+R[I[4]]',
  addRK:'R[I[2]]=R[I[3]]+I[4]', addKR:'R[I[2]]=I[3]+R[I[4]]',
  modRR:'R[I[2]]=R[I[3]]%R[I[4]]', modRK:'R[I[2]]=R[I[3]]%I[4]',
  len:'R[I[2]]=#R[I[3]]',
  jump:'PC=I[3]',
  test:'if not R[I[2]] then PC=PC+1 else PC=I[3] end',
  testTrue:'if R[I[2]] then PC=PC+1 else PC=I[3] end',
  testSet:'local v=R[I[4]];if not v then PC=PC+1 else R[I[2]]=v;PC=I[3] end',
  eq:'if R[I[2]]==I[4] then PC=PC+1 else PC=I[3] end',
  eqKR:'if I[2]==R[I[4]] then PC=PC+1 else PC=I[3] end',
  concat:'local b=I[3];local v=R[b];for j=b+1,I[4] do v=v..R[j] end;R[I[2]]=v',
  concatPlusZero:'local b=I[3];local v=R[b];for j=b+1+0,I[4] do v=v..R[j] end;R[I[2]]=v',
  callFixedAllPlusZero:'local a=I[2];local x,n=P(R[a](U(R,a+1,I[3])));T=(n+a)-1;local j=0;for k=a,T do j=j+1+0;R[k]=x[j] end',
  callOneAll:'local a=I[2];local v,n=P(R[a](R[a+1]));T=(n+a)-1;local j=0;for k=a,T do j=j+1;R[k]=v[j] end',
  callTopAll:'local a=I[2];local v,n=P(R[a](U(R,a+1,T)));T=(n+a)-1;local j=0;for k=a,T do j=j+1;R[k]=v[j] end',
  callTopNone:'local a=I[2];R[a](U(R,a+1,T))',
  tailFixed:'local a=I[2];do return R[a](U(R,a+1,I[3])) end',
  forPrep:'local a=I[2];local current=R[a];local step=R[a+2];if step>0 then if current>R[a+1] then PC=I[3] else R[a+3]=current end elseif current<R[a+1] then PC=I[3] else R[a+3]=current end',
  forLoop:'local a=I[2];local step=R[a+2];local current=R[a]+step;R[a]=current;if step>0 then if current<=R[a+1] then PC=I[3];R[a+3]=current end elseif current>=R[a+1] then PC=I[3];R[a+3]=current end',
  closure:`local child=CHILD[I[3]];local proxy;local refs={};
    proxy=META({},{__index=function(t,k) local ref;ref=refs[k];return ref[1][ref[2]] end,
      __newindex=function(t2,k2,value) local ref2;ref2=refs[k2];ref2[1][ref2[2]]=value end});
    for j=1,I[4] do PC=PC+1;local capt=CODE[PC];
      if capt[1]==999999 then refs[j-1]={R,capt[3]} else refs[j-1]={UP,capt[3]} end;
      OPEN[#OPEN+1]=refs end;R[I[2]]=VM(child,proxy,E)`,
  closurePlusZero:`local child=CHILD[I[3]];local proxy;local refs={};
    proxy=META({},{__index=function(t,k) local ref;ref=refs[k];return ref[1][ref[2]] end,
      __newindex=function(t2,k2,value) local ref2;ref2=refs[k2];ref2[1][ref2[2]]=value end});
    for j=1,I[4] do PC=PC+1;local capt=CODE[PC];
      if capt[1]==999999 then refs[j-1]={R,capt[3]} else refs[j-1]={UP,capt[3]} end;
      OPEN[#OPEN+1+0]=refs end;R[I[2]]=VM(child,proxy,E)`,
};
// A local declaration initialized at once is equivalent to the separated
// declaration/assignment in these accessors (the initializer does not refer
// to the newly declared variable). Keep the exact capture semantics checked.
for (const original of ['closure','closurePlusZero']) {
  for (const [suffix, first, second] of [['First',true,false],['Second',false,true],['Both',true,true]]) {
    let code=TEMPLATES[original];
    if (first) code=code.replace('local ref;ref=refs[k]', 'local ref=refs[k]');
    if (second) code=code.replace('local ref2;ref2=refs[k2]', 'local ref2=refs[k2]');
    TEMPLATES[original+suffix]=code;
  }
}
const templateRoles = {R:'$R',I:'$I',E:'$E',U:'$U',P:'$P',T:'$T',UP:'$UP',PC:'$PC',CODE:'$CODE',CHILD:'$CHILD',META:'$META',OPEN:'$OPEN',VM:'$VM'};
function signature(body,roles,hoisted=[], numericOperandFields=[2]) { return canonical(normalizeLocals(simplifyNumericTemps(fold(body),roles,numericOperandFields),hoisted),{roles}); }
const templateMap = new Map(Object.entries(TEMPLATES).map(([name, code]) => [signature(parse(code,{luaVersion:'5.2'}).body,templateRoles),name]));
const CONCAT_SIGNATURE=signature(parse(TEMPLATES.concat,{luaVersion:'5.2'}).body,templateRoles);
function classify(body, roles, hoisted=[]) {
  const kind=templateMap.get(signature(body,roles,hoisted));
  if (kind?.startsWith('closure')) return 'closure';
  if (kind) return ({concatPlusZero:'concat',callFixedAllPlusZero:'callFixedAll'})[kind] || kind;
  // Only the exact concat handler may additionally treat operand B as a
  // register index. The lift validates B as an unflagged bounded integer;
  // making this assumption for other handlers could remove Lua errors.
  if (signature(body,roles,hoisted,[2,3]) === CONCAT_SIGNATURE) return 'concat';
  return null;
}
function isFetch(pair, roles) {
  const [advance,fetch]=pair;
  const one=(n)=>n?.type==='AssignmentStatement' && n.variables.length===1 && n.init.length===1;
  if (!one(advance) || !one(fetch)) return false;
  const pc=advance.variables[0],ins=fetch.variables[0];
  if (pc.type!=='Identifier' || roles[pc.name]!=='$PC' || ins.type!=='Identifier' || roles[ins.name]!=='$I') return false;
  function increment(n) {
    if (n?.type==='Identifier' && n.name===pc.name) return {count:1,n:0};
    const number=staticNumber(n);if (number!==null) return {count:0,n:number};
    if (n?.type==='BinaryExpression' && n.operator==='+') {
      const a=increment(n.left),b=increment(n.right);
      if (a && b && Number.isSafeInteger(a.n+b.n)) return {count:a.count+b.count,n:a.n+b.n};
    }
    return null;
  }
  const inc=increment(advance.init[0]), read=fetch.init[0];
  return !!inc && inc.count===1 && inc.n===1 && read?.type==='IndexExpression' &&
    read.base?.type==='Identifier' && roles[read.base.name]==='$CODE' && read.index?.type==='Identifier' && read.index.name===pc.name;
}
function classifyHandler(body, roles) {
  body=fold(unflatten(fold(body),evalCondition)); const hoisted=[];
  while (body[0]?.type==='LocalStatement' && body[0].init.length===0) {
    const decl=body.shift(); for (const v of decl.variables) {
      if (v.type!=='Identifier' || Object.hasOwn(roles,v.name) || hoisted.includes(v.name)) throw Error('shadowed variables');
      hoisted.push(v.name);
    }
  }
  // Dead nil initializations of hoisted temporaries before any handler action.
  while (body[0]?.type==='AssignmentStatement' && body[0].variables.length>0 && body[0].init.length>0 &&
         body[0].variables.every(v=>v.type==='Identifier' && hoisted.includes(v.name)) &&
         body[0].init.every(v=>v.type==='NilLiteral')) body.shift();
  const parts=[]; let start=0;
  for (let i=0; i+1<body.length; i++) {
    if (isFetch(body.slice(i,i+2),roles)) {
      if (i===start) throw Error('empty superinstruction operation');
      parts.push(body.slice(start,i)); start=i+2; i++;
    }
  }
  parts.push(body.slice(start));
  if (parts.length > 64) throw Error('superinstruction limit');
  return parts.map(part => classify(part,roles,hoisted));
}
// The capture selector is the one randomized numeric constant in this exact
// closure-handler structure; it is extracted from the syntax, not guessed.
function classifyClosure(body, roles) {
  const normalized=fold(unflatten(fold(body),evalCondition));let found=[];
  function walk(n) {
    if (!n || typeof n!=='object') return;
    if (Array.isArray(n)) {n.forEach(walk);return;}
    if (n.type==='BinaryExpression' && n.operator==='==' && n.left?.type==='IndexExpression' &&
        n.left.base?.type==='Identifier' && staticNumber(n.left.index)===1 && n.right?.type==='NumericLiteral' &&
        Number.isSafeInteger(n.right.value) && n.right.value>=0 && n.right.value<=65535) {
      found.push(n.right.value); n.right={type:'NumericLiteral',value:999999,raw:'999999'};
    }
    for (const val of Object.values(n)) walk(val);
  }
  walk(normalized);
  if (found.length!==1 || classify(normalized,roles)!=='closure') return null;
  return found[0];
}
// Evaluate only side-effect-free integer/boolean expressions with a known
// opcode. Unknown Lua expressions remain unknown; no Lua code is executed.
const UNKNOWN = Symbol('unknown');
function evalCondition(n, opName, opcode, depth=0) {
  if (!n || depth > 48) return UNKNOWN;
  if (n.type === 'NumericLiteral') return Number.isSafeInteger(n.value) ? n.value : UNKNOWN;
  if (n.type === 'BooleanLiteral') return n.value;
  if (n.type === 'Identifier') return n.name === opName ? opcode : UNKNOWN;
  const truth = v => v !== false && v !== null;
  if (n.type === 'UnaryExpression') {
    const x=evalCondition(n.argument,opName,opcode,depth+1); if (x===UNKNOWN) return UNKNOWN;
    if (n.operator==='not') return !truth(x);
    if (n.operator==='-' && typeof x==='number' && Number.isSafeInteger(-x)) return -x;
    return UNKNOWN;
  }
  if (n.type !== 'BinaryExpression' && n.type !== 'LogicalExpression') return UNKNOWN;
  const x=evalCondition(n.left,opName,opcode,depth+1); if (x===UNKNOWN) return UNKNOWN;
  if (n.operator==='and' && !truth(x)) return x;
  if (n.operator==='or' && truth(x)) return x;
  const y=evalCondition(n.right,opName,opcode,depth+1); if (y===UNKNOWN) return UNKNOWN;
  if (n.operator==='and' || n.operator==='or') return y;
  if (n.operator==='==') return x===y;
  if (n.operator==='~=') return x!==y;
  if (typeof x!=='number' || typeof y!=='number') return UNKNOWN;
  if (n.operator==='<') return x<y;
  if (n.operator==='<=') return x<=y;
  if (n.operator==='>') return x>y;
  if (n.operator==='>=') return x>=y;
  let value;
  if (n.operator==='+') value=x+y;
  else if (n.operator==='-') value=x-y;
  else if (n.operator==='*') value=x*y;
  else return UNKNOWN;
  return Number.isSafeInteger(value) ? value : UNKNOWN;
}
function leaf(tree, opcode, opName) {
  for (let depth=0; depth<64; depth++) {
    if (tree?.type !== 'IfStatement') throw Error('invalid dispatcher');
    let selected = null;
    for (let i=0; i<tree.clauses.length; i++) {
      const clause=tree.clauses[i];
      if (clause.type === 'ElseClause') { selected = clause.body; break; }
      const value=evalCondition(clause.condition,opName,opcode);
      if (value===UNKNOWN) {
        // Some generators put the handler's own condition after opcode
        // elseif clauses. Preserve that entire residual conditional verbatim.
        if (i===0) throw Error('unsupported dispatcher condition');
        const clauses=tree.clauses.slice(i).map((c,j)=>j===0 ? {...c,type:'IfClause'} : c);
        return [{type:'IfStatement',clauses}];
      }
      if (value!==false && value!==null) {selected=clause.body; break;}
    }
    if (!selected) throw Error('unmapped opcode');
    if (selected.length===1 && selected[0].type==='IfStatement') {
      const value=evalCondition(selected[0].clauses[0].condition,opName,opcode);
      if (value!==UNKNOWN) {tree=selected[0]; continue;}
    }
    return selected;
  }
  throw Error('dispatcher depth limit');
}
function analyze(source) {
  if (Buffer.byteLength(source,'utf8') > MAX_SOURCE || !source.includes('LOL!')) return null;
  let ast; try { ast=parse(source,{ranges:true,luaVersion:'5.2',encodingMode:'x-user-defined'}); } catch {return null;}
  const matches=findLoops(ast); if (matches.length !== 1) return null;
  const {loop,ancestors}=matches[0];
  try { if (wrapperDigest(ast,loop.body[2]) !== PLAIN_SERIALIZER) return null; } catch { return null; }
  const funcs=ancestors.filter(a=>a.type==='FunctionDeclaration'), vm=funcs.at(-2), inner=funcs.at(-1);
  if (!vm || !inner || vm.parameters.length!==3) throw Error('unsupported VM shape');
  const setup=inner.body;
  const ins=loop.body[0].variables[0].name, opcode=loop.body[1].variables[0].name;
  const roles={ [ins]:'$I', [vm.parameters[2].name]:'$E', [setup[3].variables[0].name]:'$P',
    [setup[5].variables[0].name]:'$T', [setup[10].variables[0].name]:'$R',
    [setup[4].variables[0].name]:'$PC', [loop.body[0].init[0].base.name]:'$CODE' };
  // The verified profile binds this local to unpack or table.unpack.
  const unpack=ast.body.find(n => n.type==='LocalStatement' && n.init?.[0]?.type==='LogicalExpression' && n.init[0].left?.name==='unpack');
  if (!unpack) throw Error('missing unpack alias'); roles[unpack.variables[0].name]='$U';
  const payloads=[];
  function literals(n){if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(literals);return;}if(n.type==='StringLiteral'&&n.value?.startsWith('LOL!'))payloads.push(n.value.slice(4));for(const [k,v]of Object.entries(n))if(!['range','loc','comments'].includes(k))literals(v);}
  literals(ast); if(payloads.length!==1 || !/^[0-9A-FQ]+$/.test(payloads[0])) throw Error('unsupported payload');
  const root=parsePayload(payloads[0]);
  // This profile currently lifts only complete straight-line root programs.
  // No claim is made about child closure, argument, or jump semantics.
  if (root.params || root.prototypes.length || root.instructions.length < 2) throw Error('unsupported VM prototype');
  const opcodeMap={}; let pc=1, ended=false;
  while (pc < root.instructions.length) {
    const op=root.instructions[pc].op;
    if (!Object.hasOwn(opcodeMap,op)) {
      const kinds=classifyHandler(leaf(loop.body[2],op,opcode),roles);
      if (kinds.some(k=>!k)) throw Error(`unsupported VM handler ${op}`);
      opcodeMap[op]=kinds;
    }
    const kinds=opcodeMap[op];
    if (pc+kinds.length > root.instructions.length) throw Error('truncated superinstruction');
    for (let i=0;i<kinds.length;i++) if (kinds[i]==='returnNone') {
      if (pc+i!==root.instructions.length-1) throw Error('unsupported VM control flow');
      ended=true;
    }
    pc+=kinds.length;
  }
  if (!ended) throw Error('unsupported VM control flow');
  return {payload:payloads[0],opcodeMap,kind:'structural-plain-vm'};
}
module.exports = {analyze, canonical, findLoops, wrapperDigest, classify, classifyHandler, classifyClosure, evalCondition, leaf};
