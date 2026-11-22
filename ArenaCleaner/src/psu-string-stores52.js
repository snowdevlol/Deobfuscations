import {walk} from './ast.js';

const generated=/^(?:[LAB]\d+_\d+|v\d+|var_\d+|value\d+)$/;

// Replace explicit string snapshots at numeric table stores, not the table or
// the stores themselves. Straight-line local facts remain valid across table
// stores, including __newindex, only when those locals are never captured.
// Control-flow boundaries and unmodelled statements invalidate all facts.
export function inlineStringTableStores(ast,bindings,source) {
  const edits=[],sym=n=>n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;
  walk(ast,block=>{
    if(!Array.isArray(block.body))return;
    const facts=new Map();
    for(const stmt of block.body) {
      if(stmt.type!=='AssignmentStatement'||stmt.variables.length!==1||stmt.init.length!==1){facts.clear();continue;}
      const target=stmt.variables[0],value=stmt.init[0],s=sym(target);
      if(s&&s.kind==='local'&&generated.test(target.name)&&value.type==='StringLiteral') {
        if(s.captured)facts.delete(s);else facts.set(s,value);
        continue;
      }
      if(target.type==='IndexExpression'&&target.base.type==='Identifier'&&target.index.type==='NumericLiteral'&&value.type==='Identifier') {
        const fact=facts.get(sym(value));
        if(fact){edits.push({start:value.range[0],end:value.range[1],text:source.slice(...fact.range)});stmt.init[0]=fact;}
        continue;
      }
      facts.clear();
    }
  });
  return edits;
}
