import {walk} from './ast.js';
// Heuristics report syntax only, never remove or rewrite matching constructs.
export function analyzePsu(ast,bindings,tableDetails) {
  let registerOccurrences=0,largeDeclarations=0,nestedClosures=0,wrappers=0,constantLoops=0;
  const samples=[];
  const add=(kind,n)=>{if(samples.length<100)samples.push({kind,line:n.loc.start.line,column:n.loc.start.column});};
  walk(ast,n=>{
    if(n.type==='Identifier'&&/^(?:v\d+|[LAB]\d+_\d+|var_\d+)$/.test(n.name)) registerOccurrences++;
    if(n.type==='LocalStatement'&&n.variables.length>=10){largeDeclarations++;add('large-declaration',n);}
    if(n.type==='FunctionDeclaration') {
      if(n.body.length===1&&n.body[0].type==='ReturnStatement'&&n.body[0].arguments.some(a=>['CallExpression','TableCallExpression','StringCallExpression'].includes(a.type))){wrappers++;add('return-call-wrapper',n);}
    }
    if(n.type==='WhileStatement'&&n.condition.type==='BooleanLiteral'&&n.condition.value===true){constantLoops++;add('constant-loop',n);}
  });
  nestedClosures=bindings.symbols.filter(s=>s.captured).length;
  return {registerOccurrences,largeDeclarations,capturedBindings:nestedClosures,returnCallWrappers:wrappers,constantLoops,
    periodicTables:tableDetails.filter(t=>t.period!==null).length,samples,
    interpretation:'Syntactic indicators only; no pattern is classified as junk, and no VM recovery is implied.'};
}
