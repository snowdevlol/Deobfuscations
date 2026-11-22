import {walk} from './ast.js';
// Inventory explicit lexical literals only; never evaluate expressions or
// infer values behind calls, variables, metatables, or encoded payloads.
export function analyzeConstants(ast) {
  const counts={strings:0,numbers:0,booleans:0,nils:0},literals=[];let total=0;
  walk(ast,n=>{
    const key={StringLiteral:'strings',NumericLiteral:'numbers',BooleanLiteral:'booleans',NilLiteral:'nils'}[n.type];
    if(!key)return; counts[key]++;total++;
    if(literals.length<500)literals.push({kind:key,line:n.loc.start.line,column:n.loc.start.column,range:n.range,raw:n.raw?.length<=128?n.raw:null,rawLength:n.raw?.length??0});
  });
  return {counts,literals,truncated:total>literals.length,scope:'Lexical literals only; expressions and encoded payloads are not evaluated.'};
}
