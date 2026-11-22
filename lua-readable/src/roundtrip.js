// Compare the transformed AST with the formatter's reparsed AST. This is a
// structural check, not a proof that earlier rewrites preserve behavior. The
// parser does not preserve multivalue parentheses; those are guarded earlier.
const ignored=new Set(['loc','range','comments','globals']);
function canonical(node) {
  if(Array.isArray(node)) return node.map(canonical);
  if(!node || typeof node!=='object') return node;
  if(node.type==='TableCallExpression') return canonical({type:'CallExpression',base:node.base,arguments:[node.arguments]});
  if(node.type==='StringCallExpression') return canonical({type:'CallExpression',base:node.base,arguments:[node.argument]});
  // The dispatcher constructs -1 as a literal, while luaparse represents it as
  // a unary minus applied to a positive literal.
  if(node.type==='NumericLiteral' && typeof node.raw==='string' && /^-\d+$/.test(node.raw)) {
    const raw=node.raw.slice(1);
    return canonical({type:'UnaryExpression',operator:'-',argument:{type:'NumericLiteral',value:-node.value,raw}});
  }
  const result={};
  for(const key of Object.keys(node).sort()) {
    if(ignored.has(key)||node[key]===undefined) continue;
    result[key]=canonical(node[key]);
  }
  return result;
}
export function sameFormatTree(before,after) {
  try {return JSON.stringify(canonical(before))===JSON.stringify(canonical(after));}
  catch {return false;}
}
