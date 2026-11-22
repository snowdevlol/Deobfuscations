// Classification only. A structurally unreachable block follows solely from
// modeled control edges/literal conditions; this is not a general purity or
// liveness proof. Goto/unsupported graphs are unknown. Nothing is removed.
export function analyzeDeadCode(controlFlow) {
  const statements=[];let truncated=controlFlow.truncated;
  for(const graph of controlFlow.graphs) for(const node of graph.nodes) {
    if(!node.kind.endsWith('Statement'))continue;
    if(statements.length>=3000){truncated=true;continue;}
    statements.push({function:graph.name,line:node.line,kind:node.kind,
      classification:node.reachability==='unreachable-structurally'?'DEFINITELY_UNREACHABLE_STRUCTURAL':'UNKNOWN'});
  }
  return {statements,truncated,removed:0,scope:'CFG structural reachability only; no side-effect or general liveness proof. No statements removed.'};
}
