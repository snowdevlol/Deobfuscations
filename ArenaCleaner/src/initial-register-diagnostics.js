// A conservative inert-prefix analysis of the supplied reconstruction. This
// does not execute code or infer the original obfuscated program. Stop at any
// effect/control boundary so missing values are never guessed.
export function initialRegisterDiagnostics(ast,bindings) {
  const facts=new Map(),issues=[];
  const id=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  function value(n){
    if(!n)return {kind:'nil',origin:'uninitialized-local'};
    if(n.type==='NilLiteral')return {kind:'nil',origin:'explicit-nil'};
    if(['NumericLiteral','StringLiteral','BooleanLiteral'].includes(n.type))return {kind:'other'};
    if(n.type==='TableConstructorExpression'&&!n.fields.length)return {kind:'other'};
    const sym=id(n);if(sym&&facts.has(sym.id))return facts.get(sym.id);
    return null;
  }
  for(const stmt of ast.body){
    if(stmt.type==='LocalStatement') {
      if(stmt.init.length===0){for(const n of stmt.variables){const sym=id(n);if(!sym)return {available:true,issues,truncated:false,scope:'Inert top-level prefix only; describes supplied Lua, not recovered source.'};facts.set(sym.id,{kind:'nil',origin:'uninitialized-local',name:n.name,line:n.loc.start.line});}continue;}
      if(stmt.variables.length!==stmt.init.length)break;
      const values=stmt.init.map(value);if(values.some(v=>!v))break;
      stmt.variables.forEach((n,i)=>{const sym=id(n);if(sym)facts.set(sym.id,values[i]);});continue;
    }
    if(stmt.type==='FunctionDeclaration'&&stmt.identifier?.type==='Identifier'){
      const sym=id(stmt.identifier);if(!sym)break;facts.set(sym.id,{kind:'other'});continue;
    }
    if(stmt.type==='AssignmentStatement'&&stmt.variables.length===1&&stmt.init.length===1){
      const sym=id(stmt.variables[0]),v=value(stmt.init[0]);if(!sym||!v)break;facts.set(sym.id,v);continue;
    }
    if(stmt.type==='ForNumericStatement'){
      for(const [role,node] of [['start',stmt.start],['limit',stmt.end],['step',stmt.step]]){
        if(!node)continue;const fact=value(node);
        if(fact?.kind==='nil')issues.push({kind:'nil-numeric-for-bound',role,name:node.type==='Identifier'?node.name:null,line:node.loc.start.line,column:node.loc.start.column,
          origin:fact.origin,originName:fact.name??null,originLine:fact.line??null,confidence:'CONDITIONAL',
          assumptions:['The statement is reached.','No debug hook or external introspection mutates locals.']});
      }
    }
    break;
  }
  return {available:true,issues,truncated:false,scope:'Inert top-level prefix only; describes supplied Lua, not recovered source.'};
}
