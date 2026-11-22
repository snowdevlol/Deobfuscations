import {walk} from './ast.js';
// Bounded straight-line literal facts. This is analysis only: it neither
// substitutes expressions nor crosses calls, closures, branches or loops.
// Facts apply only if execution reaches the read and debug tools do not mutate
// locals. All values originate from explicit literal tokens in the input.
export function analyzeDataFlow(ast,bindings) {
  const observations=[];let factsCount=0,truncated=false;
  const literal=new Set(['StringLiteral','NumericLiteral','BooleanLiteral','NilLiteral']);
  function binding(n){return n?.type==='Identifier'?bindings.nodeSymbol.get(n):null;}
  walk(ast,block=>{
    if(!Array.isArray(block.body)||truncated)return;
    const known=new Map();
    function record(n) {
      const sym=binding(n);if(!sym||!known.has(sym.id))return;
      const fact=known.get(sym.id);
      if(observations.length>=1000){truncated=true;return;}
      observations.push({symbol:sym.id,name:sym.name,use:{line:n.loc.start.line,column:n.loc.start.column,range:n.range},
        literalType:fact.type,raw:fact.raw,definition:fact.definition,evidence:'Explicit literal or local copy in the same straight-line block; captured locals excluded.',
        confidence:'CONDITIONAL',assumptions:['The statement is reached.','Debug tools do not mutate locals.']});
    }
    for(const statement of block.body){
      if(truncated)break;
      if((statement.type==='LocalStatement'||statement.type==='AssignmentStatement')&&statement.variables.length===1&&statement.init.length<=1&&statement.variables[0].type==='Identifier'){
        const target=binding(statement.variables[0]),value=statement.init[0];
        if(!target){known.clear();continue;}
        let fact=null;
        if(value?.type==='Identifier') {record(value);const from=binding(value);if(from&&!from.captured)fact=known.get(from.id)??null;}
        else if(literal.has(value?.type)&&value.raw?.length<=128)fact={type:value.type,raw:value.raw,definition:{line:value.loc.start.line,column:value.loc.start.column,range:value.range}};
        else if(value)known.clear();
        known.delete(target.id);
        if(fact&&!target.captured){known.set(target.id,fact);factsCount++;}
      } else if(statement.type==='ReturnStatement'&&statement.arguments.every(n=>n.type==='Identifier'||literal.has(n.type))){
        for(const n of statement.arguments)record(n);known.clear();
      } else known.clear();
    }
  });
  return {observations,factsEstablished:factsCount,truncated,scope:'Conditional same-block literal facts only; no rewrites, interprocedural flow, effects, or control-flow joins.'};
}
