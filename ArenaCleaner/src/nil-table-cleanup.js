// Reduce only keyed table constructors whose values are known nil at this
// exact point in the supplied source. No input is executed. This deliberately
// recognizes only the inert prefix of a chunk: uninitialized locals and local
// function definitions before the constructor. A call, branch, assignment or
// any other operation is a barrier. Earlier-stage decompilation may itself be
// incomplete, so this describes the supplied reconstruction, not its origin.
export function compactInitialNilTables(ast, bindings) {
  const nils=new Set(),result=[];
  for(const statement of ast.body) {
    if(statement.type==='LocalStatement'&&statement.init.length===0) {
      for(const node of statement.variables) {
        const sym=bindings.nodeSymbol.get(node);
        if(!sym)return result;
        nils.add(sym.id);
      }
      continue;
    }
    // Declaring a local or assigning a local function does not execute its
    // body. It does assign its target, so that target is no longer known nil.
    if(statement.type==='FunctionDeclaration'&&statement.identifier?.type==='Identifier') {
      const sym=bindings.nodeSymbol.get(statement.identifier);
      if(!sym || !statement.identifier.isLocal)return result;
      nils.delete(sym.id);
      continue;
    }
    if(statement.type!=='AssignmentStatement'||statement.variables.length!==1||statement.init.length!==1)break;
    const target=statement.variables[0],table=statement.init[0];
    if(target.type!=='Identifier'||!bindings.nodeSymbol.get(target)||table.type!=='TableConstructorExpression'||table.fields.length===0)break;
    // Skip comments completely; silently losing them would not be cleanup.
    if((ast.comments??[]).some(comment=>comment.range[0]<table.range[1]&&comment.range[1]>table.range[0]))break;
    const names=new Set();
    const safe=table.fields.every(field=>{
      if(field.type!=='TableKey'||field.key.type!=='NumericLiteral'||!Number.isSafeInteger(field.key.value)||field.key.value<1)return false;
      const value=field.value;
      if(value.type==='NilLiteral')return true;
      if(value.type!=='Identifier'||/^(?:unresolved_\d+|UNKNOWN_(?:VALUE|CALL|ENV)(?:_\w+)?)$/i.test(value.name))return false;
      const sym=bindings.nodeSymbol.get(value);
      if(!sym||!nils.has(sym.id))return false;
      names.add(value.name);return true;
    });
    if(safe) result.push({node:table,fieldCount:table.fields.length,dependencies:[...names].slice(0,100),dependenciesTruncated:names.size>100,
      edit:{start:table.range[0],end:table.range[1],text:'{}'}});
    // Stop at the first other assignment, whether recognized or not.
    break;
  }
  return result;
}
