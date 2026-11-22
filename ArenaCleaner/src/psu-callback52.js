import {walk} from './ast.js';
const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+|callbackRegister\d*)$/;
const one=s=>s?.type==='AssignmentStatement'&&s.variables.length===1&&s.init.length===1;

// Collapse the common event SELF pattern into a direct method with an inline
// callback, but only when all three registers are uncaptured and their old
// values are dead. Closure creation stays after the method lookup. No calls,
// arguments or callback statements are invented or dropped.
export function inlineEventCallbacks(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  const outer=new Set([ast]);walk(ast,n=>{if(n.type==='FunctionDeclaration')outer.add(n);});
  const hasJump=n=>{
    if(!n||typeof n!=='object')return false;
    if(Array.isArray(n))return n.some(hasJump);
    if(n.type==='FunctionDeclaration')return false;
    if(n.type==='GotoStatement'||n.type==='LabelStatement')return true;
    return Object.entries(n).some(([k,v])=>!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object'&&hasJump(v));
  };
  // Conservative backwards question: can the value present at start be
  // observed before an unconditional overwrite? Branches join with OR; loops
  // may execute zero times, so the incoming value remains live after a loop.
  function safeFromOldValue(stmts,s,initial=true) {
    let alive=initial;
    const inside=n=>s.references.filter(r=>r.location&&r.location.start>=n.range[0]&&r.location.end<=n.range[1]);
    for(const st of stmts) {
      if(st.type==='IfStatement') {
        let branchAlive=false,hasElse=false;
        for(const clause of st.clauses) {
          if(clause.condition&&alive&&inside(clause.condition).some(r=>r.role==='read'))return {safe:false};
          if(!clause.condition)hasElse=true;
          const branch=safeFromOldValue(clause.body,s,alive);if(!branch.safe)return branch;
          branchAlive ||= branch.alive;
        }
        alive=branchAlive||(!hasElse&&alive);continue;
      }
      if(st.type==='WhileStatement') {
        if(alive&&inside(st.condition).some(r=>r.role==='read'))return {safe:false};
        const body=safeFromOldValue(st.body,s,alive);if(!body.safe)return body;
        continue; // Zero iterations are possible.
      }
      // Unmodelled control flow containing a reference is a hard barrier.
      if(['ForNumericStatement','ForGenericStatement','RepeatStatement','DoStatement'].includes(st.type)) {
        if(alive&&inside(st).length)return {safe:false};
        continue;
      }
      const refs=inside(st);
      if(alive&&refs.some(r=>r.role==='read'))return {safe:false};
      if(alive&&refs.some(r=>r.role==='write')&&((one(st)&&sym(st.variables[0])===s)||
        (st.type==='FunctionDeclaration'&&!st.isLocal&&sym(st.identifier)===s)))alive=false;
    }
    return {safe:true,alive};
  }
  function deadAfter(block,start,s) {
    if(outer.has(block)&&!hasJump(block.body)&&safeFromOldValue(block.body.slice(start),s).safe)return true;
    for(let i=start;i<block.body.length;i++) {
      const st=block.body[i];
      if(!['AssignmentStatement','LocalStatement','CallStatement','FunctionDeclaration'].includes(st.type))return false;
      const refs=s.references.filter(r=>r.location&&r.location.start>=st.range[0]&&r.location.end<=st.range[1]);
      if(refs.some(r=>r.role==='read'))return false;
      if(refs.some(r=>r.role==='write'))return (one(st)&&sym(st.variables[0])===s)||
        (st.type==='FunctionDeclaration'&&!st.isLocal&&sym(st.identifier)===s);
    }
    return false;
  }
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+4<block.body.length;i++) {
      const [setup,alias,lookup,callback,invoke]=block.body.slice(i,i+5);
      if(!one(setup)||!one(alias)||!one(lookup)||callback.type!=='FunctionDeclaration'||callback.isLocal||invoke.type!=='CallStatement')continue;
      const r=sym(setup.variables[0]),a=sym(alias.variables[0]),cb=sym(callback.identifier),receiver=setup.init[0],member=lookup.init[0],call=invoke.expression;
      if(!r||!a||!cb||r===a||r===cb||a===cb||r.captured||a.captured||cb.captured||
        ![setup.variables[0],alias.variables[0],callback.identifier].every(n=>generated.test(n.name))||
        !['Identifier','MemberExpression','IndexExpression','CallExpression'].includes(receiver.type)||
        sym(receiver)===r||sym(alias.init[0])!==r||sym(lookup.variables[0])!==r||
        member.type!=='MemberExpression'||member.indexer!=='.'||member.identifier.name!=='Connect'||sym(member.base)!==r||
        call.type!=='CallExpression'||sym(call.base)!==r||call.arguments.length!==2||sym(call.arguments[0])!==a||sym(call.arguments[1])!==cb)continue;
      if(!deadAfter(block,i+5,r)||!deadAfter(block,i+5,a)||!deadAfter(block,i+5,cb))continue;
      const start=setup.range[0],end=invoke.range[1];
      // Preserve comments inside the callback verbatim; comments elsewhere in
      // the collapsed sequence require retaining the original statements.
      if((ast.comments??[]).some(c=>c.range[0]<end&&c.range[1]>start&&!(c.range[0]>=callback.identifier.range[1]&&c.range[1]<=callback.range[1])))continue;
      const text=source.slice(...receiver.range)+':'+member.identifier.name+'(function'+source.slice(callback.identifier.range[1],callback.range[1])+')';
      changes.push({block,index:i,callback,member,receiver,call,edit:{start,end,text}});i+=4;
    }
  });
  changes.sort((a,b)=>a.edit.start-b.edit.start||b.edit.end-a.edit.end);
  const selected=[];let end=-1;
  for(const x of changes)if(x.edit.start>=end){selected.push(x);end=x.edit.end;}
  for(const x of [...selected].reverse()) {
    x.member.base=x.receiver;x.member.indexer=':';x.callback.identifier=null;
    x.call.base=x.member;x.call.arguments=[x.callback];x.block.body.splice(x.index,4);
  }
  return selected;
}

// Fold a call result followed immediately by its field lookup; the result
// register cannot be captured, so a getter cannot observe the intermediate.
export function foldCallField(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const a=block.body[i],b=block.body[i+1];if(!one(a)||!one(b))continue;
      const r=sym(a.variables[0]),call=a.init[0],field=b.init[0];
      if(!r||r.captured||!generated.test(a.variables[0].name)||call.type!=='CallExpression'||sym(b.variables[0])!==r||
        field.type!=='MemberExpression'||field.indexer!=='.'||sym(field.base)!==r)continue;
      let nested=false;walk(call,n=>{if(n.type==='FunctionDeclaration')nested=true;});
      if(nested||(ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      const text=source.slice(b.range[0],field.base.range[0])+source.slice(...call.range)+source.slice(field.base.range[1],b.range[1]);
      changes.push({block,index:i,field,call,edit:{start:a.range[0],end:b.range[1],text}});i++;
    }
  });
  for(const x of [...changes].reverse()){x.field.base=x.call;x.block.body.splice(x.index,1);}
  return changes;
}

// Place an immediately preceding call into the index of a local table lookup.
// A plain local table base is evaluated before the call in the new expression;
// it must therefore be immune to writes from nested functions called there.
export function foldCallIndex(ast,bindings,source) {
  const changes=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    for(let i=0;i+1<block.body.length;i++) {
      const a=block.body[i],b=block.body[i+1];if(!one(a)||!one(b))continue;
      const s=sym(a.variables[0]),call=a.init[0],index=b.init[0];
      if(!s||s.captured||!generated.test(a.variables[0].name)||call.type!=='CallExpression'||sym(b.variables[0])!==s||
        index.type!=='IndexExpression'||sym(index.index)!==s)continue;
      const base=sym(index.base);
      if(!base||base===s||(base.captured&&base.references.some(r=>r.role==='write'&&r.functionId!==base.ownerFunction)))continue;
      let nested=false;walk(call,n=>{if(n.type==='FunctionDeclaration')nested=true;});
      if(nested||(ast.comments??[]).some(c=>c.range[0]<b.range[1]&&c.range[1]>a.range[0]))continue;
      const text=source.slice(b.range[0],index.index.range[0])+source.slice(...call.range)+source.slice(index.index.range[1],b.range[1]);
      changes.push({block,index:i,lookup:index,call,edit:{start:a.range[0],end:b.range[1],text}});i++;
    }
  });
  for(const x of [...changes].reverse()){x.lookup.index=x.call;x.block.body.splice(x.index,1);}
  return changes;
}
