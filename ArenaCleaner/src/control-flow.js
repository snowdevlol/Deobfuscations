// Intraprocedural structured CFG. Edges are may-flow; exception/call effects
// are not modeled. Goto makes reachability unknown. No nodes are deleted.
export function analyzeControlFlow(ast) {
  const functions=[{name:'chunk',body:ast.body,line:1}];
  const stack=[ast];
  while(stack.length){const n=stack.pop();if(!n||typeof n!=='object')continue;if(Array.isArray(n)){stack.push(...n);continue;}if(n.type==='FunctionDeclaration')functions.push({name:n.identifier?.name??'<anonymous>',body:n.body,line:n.loc.start.line});for(const [k,v] of Object.entries(n))if(!['loc','range','comments','globals','tokens'].includes(k)&&v&&typeof v==='object')stack.push(v);}
  if(functions.length>200) return {graphs:[],truncated:true,reason:'function limit'};
  const graphs=[];let count=0;
  function graph(fn){
    const nodes=[],edges=[];let hasGoto=false;
    function node(kind,n){if(++count>5000)throw new Error('CFG_LIMIT');const id=nodes.length;nodes.push({id,kind,line:n?.loc?.start?.line??null});return id;}
    function edge(from,to,kind){edges.push({from,to,kind});}
    const exit=node('exit'),entry=node('entry');
    function truth(n){if(n?.type==='BooleanLiteral')return n.value;if(n?.type==='NilLiteral')return false;if(['NumericLiteral','StringLiteral'].includes(n?.type))return true;return null;}
    function sequence(body,next,breakTo){let current=next;for(let i=body.length-1;i>=0;i--)current=statement(body[i],current,breakTo);return current;}
    function statement(n,next,breakTo){
      const id=node(n.type,n);
      switch(n.type){
        case 'ReturnStatement':edge(id,exit,'return');break;
        case 'BreakStatement':edge(id,breakTo??exit,'break');break;
        case 'GotoStatement':case 'LabelStatement':hasGoto=true;edge(id,next,'unknown-goto');break;
        case 'DoStatement':edge(id,sequence(n.body,next,breakTo),'enter');break;
        case 'IfStatement':{
          let otherwise=next;
          for(let i=n.clauses.length-1;i>=0;i--){const c=n.clauses[i],inside=sequence(c.body,next,breakTo);if(c.type==='ElseClause'){otherwise=inside;continue;}const branch=node('condition',c);const known=truth(c.condition);if(known!==false)edge(branch,inside,'true');if(known!==true)edge(branch,otherwise,'false');otherwise=branch;}
          edge(id,otherwise,'condition');break;
        }
        case 'WhileStatement':{const bodyEntry=sequence(n.body,id,next),known=truth(n.condition);if(known!==false)edge(id,bodyEntry,'true');if(known!==true)edge(id,next,'false');break;}
        case 'RepeatStatement':{const condition=node('until',n);const first=sequence(n.body,condition,next),known=truth(n.condition);edge(id,first,'enter');if(known!==true)edge(condition,first,'false');if(known!==false)edge(condition,next,'true');break;}
        case 'ForNumericStatement':case 'ForGenericStatement':{const first=sequence(n.body,id,next);edge(id,first,'iterate');edge(id,next,'done');break;}
        default:edge(id,next,'next');
      }
      return id;
    }
    edge(entry,sequence(fn.body,exit,null),'enter');
    const adj=new Map();for(const e of edges){if(!adj.has(e.from))adj.set(e.from,[]);adj.get(e.from).push(e.to);}
    const reachable=new Set([entry]),queue=[entry];for(let i=0;i<queue.length;i++)for(const to of adj.get(queue[i])??[])if(!reachable.has(to)){reachable.add(to);queue.push(to);}
    for(const n of nodes)n.reachability=hasGoto?'unknown':reachable.has(n.id)?'possible':'unreachable-structurally';
    return {name:fn.name,line:fn.line,hasGoto,nodes,edges};
  }
  try{for(const fn of functions)graphs.push(graph(fn));return {graphs,truncated:false,scope:'Structured may-flow; calls, exceptions and computed flow are not modeled. No code removed.'};}
  catch{return {graphs:[],truncated:true,reason:'CFG limit or unsupported depth',scope:'Reachability unavailable; no code removed.'};}
}
